/**
 * Sync Session Manager — tracks lifecycle and audit trail for sync sessions.
 */

import { Knex } from 'knex';
import { SyncSession, SyncSessionStatus, ObjectType, SyncError } from '../types';
import { ISyncSessionManager } from '../interfaces/sync.interface';
import { logger } from '../../utils/logger';

const TABLE = 'sync_sessions';

export class SyncSessionManager implements ISyncSessionManager {
    constructor(private db: Knex) { }

    async startSession(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        platform: string,
        watermarkBefore: string
    ): Promise<SyncSession> {
        const id = crypto.randomUUID();
        const session: SyncSession = {
            id,
            tenantId,
            userId,
            objectType,
            platform: platform as any,
            startedAt: new Date(),
            status: 'running',
            watermarkBefore,
            itemsProcessed: 0,
            itemsSynced: 0,
            itemsSkipped: 0,
            itemsFailed: 0,
            errors: [],
        };

        await this.db(TABLE).insert({
            id,
            tenant_id: tenantId,
            user_id: userId,
            object_type: objectType,
            platform,
            started_at: session.startedAt,
            status: 'running',
            watermark_before: watermarkBefore,
            items_processed: 0,
            items_synced: 0,
            items_skipped: 0,
            items_failed: 0,
            errors: JSON.stringify([]),
            created_at: new Date(),
        });

        logger.info(`Sync session started: ${id} user=${userId} type=${objectType}`);
        return session;
    }

    async completeSession(session: SyncSession): Promise<void> {
        await this.db(TABLE).where({ id: session.id }).update({
            status: session.status,
            completed_at: new Date(),
            watermark_after: session.watermarkAfter || null,
            items_processed: session.itemsProcessed,
            items_synced: session.itemsSynced,
            items_skipped: session.itemsSkipped,
            items_failed: session.itemsFailed,
            errors: JSON.stringify(session.errors),
            updated_at: new Date(),
        });

        logger.info(
            `Sync session completed: ${session.id} status=${session.status} ` +
            `processed=${session.itemsProcessed} synced=${session.itemsSynced} failed=${session.itemsFailed}`
        );
    }

    async getRecentSessions(tenantId: string, limit: number = 50): Promise<SyncSession[]> {
        const rows = await this.db(TABLE)
            .where({ tenant_id: tenantId })
            .orderBy('started_at', 'desc')
            .limit(limit);

        return rows.map(this.mapRow);
    }

    async getSession(sessionId: string): Promise<SyncSession | null> {
        const row = await this.db(TABLE).where({ id: sessionId }).first();
        return row ? this.mapRow(row) : null;
    }

    private mapRow(row: any): SyncSession {
        return {
            id: row.id,
            tenantId: row.tenant_id,
            userId: row.user_id,
            objectType: row.object_type,
            platform: row.platform,
            startedAt: new Date(row.started_at),
            completedAt: row.completed_at ? new Date(row.completed_at) : undefined,
            status: row.status,
            watermarkBefore: row.watermark_before,
            watermarkAfter: row.watermark_after || undefined,
            itemsProcessed: row.items_processed,
            itemsSynced: row.items_synced,
            itemsSkipped: row.items_skipped,
            itemsFailed: row.items_failed,
            errors: typeof row.errors === 'string' ? JSON.parse(row.errors) : (row.errors || []),
        };
    }
}
