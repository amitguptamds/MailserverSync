/**
 * Change Tracker — Knowledge Store implementation.
 *
 * Manages sync watermarks per (tenant, user, objectType, folder).
 * Inspired by Microsoft Sync Framework's knowledge-based change tracking.
 */

import { Knex } from 'knex';
import { SyncKnowledge, ObjectType } from '../types';
import { IChangeTracker } from '../interfaces/sync.interface';
import { logger } from '../../utils/logger';

const TABLE = 'sync_knowledge';

export class ChangeTracker implements IChangeTracker {
    constructor(private db: Knex) { }

    async getKnowledge(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        folderId: string = 'default'
    ): Promise<SyncKnowledge | null> {
        const row = await this.db(TABLE)
            .where({ tenant_id: tenantId, user_id: userId, object_type: objectType, folder_id: folderId })
            .first();

        if (!row) return null;

        return this.mapRow(row);
    }

    async updateKnowledge(knowledge: SyncKnowledge): Promise<void> {
        const updated = await this.db(TABLE)
            .where({ id: knowledge.id, version: knowledge.version })
            .update({
                watermark: knowledge.watermark,
                last_synced_at: new Date(),
                items_synced: this.db.raw('items_synced + ?', [knowledge.itemsSynced]),
                version: knowledge.version + 1,
                updated_at: new Date(),
            });

        if (updated === 0) {
            throw new Error(
                `Optimistic concurrency conflict on sync_knowledge id=${knowledge.id}. ` +
                `Expected version ${knowledge.version}.`
            );
        }

        logger.info(`Knowledge updated for user=${knowledge.userId} type=${knowledge.objectType}`, {
            watermark: knowledge.watermark.substring(0, 20) + '...',
        });
    }

    async initializeKnowledge(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        platform: string,
        folderId: string = 'default'
    ): Promise<SyncKnowledge> {
        const [row] = await this.db(TABLE)
            .insert({
                tenant_id: tenantId,
                user_id: userId,
                object_type: objectType,
                platform,
                folder_id: folderId,
                watermark: '',
                last_synced_at: null,
                items_synced: 0,
                version: 1,
                created_at: new Date(),
                updated_at: new Date(),
            })
            .returning('*');

        logger.info(`Knowledge initialized for user=${userId} type=${objectType} folder=${folderId}`);
        return this.mapRow(row);
    }

    async resetKnowledge(
        tenantId: string,
        userId: string,
        objectType?: ObjectType
    ): Promise<void> {
        const query = this.db(TABLE).where({ tenant_id: tenantId, user_id: userId });
        if (objectType) query.andWhere({ object_type: objectType });

        await query.update({
            watermark: '',
            items_synced: 0,
            version: this.db.raw('version + 1'),
            updated_at: new Date(),
        });

        logger.warn(`Knowledge reset for user=${userId}${objectType ? ` type=${objectType}` : ''}`);
    }

    private mapRow(row: any): SyncKnowledge {
        return {
            id: row.id,
            tenantId: row.tenant_id,
            userId: row.user_id,
            objectType: row.object_type,
            platform: row.platform,
            folderId: row.folder_id,
            watermark: row.watermark,
            lastSyncedAt: row.last_synced_at ? new Date(row.last_synced_at) : new Date(0),
            itemsSynced: row.items_synced,
            version: row.version,
        };
    }
}
