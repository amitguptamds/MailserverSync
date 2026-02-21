import { db } from '../../config/database';
import { logger } from '../../utils/logger';
import { syncService } from '../../modules/sync/sync.service';
import { userService } from '../../modules/users/user.service';
import { tenantService } from '../../modules/tenants/tenant.service';
import { buildGoogleAuthFromDb, GOOGLE_SCOPES } from './google.auth';
import { gmailSyncEngine } from './gmail.sync';
import { calendarSyncEngine } from './calendar.sync';
import { peopleSyncEngine } from './people.sync';
import { CrmConnector } from '../crm/crm.connector';
import { decrypt } from '../../utils/crypto';

/**
 * Google Workspace Connector — top-level orchestrator.
 * Manages sync for all users in a tenant by:
 *   1. Loading tenant Google service account credentials
 *   2. Iterating through sync-enabled users
 *   3. Creating auth clients impersonating each user
 *   4. Running Gmail/Calendar/Contacts sync for each user
 */
export class GoogleConnector {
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
            const credentialRecord = await db('tenant_credentials')
                .where({ tenant_id: tenantId, platform: 'google' })
                .first();

            if (!credentialRecord) {
                throw new Error(`No Google credentials configured for tenant ${tenantId}`);
            }

            const tenant = await tenantService.getById(tenantId);

            let crmConnector: CrmConnector | null = null;
            if (tenant.crm_api_url) {
                const crmApiKey = (tenant as any).crm_api_key_encrypted
                    ? decrypt((tenant as any).crm_api_key_encrypted)
                    : '';
                crmConnector = new CrmConnector({ baseUrl: tenant.crm_api_url, apiKey: crmApiKey });
            }

            const users = await userService.getSyncEnabledUsers(tenantId);

            logger.info(`Google sync starting for tenant ${tenantId}: ${users.length} users`, {
                tenantId, userCount: users.length,
            });

            for (const user of users) {
                if (!user.google_user_email || !user.google_delegation_active) {
                    logger.debug(`Skipping user ${user.email}: no Google delegation`);
                    continue;
                }

                try {
                    // Determine required scopes
                    const scopes = [
                        GOOGLE_SCOPES.GMAIL_READONLY,
                        GOOGLE_SCOPES.GMAIL_MODIFY,
                        GOOGLE_SCOPES.CALENDAR_READONLY,
                        GOOGLE_SCOPES.CONTACTS_READONLY,
                    ];

                    const auth = await buildGoogleAuthFromDb(credentialRecord, user.google_user_email, scopes);
                    const emailClassConfig = await syncService.getClassificationConfig(tenantId, 'email');
                    const contactClassConfig = await syncService.getClassificationConfig(tenantId, 'contact');
                    const eventClassConfig = await syncService.getClassificationConfig(tenantId, 'event');

                    // Sync Gmail
                    const emailResult = await gmailSyncEngine.syncEmails(
                        auth, tenantId, user.id, user.google_user_email, emailClassConfig, crmConnector
                    );
                    result.totalSynced += emailResult.synced;
                    result.totalSkipped += emailResult.skipped;
                    result.totalFailed += emailResult.failed;

                    // Sync Calendar
                    const eventResult = await calendarSyncEngine.syncEvents(
                        auth, tenantId, user.id, eventClassConfig, crmConnector
                    );
                    result.totalSynced += eventResult.synced;
                    result.totalSkipped += eventResult.skipped;
                    result.totalFailed += eventResult.failed;

                    // Sync Contacts
                    const contactResult = await peopleSyncEngine.syncContacts(
                        auth, tenantId, user.id, contactClassConfig, crmConnector
                    );
                    result.totalSynced += contactResult.synced;
                    result.totalSkipped += contactResult.skipped;
                    result.totalFailed += contactResult.failed;

                    result.usersProcessed++;
                } catch (err: any) {
                    logger.error(`Google sync failed for user ${user.email}`, {
                        tenantId, userId: user.id, error: err.message,
                    });
                    result.errors.push(`User ${user.email}: ${err.message}`);
                }
            }

            logger.info(`Google sync complete for tenant ${tenantId}`, result);
        } catch (err: any) {
            logger.error(`Google tenant sync failed`, { tenantId, error: err.message });
            result.errors.push(err.message);
        }

        return result;
    }
}

export const googleConnector = new GoogleConnector();
