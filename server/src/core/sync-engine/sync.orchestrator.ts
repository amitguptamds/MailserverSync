/**
 * Sync Orchestrator — the heart of the Core Sync Engine.
 *
 * Implements the Microsoft Sync Framework-inspired sync loop:
 *   1. Load Knowledge (watermark)
 *   2. Get Changes from Provider (delta since watermark)
 *   3. For each change → classify → execute workflows
 *   4. Update Knowledge (persist new watermark)
 *   5. Log Session (audit trail)
 */

import { Knex } from 'knex';
import { ObjectType, SyncResult, TenantSyncResult, SyncKnowledge, SyncItem, ChangeItem, SyncError } from '../types';
import { ISyncEngine, IChangeTracker, ISyncSessionManager, IConflictResolver } from '../interfaces/sync.interface';
import { IMailProvider } from '../interfaces/provider.interface';
import { IClassificationPipeline, IWorkflowExecutor } from '../interfaces/classification.interface';
import { IAuthStrategy } from '../interfaces/auth.interface';
import { ChangeTracker } from './change.tracker';
import { SyncSessionManager } from './sync.session';
import { ConflictResolver } from './conflict.resolver';
import { logger } from '../../utils/logger';

interface SyncEngineConfig {
    db: Knex;
    batchSize: number;
    maxRetries: number;
}

interface TenantConfig {
    id: string;
    platform: string;
    authMode: string;
    conflictPolicy: string;
    syncEnabled: boolean;
    objectTypes: ObjectType[];
}

interface UserConfig {
    id: string;
    email: string;
    syncEnabled: boolean;
    monitoredFolders?: string[];
}

export class SyncOrchestrator implements ISyncEngine {
    private changeTracker: IChangeTracker;
    private sessionManager: ISyncSessionManager;
    private conflictResolver: IConflictResolver;
    private providers: Map<string, IMailProvider> = new Map();
    private authStrategies: Map<string, IAuthStrategy> = new Map();
    private classificationPipeline?: IClassificationPipeline;
    private workflowExecutor?: IWorkflowExecutor;
    private config: SyncEngineConfig;

    constructor(config: SyncEngineConfig) {
        this.config = config;
        this.changeTracker = new ChangeTracker(config.db);
        this.sessionManager = new SyncSessionManager(config.db);
        this.conflictResolver = new ConflictResolver(config.db);
    }

    // ═══ Registration ═══

    registerProvider(provider: IMailProvider): void {
        this.providers.set(provider.platform, provider);
        logger.info(`Provider registered: ${provider.platform}`);
    }

    registerAuthStrategy(strategy: IAuthStrategy): void {
        const key = `${strategy.platform}:${strategy.mode}`;
        this.authStrategies.set(key, strategy);
        logger.info(`Auth strategy registered: ${key}`);
    }

    registerClassificationPipeline(pipeline: IClassificationPipeline): void {
        this.classificationPipeline = pipeline;
        logger.info('Classification pipeline registered');
    }

    registerWorkflowExecutor(executor: IWorkflowExecutor): void {
        this.workflowExecutor = executor;
        logger.info('Workflow executor registered');
    }

    // ═══ ISyncEngine Implementation ═══

    async syncUser(tenantId: string, userId: string, objectType: ObjectType): Promise<SyncResult> {
        const startTime = Date.now();

        // 1. Load tenant + user config
        const tenant = await this.loadTenantConfig(tenantId);
        const user = await this.loadUserConfig(tenantId, userId);

        if (!tenant.syncEnabled || !user.syncEnabled) {
            logger.info(`Sync skipped: tenant=${tenantId} user=${userId} — disabled`);
            return this.emptyResult('completed', Date.now() - startTime);
        }

        // 2. Get provider + auth
        const provider = this.providers.get(tenant.platform);
        if (!provider) throw new Error(`No provider registered for platform: ${tenant.platform}`);

        const authKey = `${tenant.platform}:${tenant.authMode}`;
        const authStrategy = this.authStrategies.get(authKey);
        if (!authStrategy) throw new Error(`No auth strategy registered for: ${authKey}`);

        // 3. Authenticate
        const credential = await this.loadCredential(tenantId, userId, tenant.authMode);
        const session = await authStrategy.getSession(credential, user.email);

        // 4. Load or initialize knowledge
        let knowledge = await this.changeTracker.getKnowledge(tenantId, userId, objectType);
        if (!knowledge) {
            knowledge = await this.changeTracker.initializeKnowledge(
                tenantId, userId, objectType, tenant.platform
            );
        }

        // 5. Start sync session
        const syncSession = await this.sessionManager.startSession(
            tenantId, userId, objectType, tenant.platform, knowledge.watermark
        );

        try {
            // 6. Sync loop — fetch and process changes in batches
            let hasMore = true;
            let currentWatermark = knowledge.watermark;

            while (hasMore) {
                const changeSet = await provider.getChanges(session, {
                    userId: user.email,
                    objectType,
                    watermark: currentWatermark,
                    maxItems: this.config.batchSize,
                });

                // Process each change through the classification pipeline
                for (const change of changeSet.changes) {
                    syncSession.itemsProcessed++;

                    try {
                        await this.processChange(tenantId, userId, change, provider, session, syncSession.id);
                        syncSession.itemsSynced++;
                    } catch (err: any) {
                        syncSession.itemsFailed++;
                        syncSession.errors.push({
                            itemId: change.itemId,
                            error: err.message,
                            stack: err.stack,
                            timestamp: new Date(),
                            retryable: this.isRetryable(err),
                        });

                        // Push to dead letter queue if not retryable
                        if (!this.isRetryable(err)) {
                            await this.pushToDeadLetterQueue(tenantId, userId, change, err);
                        }
                    }
                }

                currentWatermark = changeSet.newWatermark;
                hasMore = changeSet.hasMore;
            }

            // 7. Update knowledge with final watermark
            knowledge.watermark = currentWatermark;
            knowledge.itemsSynced = syncSession.itemsSynced;
            await this.changeTracker.updateKnowledge(knowledge);

            // 8. Complete session
            syncSession.status = syncSession.itemsFailed > 0 ? 'partial' : 'completed';
            syncSession.watermarkAfter = currentWatermark;
            await this.sessionManager.completeSession(syncSession);

        } catch (err: any) {
            syncSession.status = 'failed';
            syncSession.errors.push({
                itemId: 'session',
                error: err.message,
                stack: err.stack,
                timestamp: new Date(),
                retryable: true,
            });
            await this.sessionManager.completeSession(syncSession);
            throw err;
        }

        return {
            sessionId: syncSession.id,
            status: syncSession.status,
            itemsProcessed: syncSession.itemsProcessed,
            itemsSynced: syncSession.itemsSynced,
            itemsSkipped: syncSession.itemsSkipped,
            itemsFailed: syncSession.itemsFailed,
            durationMs: Date.now() - startTime,
        };
    }

    async syncTenant(tenantId: string): Promise<TenantSyncResult> {
        const startTime = Date.now();
        const tenant = await this.loadTenantConfig(tenantId);
        const users = await this.loadSyncEnabledUsers(tenantId);
        const results: SyncResult[] = [];

        for (const user of users) {
            for (const objectType of tenant.objectTypes) {
                try {
                    const result = await this.syncUser(tenantId, user.id, objectType);
                    results.push(result);
                } catch (err: any) {
                    logger.error(`Sync failed for user=${user.id} type=${objectType}: ${err.message}`);
                    results.push(this.emptyResult('failed', 0, err.message));
                }
            }
        }

        return {
            tenantId,
            userResults: results,
            totalDurationMs: Date.now() - startTime,
        };
    }

    async getUserSyncStatus(tenantId: string, userId: string): Promise<SyncKnowledge[]> {
        const objectTypes: ObjectType[] = ['email', 'contact', 'event'];
        const results: SyncKnowledge[] = [];

        for (const ot of objectTypes) {
            const k = await this.changeTracker.getKnowledge(tenantId, userId, ot);
            if (k) results.push(k);
        }

        return results;
    }

    // ═══ Private Methods ═══

    private async processChange(
        tenantId: string,
        userId: string,
        change: ChangeItem,
        provider: IMailProvider,
        session: any,
        syncSessionId: string
    ): Promise<void> {
        // Deletes — just log for now
        if (change.changeType === 'delete') {
            logger.info(`Item deleted: ${change.itemId}`);
            return;
        }

        // Get full item data if not included in the change
        let item: SyncItem;
        if (change.data) {
            item = change.data;
        } else {
            item = await provider.getItem(session, change.itemId, change.objectType);
        }

        // Run through classification pipeline
        if (this.classificationPipeline) {
            const result = await this.classificationPipeline.classify(tenantId, item, {
                userId,
                syncSessionId,
            });

            if (result.action === 'skip') {
                logger.info(`Item skipped: ${change.itemId} reason=${result.reason || 'classified'}`);
                return;
            }

            if (result.action === 'defer') {
                logger.info(`Item deferred: ${change.itemId}`);
                // Could push to a retry queue here
                return;
            }

            // Execute workflows
            if (this.workflowExecutor && result.workflows.length > 0) {
                for (const workflow of result.workflows) {
                    const wfResult = await this.workflowExecutor.execute(tenantId, userId, item, workflow);
                    if (!wfResult.success) {
                        logger.warn(`Workflow ${workflow.type} failed for ${change.itemId}: ${wfResult.error}`);
                    }
                }
            }
        }
    }

    private async pushToDeadLetterQueue(
        tenantId: string,
        userId: string,
        change: ChangeItem,
        error: Error
    ): Promise<void> {
        await this.config.db('dead_letter_queue').insert({
            id: crypto.randomUUID(),
            tenant_id: tenantId,
            user_id: userId,
            object_type: change.objectType,
            source_system: change.data?.platform || 'unknown',
            source_item_id: change.itemId,
            error_message: error.message,
            error_stack: error.stack,
            item_data: JSON.stringify(change.data),
            retry_count: 0,
            max_retries: 5,
            status: 'pending',
            created_at: new Date(),
        });
    }

    private isRetryable(err: any): boolean {
        const msg = err.message?.toLowerCase() || '';
        return msg.includes('timeout') || msg.includes('rate limit') ||
            msg.includes('503') || msg.includes('429') || msg.includes('ECONNREFUSED');
    }

    private emptyResult(status: string, durationMs: number, error?: string): SyncResult {
        return {
            sessionId: '',
            status: status as any,
            itemsProcessed: 0,
            itemsSynced: 0,
            itemsSkipped: 0,
            itemsFailed: error ? 1 : 0,
            durationMs,
        };
    }

    // ═══ Data Loaders (read from DB) ═══

    private async loadTenantConfig(tenantId: string): Promise<TenantConfig> {
        const row = await this.config.db('tenants').where({ id: tenantId }).first();
        if (!row) throw new Error(`Tenant not found: ${tenantId}`);
        return {
            id: row.id,
            platform: row.platform || 'microsoft',
            authMode: row.auth_mode || 'secretary_user',
            conflictPolicy: row.conflict_policy || 'source_wins',
            syncEnabled: row.sync_enabled !== false,
            objectTypes: (row.sync_object_types || ['email', 'contact', 'event']) as ObjectType[],
        };
    }

    private async loadUserConfig(tenantId: string, userId: string): Promise<UserConfig> {
        const row = await this.config.db('users').where({ id: userId, tenant_id: tenantId }).first();
        if (!row) throw new Error(`User not found: ${userId} in tenant ${tenantId}`);
        return {
            id: row.id,
            email: row.email,
            syncEnabled: row.sync_enabled !== false,
            monitoredFolders: row.monitored_folders || undefined,
        };
    }

    private async loadSyncEnabledUsers(tenantId: string): Promise<UserConfig[]> {
        const rows = await this.config.db('users')
            .where({ tenant_id: tenantId, sync_enabled: true });
        return rows.map((row: any) => ({
            id: row.id,
            email: row.email,
            syncEnabled: true,
            monitoredFolders: row.monitored_folders || undefined,
        }));
    }

    private async loadCredential(tenantId: string, userId: string, authMode: string): Promise<any> {
        // For individual oauth, load per-user credentials
        if (authMode === 'individual_oauth') {
            const row = await this.config.db('user_auth_credentials')
                .where({ tenant_id: tenantId, user_id: userId })
                .first();
            if (!row) throw new Error(`No credentials for user ${userId}`);
            return row;
        }

        // For secretary/delegation, load tenant-level credentials
        const row = await this.config.db('tenant_credentials')
            .where({ tenant_id: tenantId })
            .first();
        if (!row) throw new Error(`No credentials for tenant ${tenantId}`);
        return row;
    }
}
