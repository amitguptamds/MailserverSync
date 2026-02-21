import { db } from '../../config/database';
import { logger } from '../../utils/logger';
import { tenantService } from '../tenants/tenant.service';
import { userService } from '../users/user.service';
import { classificationClient } from '../../connectors/classification/classification.client';
import { ClassificationConfig, ClassificationRequest, ObjectType, SourceSystem } from '../../connectors/classification/classification.types';
import { decrypt } from '../../utils/crypto';
import { generateIdempotencyKey } from '../../utils/idempotency';

export interface SyncResult {
    userId: string;
    objectType: ObjectType;
    itemsProcessed: number;
    itemsSynced: number;
    itemsSkipped: number;
    itemsFailed: number;
    errors: string[];
}

export class SyncService {
    /**
     * Get the classification config for a specific object type and tenant.
     */
    async getClassificationConfig(
        tenantId: string,
        objectType: ObjectType
    ): Promise<ClassificationConfig | null> {
        const tenant = await tenantService.getById(tenantId);

        const urlField = `${objectType}_classification_api_url` as keyof typeof tenant;
        const keyField = `${objectType}_classification_api_key_encrypted` as keyof typeof tenant;
        const timeoutField = `${objectType}_classification_timeout_ms` as keyof typeof tenant;
        const fallbackField = `${objectType}_classification_fallback` as keyof typeof tenant;

        const apiUrl = tenant[urlField] as string | null;
        if (!apiUrl) return null;

        const encryptedKey = tenant[keyField] as string | null;
        return {
            apiUrl,
            apiKey: encryptedKey ? decrypt(encryptedKey) : '',
            timeoutMs: (tenant[timeoutField] as number) || 5000,
            fallbackAction: (tenant[fallbackField] as 'process' | 'skip') || 'skip',
        };
    }

    /**
     * Classify an object through the external API and return the workflow instructions.
     */
    async classifyObject(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        sourceSystem: SourceSystem,
        objectData: any
    ) {
        const config = await this.getClassificationConfig(tenantId, objectType);

        // If no classification API configured, default to 'process'
        if (!config) {
            return { action: 'process' as const, reason: 'No classification API configured' };
        }

        const request: ClassificationRequest = {
            tenantId,
            userId,
            objectType,
            sourceSystem,
            objectData,
            timestamp: new Date().toISOString(),
        };

        return classificationClient.classify(config, request);
    }

    /**
     * Update sync state checkpoint for a user/folder.
     */
    async updateSyncState(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        folderName: string,
        checkpoint: Record<string, any>
    ) {
        const existing = await db('sync_state')
            .where({ tenant_id: tenantId, user_id: userId, object_type: objectType, folder_name: folderName })
            .first();

        const data: any = {
            ...checkpoint,
            last_sync_at: db.fn.now(),
            status: 'idle',
            updated_at: db.fn.now(),
        };

        if (existing) {
            await db('sync_state').where({ id: existing.id }).update(data);
        } else {
            await db('sync_state').insert({
                tenant_id: tenantId,
                user_id: userId,
                object_type: objectType,
                folder_name: folderName,
                ...data,
            });
        }
    }

    /**
     * Get sync state for a user/folder.
     */
    async getSyncState(tenantId: string, userId: string, objectType: ObjectType, folderName: string) {
        return db('sync_state')
            .where({ tenant_id: tenantId, user_id: userId, object_type: objectType, folder_name: folderName })
            .first();
    }

    /**
     * Write a sync log entry.
     */
    async writeSyncLog(entry: {
        tenant_id: string;
        user_id: string;
        object_type: ObjectType;
        source_system: SourceSystem;
        source_item_id: string;
        classification_action: string;
        classification_response?: any;
        workflows_executed?: any;
        synced_to_crm?: boolean;
        crm_entity_id?: string;
        crm_entity_type?: string;
        source_modified?: boolean;
        source_modifications?: any;
        status: 'success' | 'failed' | 'skipped' | 'partial';
        error_message?: string;
        duration_ms?: number;
    }) {
        const idempotencyKey = generateIdempotencyKey(
            entry.tenant_id,
            entry.user_id,
            entry.object_type,
            entry.source_item_id
        );

        await db('sync_logs').insert({
            ...entry,
            idempotency_key: idempotencyKey,
            classification_response: JSON.stringify(entry.classification_response || {}),
            workflows_executed: JSON.stringify(entry.workflows_executed || {}),
            source_modifications: JSON.stringify(entry.source_modifications || {}),
            completed_at: db.fn.now(),
        });
    }

    /**
     * Add an item to the dead letter queue.
     */
    async addToDeadLetterQueue(entry: {
        tenant_id: string;
        user_id: string;
        object_type: ObjectType;
        source_system: SourceSystem;
        source_item_id: string;
        item_payload: any;
        error_message: string;
        error_stack?: string;
    }) {
        await db('dead_letter_queue').insert({
            ...entry,
            item_payload: JSON.stringify(entry.item_payload),
        });

        logger.warn('Item added to dead letter queue', {
            tenantId: entry.tenant_id,
            objectType: entry.object_type,
            sourceItemId: entry.source_item_id,
        });
    }

    /**
     * Get sync overview for a tenant (dashboard stats).
     */
    async getSyncOverview(tenantId: string) {
        const users = await db('users').where({ tenant_id: tenantId }).count('* as count').first();
        const syncEnabled = await db('users').where({ tenant_id: tenantId, sync_enabled: true }).count('* as count').first();
        const syncStates = await db('sync_state').where({ tenant_id: tenantId }).select('status', db.raw('count(*) as count')).groupBy('status');
        const dlqCount = await db('dead_letter_queue').where({ tenant_id: tenantId, status: 'pending' }).count('* as count').first();

        return {
            totalUsers: parseInt((users as any)?.count || '0', 10),
            syncEnabledUsers: parseInt((syncEnabled as any)?.count || '0', 10),
            syncStates,
            pendingDeadLetterItems: parseInt((dlqCount as any)?.count || '0', 10),
        };
    }
}

export const syncService = new SyncService();
