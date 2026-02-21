/**
 * V2 Sync Worker — BullMQ worker using the new SyncOrchestrator.
 *
 * Replaces the V1 worker that called connectors directly.
 * Now delegates to the orchestrator which handles:
 *   knowledge loading → provider changes → classification → workflows → CRM sync.
 */

import { Queue, Worker, Job } from 'bullmq';
import { env } from '../../config/env';
import { db } from '../../config/database';
import { logger } from '../../utils/logger';
import { getOrchestrator } from '../../core/bootstrap';
import { ObjectType } from '../../core/types';

const redisConnection = {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD || undefined,
};

export const syncQueue = new Queue('mailserversync-v2', {
    connection: redisConnection,
    defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 5000 },
    },
});

export interface SyncJobData {
    tenantId: string;
    userId?: string;          // If set, sync a specific user only
    objectType?: ObjectType;  // If set, sync a specific object type only
    triggeredBy: 'schedule' | 'manual' | 'webhook';
}

/**
 * Create the BullMQ worker that processes V2 sync jobs.
 */
export function createSyncWorker(): Worker {
    const orchestrator = getOrchestrator();

    const worker = new Worker<SyncJobData>(
        'mailserversync-v2',
        async (job: Job<SyncJobData>) => {
            const { tenantId, userId, objectType, triggeredBy } = job.data;

            logger.info(`V2 sync job started`, { jobId: job.id, tenantId, userId, objectType, triggeredBy });

            if (userId && objectType) {
                // Sync specific user + object type
                const result = await orchestrator.syncUser(tenantId, userId, objectType);
                logger.info(`V2 sync complete`, { jobId: job.id, ...result });
                return result;
            } else {
                // Sync entire tenant
                const result = await orchestrator.syncTenant(tenantId);
                logger.info(`V2 tenant sync complete`, {
                    jobId: job.id,
                    tenantId,
                    userResults: result.userResults.length,
                    totalDurationMs: result.totalDurationMs,
                });
                return result;
            }
        },
        {
            connection: redisConnection,
            concurrency: 5,
        }
    );

    worker.on('completed', (job) => {
        logger.info(`V2 sync job completed: ${job.id}`);
    });

    worker.on('failed', (job, err) => {
        logger.error(`V2 sync job failed: ${job?.id}`, { error: err.message });
    });

    return worker;
}

/**
 * Schedule recurring sync jobs for all active tenants.
 */
export async function scheduleAllTenantSyncs(): Promise<void> {
    const tenants = await db('tenants')
        .where({ sync_enabled: true, status: 'active' })
        .select('id', 'slug', 'sync_interval_seconds');

    for (const tenant of tenants) {
        const jobId = `v2-sync-${tenant.id}`;
        const intervalMs = (tenant.sync_interval_seconds || 300) * 1000;

        await syncQueue.add(
            jobId,
            {
                tenantId: tenant.id,
                triggeredBy: 'schedule',
            },
            {
                repeat: { every: intervalMs },
                jobId,
            }
        );

        logger.info(`V2 scheduled sync for tenant ${tenant.slug} every ${tenant.sync_interval_seconds}s`);
    }
}

/**
 * Trigger an immediate sync for a tenant or specific user.
 */
export async function triggerManualSync(
    tenantId: string,
    userId?: string,
    objectType?: ObjectType
): Promise<string> {
    const job = await syncQueue.add(
        `v2-manual-${tenantId}-${userId || 'all'}`,
        {
            tenantId,
            userId,
            objectType,
            triggeredBy: 'manual',
        }
    );

    logger.info(`V2 manual sync triggered`, { tenantId, userId, objectType, jobId: job.id });
    return job.id || '';
}
