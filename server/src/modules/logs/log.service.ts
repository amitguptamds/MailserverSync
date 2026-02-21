import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';

export interface SyncLog {
    id: string;
    tenant_id: string;
    user_id: string;
    object_type: string;
    source_system: string;
    source_item_id: string;
    idempotency_key: string;
    classification_action: string;
    classification_response: any;
    workflows_executed: any;
    synced_to_crm: boolean;
    crm_entity_id: string | null;
    crm_entity_type: string | null;
    source_modified: boolean;
    source_modifications: any;
    status: string;
    error_message: string | null;
    retry_count: number;
    duration_ms: number | null;
    started_at: string;
    completed_at: string | null;
}

export class LogService {
    async listByTenant(
        tenantId: string,
        options?: {
            limit?: number;
            offset?: number;
            status?: string;
            objectType?: string;
            userId?: string;
        }
    ) {
        let query = db('sync_logs')
            .where({ tenant_id: tenantId })
            .orderBy('created_at', 'desc');

        if (options?.status) query = query.where('status', options.status);
        if (options?.objectType) query = query.where('object_type', options.objectType);
        if (options?.userId) query = query.where('user_id', options.userId);

        const total = await query.clone().count('* as count').first();
        const data = await query
            .limit(options?.limit || 50)
            .offset(options?.offset || 0);

        return { data, total: parseInt((total as any)?.count || '0', 10) };
    }

    async getById(tenantId: string, id: string): Promise<SyncLog> {
        const log = await db('sync_logs').where({ id, tenant_id: tenantId }).first();
        if (!log) throw new AppError('Sync log not found', 404);
        return log;
    }

    async getStats(tenantId: string, daysBack: number = 7) {
        const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();

        const stats = await db('sync_logs')
            .where({ tenant_id: tenantId })
            .where('created_at', '>=', since)
            .select(
                db.raw('COUNT(*) as total'),
                db.raw("COUNT(*) FILTER (WHERE status = 'success') as success"),
                db.raw("COUNT(*) FILTER (WHERE status = 'failed') as failed"),
                db.raw("COUNT(*) FILTER (WHERE status = 'skipped') as skipped"),
                db.raw('AVG(duration_ms) as avg_duration_ms')
            )
            .first();

        const byObjectType = await db('sync_logs')
            .where({ tenant_id: tenantId })
            .where('created_at', '>=', since)
            .groupBy('object_type')
            .select('object_type', db.raw('COUNT(*) as count'));

        return { ...stats, byObjectType };
    }
}

export const logService = new LogService();
