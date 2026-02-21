import { Queue, Worker, Job } from 'bullmq';
import { env } from '../../config/env';
import { db } from '../../config/database';
import { logger } from '../../utils/logger';
import { exchangeConnector } from '../../connectors/exchange/exchange.connector';
import { googleConnector } from '../../connectors/google/google.connector';

// Redis connection for BullMQ
const redisConnection = {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD || undefined,
};

/**
 * BullMQ queue for scheduling sync jobs per tenant.
 */
export const syncQueue = new Queue('mailserversync', {
    connection: redisConnection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 5000,
        },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 5000 },
    },
});

export interface SyncJobData {
    tenantId: string;
    platform: 'exchange' | 'google';
    triggeredBy: 'schedule' | 'manual';
}

/**
 * BullMQ worker that processes sync jobs.
 */
export function createSyncWorker(): Worker {
    const worker = new Worker<SyncJobData>(
        'mailserversync',
        async (job: Job<SyncJobData>) => {
            const { tenantId, platform, triggeredBy } = job.data;

            logger.info(`Sync job started`, {
                jobId: job.id,
                tenantId,
                platform,
                triggeredBy,
            });

            if (platform === 'exchange') {
                const result = await exchangeConnector.syncTenant(tenantId);
                logger.info(`Sync job complete`, { jobId: job.id, ...result });
                return result;
            } else if (platform === 'google') {
                const result = await googleConnector.syncTenant(tenantId);
                logger.info(`Sync job complete`, { jobId: job.id, ...result });
                return result;
            }
        },
        {
            connection: redisConnection,
            concurrency: 5, // Process up to 5 tenant syncs in parallel
        }
    );

    worker.on('completed', (job) => {
        logger.info(`Sync job completed: ${job.id}`);
    });

    worker.on('failed', (job, err) => {
        logger.error(`Sync job failed: ${job?.id}`, { error: err.message });
    });

    return worker;
}

/**
 * Schedule recurring sync jobs for all active tenants.
 */
export async function scheduleAllTenantSyncs(): Promise<void> {
    const tenants = await db('tenants')
        .where({ sync_enabled: true, status: 'active' })
        .select('id', 'slug', 'mail_platform', 'sync_interval_seconds');

    for (const tenant of tenants) {
        const platforms: string[] = [];
        if (tenant.mail_platform === 'exchange' || tenant.mail_platform === 'both') {
            platforms.push('exchange');
        }
        if (tenant.mail_platform === 'google' || tenant.mail_platform === 'both') {
            platforms.push('google');
        }

        for (const platform of platforms) {
            const jobId = `sync-${tenant.id}-${platform}`;
            const intervalMs = (tenant.sync_interval_seconds || 300) * 1000;

            // Add repeatable job
            await syncQueue.add(
                jobId,
                {
                    tenantId: tenant.id,
                    platform: platform as 'exchange' | 'google',
                    triggeredBy: 'schedule',
                },
                {
                    repeat: {
                        every: intervalMs,
                    },
                    jobId,
                }
            );

            logger.info(`Scheduled ${platform} sync for tenant ${tenant.slug} every ${tenant.sync_interval_seconds}s`);
        }
    }
}

/**
 * Trigger an immediate sync for a specific tenant.
 */
export async function triggerManualSync(
    tenantId: string,
    platform: 'exchange' | 'google'
): Promise<string> {
    const job = await syncQueue.add(
        `manual-sync-${tenantId}-${platform}`,
        {
            tenantId,
            platform,
            triggeredBy: 'manual',
        }
    );

    logger.info(`Manual sync triggered`, { tenantId, platform, jobId: job.id });
    return job.id || '';
}
