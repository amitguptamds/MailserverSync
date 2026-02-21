import { google, Auth } from 'googleapis';
import { logger } from '../../utils/logger';
import { syncService } from '../../modules/sync/sync.service';
import { classificationClient } from '../classification/classification.client';
import {
    ClassificationConfig,
    ContactObjectData,
    ClassificationResponse,
} from '../classification/classification.types';
import { CrmConnector } from '../crm/crm.connector';

/**
 * Google Contacts (People API) Sync Engine.
 * Syncs contacts using the People API with syncToken-based incremental sync.
 */
export class PeopleSyncEngine {
    async syncContacts(
        auth: Auth.JWT,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<{ synced: number; skipped: number; failed: number }> {
        const result = { synced: 0, skipped: 0, failed: 0 };
        const people = google.people({ version: 'v1', auth });

        try {
            const syncState = await syncService.getSyncState(tenantId, userId, 'contact', 'GoogleContacts');
            const savedSyncToken = syncState?.google_sync_token;

            let connections: any[] = [];
            let nextSyncToken: string | undefined;
            let nextPageToken: string | undefined;

            if (savedSyncToken) {
                // Incremental sync
                try {
                    const res = await people.people.connections.list({
                        resourceName: 'people/me',
                        personFields: 'names,emailAddresses,phoneNumbers,organizations',
                        syncToken: savedSyncToken,
                    });
                    connections = res.data.connections || [];
                    nextSyncToken = res.data.nextSyncToken || undefined;
                } catch (err: any) {
                    if (err.code === 410) {
                        logger.warn('People API syncToken expired, full re-sync', { tenantId, userId });
                        await syncService.updateSyncState(tenantId, userId, 'contact', 'GoogleContacts', {
                            google_sync_token: null,
                        });
                        return this.syncContacts(auth, tenantId, userId, classificationConfig, crmConnector);
                    }
                    throw err;
                }
            } else {
                // Initial sync — get all contacts
                const res = await people.people.connections.list({
                    resourceName: 'people/me',
                    pageSize: 1000,
                    personFields: 'names,emailAddresses,phoneNumbers,organizations',
                });
                connections = res.data.connections || [];
                nextSyncToken = res.data.nextSyncToken || undefined;
            }

            logger.info(`Google Contacts sync: ${connections.length} contacts found`, { tenantId, userId });

            for (const person of connections) {
                try {
                    await this.processContact(person, tenantId, userId, classificationConfig, crmConnector);
                    result.synced++;
                } catch (err: any) {
                    logger.error('Failed to process contact', { error: err.message });
                    result.failed++;
                    await syncService.addToDeadLetterQueue({
                        tenant_id: tenantId, user_id: userId,
                        object_type: 'contact', source_system: 'google',
                        source_item_id: person.resourceName || 'unknown',
                        item_payload: person,
                        error_message: err.message,
                    });
                }
            }

            if (nextSyncToken) {
                await syncService.updateSyncState(tenantId, userId, 'contact', 'GoogleContacts', {
                    google_sync_token: nextSyncToken,
                    items_synced_total: (syncState?.items_synced_total || 0) + result.synced,
                });
            }
        } catch (err: any) {
            logger.error('Google Contacts sync failed', { tenantId, userId, error: err.message });
            throw err;
        }

        return result;
    }

    private async processContact(
        person: any,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<void> {
        const startTime = Date.now();

        const displayName = (person.names && person.names[0]?.displayName) || '';
        const emailAddresses = (person.emailAddresses || []).map((e: any) => e.value);
        const phoneNumbers = (person.phoneNumbers || []).map((p: any) => p.value);
        const org = person.organizations?.[0] || {};

        const contactData: ContactObjectData = {
            contactId: person.resourceName || '',
            displayName,
            emailAddresses,
            phoneNumbers,
            company: org.name || '',
            jobTitle: org.title || '',
            department: org.department || '',
        };

        let classificationResult: ClassificationResponse = { action: 'process' };
        if (classificationConfig) {
            classificationResult = await classificationClient.classify(classificationConfig, {
                tenantId, userId, objectType: 'contact', sourceSystem: 'google',
                objectData: contactData, timestamp: new Date().toISOString(),
            });
        }

        let syncedToCrm = false;
        let crmEntityId: string | undefined;

        if (classificationResult.action === 'process' && classificationResult.workflows) {
            if (classificationResult.workflows.syncToCrm && crmConnector) {
                try {
                    const entity = await crmConnector.request('POST', '/contacts', {
                        ...classificationResult.workflows.syncToCrm.mappingData,
                        displayName: contactData.displayName,
                        emailAddresses: contactData.emailAddresses,
                        phoneNumbers: contactData.phoneNumbers,
                        company: contactData.company, jobTitle: contactData.jobTitle,
                    });
                    syncedToCrm = true;
                    crmEntityId = entity?.id;
                } catch (err: any) {
                    logger.error('Failed to sync contact to CRM', { error: err.message });
                }
            }

            if (classificationResult.workflows.triggerWebhook) {
                try {
                    await fetch(classificationResult.workflows.triggerWebhook.url, {
                        method: classificationResult.workflows.triggerWebhook.method || 'POST',
                        headers: { 'Content-Type': 'application/json', ...classificationResult.workflows.triggerWebhook.headers },
                        body: JSON.stringify(classificationResult.workflows.triggerWebhook.payload),
                    });
                } catch (err: any) {
                    logger.error('Webhook failed', { error: err.message });
                }
            }
        }

        await syncService.writeSyncLog({
            tenant_id: tenantId, user_id: userId,
            object_type: 'contact', source_system: 'google',
            source_item_id: person.resourceName || '',
            classification_action: classificationResult.action,
            classification_response: classificationResult,
            synced_to_crm: syncedToCrm, crm_entity_id: crmEntityId,
            status: classificationResult.action === 'skip' ? 'skipped' : 'success',
            duration_ms: Date.now() - startTime,
        });
    }
}

export const peopleSyncEngine = new PeopleSyncEngine();
