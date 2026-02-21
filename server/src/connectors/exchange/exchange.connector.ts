import { db } from '../../config/database';
import { logger } from '../../utils/logger';
import { syncService } from '../../modules/sync/sync.service';
import { userService } from '../../modules/users/user.service';
import { tenantService } from '../../modules/tenants/tenant.service';
import { createExchangeService, buildCredentialsFromDb } from './exchange.auth';
import { exchangeSyncEngine } from './exchange.sync';
import { CrmConnector } from '../crm/crm.connector';
import { decrypt } from '../../utils/crypto';

/**
 * Exchange Connector — top-level orchestrator.
 * Manages sync for all users in a tenant by:
 *   1. Loading tenant credentials
 *   2. Creating EWS service with Secretary User auth
 *   3. Iterating through sync-enabled users
 *   4. Running email/contact/event sync for each user
 */
export class ExchangeConnector {
    /**
     * Run a full sync cycle for a tenant.
     */
    async syncTenant(tenantId: string): Promise<{
        usersProcessed: number;
        totalSynced: number;
        totalSkipped: number;
        totalFailed: number;
        errors: string[];
    }> {
        const result = {
            usersProcessed: 0,
            totalSynced: 0,
            totalSkipped: 0,
            totalFailed: 0,
            errors: [] as string[],
        };

        try {
            // 1. Load tenant credentials
            const credentialRecord = await db('tenant_credentials')
                .where({ tenant_id: tenantId, platform: 'exchange' })
                .first();

            if (!credentialRecord) {
                throw new Error(`No Exchange credentials configured for tenant ${tenantId}`);
            }

            const credentials = buildCredentialsFromDb(credentialRecord);

            // 2. Load tenant for CRM and classification config
            const tenant = await tenantService.getById(tenantId);

            // 3. Create CRM connector if configured
            let crmConnector: CrmConnector | null = null;
            if (tenant.crm_api_url) {
                const crmApiKey = (tenant as any).crm_api_key_encrypted
                    ? decrypt((tenant as any).crm_api_key_encrypted)
                    : '';
                crmConnector = new CrmConnector({
                    baseUrl: tenant.crm_api_url,
                    apiKey: crmApiKey,
                });
            }

            // 4. Get sync-enabled users
            const users = await userService.getSyncEnabledUsers(tenantId);

            logger.info(`Exchange sync starting for tenant ${tenantId}: ${users.length} users`, {
                tenantId,
                userCount: users.length,
            });

            // 5. Process each user
            for (const user of users) {
                if (!user.exchange_mailbox_address || !user.exchange_delegate_granted) {
                    logger.debug(`Skipping user ${user.email}: no Exchange mailbox or delegate not granted`);
                    continue;
                }

                try {
                    // Create EWS service impersonating this user
                    const service = await createExchangeService(
                        credentials,
                        user.exchange_mailbox_address
                    );

                    // Get classification configs for each object type
                    const emailClassConfig = await syncService.getClassificationConfig(tenantId, 'email');
                    const contactClassConfig = await syncService.getClassificationConfig(tenantId, 'contact');
                    const eventClassConfig = await syncService.getClassificationConfig(tenantId, 'event');

                    // Sync emails
                    const emailResult = await exchangeSyncEngine.syncEmails(
                        service, tenantId, user.id, emailClassConfig, crmConnector
                    );
                    result.totalSynced += emailResult.synced;
                    result.totalSkipped += emailResult.skipped;
                    result.totalFailed += emailResult.failed;

                    // Sync contacts
                    const contactResult = await exchangeSyncEngine.syncContacts(
                        service, tenantId, user.id, contactClassConfig, crmConnector
                    );
                    result.totalSynced += contactResult.synced;
                    result.totalSkipped += contactResult.skipped;
                    result.totalFailed += contactResult.failed;

                    // Sync events
                    const eventResult = await exchangeSyncEngine.syncEvents(
                        service, tenantId, user.id, eventClassConfig, crmConnector
                    );
                    result.totalSynced += eventResult.synced;
                    result.totalSkipped += eventResult.skipped;
                    result.totalFailed += eventResult.failed;

                    result.usersProcessed++;
                } catch (err: any) {
                    logger.error(`Exchange sync failed for user ${user.email}`, {
                        tenantId,
                        userId: user.id,
                        error: err.message,
                    });
                    result.errors.push(`User ${user.email}: ${err.message}`);
                }
            }

            logger.info(`Exchange sync complete for tenant ${tenantId}`, result);
        } catch (err: any) {
            logger.error(`Exchange tenant sync failed`, {
                tenantId,
                error: err.message,
            });
            result.errors.push(err.message);
        }

        return result;
    }
}

export const exchangeConnector = new ExchangeConnector();
