/**
 * Conflict Resolver — detects and resolves sync conflicts.
 */

import { Knex } from 'knex';
import { ConflictRecord, ConflictPolicy, ObjectType } from '../types';
import { IConflictResolver } from '../interfaces/sync.interface';
import { logger } from '../../utils/logger';

const TABLE = 'conflict_log';

export class ConflictResolver implements IConflictResolver {
    constructor(private db: Knex) { }

    async detectConflict(
        tenantId: string,
        itemId: string,
        sourceVersion: any,
        destinationVersion: any
    ): Promise<boolean> {
        // Simple version-based conflict detection:
        // If both source and destination have been modified since last sync, it's a conflict.
        if (!destinationVersion) return false; // No destination version = no conflict
        if (!sourceVersion) return false;

        const sourceTime = sourceVersion?.modifiedAt || sourceVersion?.timestamp;
        const destTime = destinationVersion?.modifiedAt || destinationVersion?.timestamp;

        if (sourceTime && destTime) {
            return new Date(sourceTime).getTime() !== new Date(destTime).getTime();
        }

        // If we can't determine versions, default to no conflict
        return false;
    }

    async resolveConflict(conflict: ConflictRecord, policy: ConflictPolicy): Promise<ConflictRecord> {
        const resolved: ConflictRecord = {
            ...conflict,
            policy,
            resolution: policy === 'manual' ? 'manual_pending' : 'applied',
            resolvedAt: policy !== 'manual' ? new Date() : undefined,
        };

        await this.db(TABLE).where({ id: conflict.id }).update({
            policy,
            resolution: resolved.resolution,
            resolved_at: resolved.resolvedAt || null,
            updated_at: new Date(),
        });

        logger.info(`Conflict resolved: ${conflict.id} policy=${policy} resolution=${resolved.resolution}`);
        return resolved;
    }

    async getUnresolvedConflicts(tenantId: string): Promise<ConflictRecord[]> {
        const rows = await this.db(TABLE)
            .where({ tenant_id: tenantId })
            .whereNull('resolved_at')
            .orderBy('created_at', 'desc');

        return rows.map(this.mapRow);
    }

    async logConflict(conflict: Omit<ConflictRecord, 'id' | 'createdAt'>): Promise<ConflictRecord> {
        const id = crypto.randomUUID();
        const now = new Date();

        await this.db(TABLE).insert({
            id,
            session_id: conflict.sessionId,
            tenant_id: conflict.tenantId,
            user_id: conflict.userId,
            item_id: conflict.itemId,
            object_type: conflict.objectType,
            source_version: JSON.stringify(conflict.sourceVersion),
            destination_version: JSON.stringify(conflict.destinationVersion),
            policy: conflict.policy,
            resolution: conflict.resolution || null,
            resolved_at: conflict.resolvedAt || null,
            created_at: now,
        });

        logger.warn(`Conflict logged: item=${conflict.itemId} session=${conflict.sessionId}`);

        return { ...conflict, id, createdAt: now } as ConflictRecord;
    }

    private mapRow(row: any): ConflictRecord {
        return {
            id: row.id,
            sessionId: row.session_id,
            tenantId: row.tenant_id,
            userId: row.user_id,
            itemId: row.item_id,
            objectType: row.object_type,
            sourceVersion: typeof row.source_version === 'string' ? JSON.parse(row.source_version) : row.source_version,
            destinationVersion: typeof row.destination_version === 'string' ? JSON.parse(row.destination_version) : row.destination_version,
            policy: row.policy,
            resolution: row.resolution || undefined,
            resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
            createdAt: new Date(row.created_at),
        };
    }
}
