import {
    ExchangeService,
    WellKnownFolderName,
    EmailMessage,
    Appointment,
    Contact,
    PropertySet,
    SyncFolderItemsScope,
    ChangeType,
    FolderId,
} from 'ews-javascript-api';
import { logger } from '../../utils/logger';
import { syncService } from '../../modules/sync/sync.service';
import { classificationClient } from '../classification/classification.client';
import {
    ClassificationConfig,
    EmailObjectData,
    ContactObjectData,
    EventObjectData,
    ClassificationResponse,
} from '../classification/classification.types';
import { CrmConnector } from '../crm/crm.connector';

/**
 * Exchange Sync Engine.
 * Performs incremental sync of emails, contacts, and events from Exchange
 * using the Secretary User delegation model and EWS SyncFolderItems.
 * 
 * NOTE: The ews-javascript-api library has its own type system that differs
 * from standard JS patterns. We use `any` casts where the library types
 * don't exactly match standard TypeScript conventions.
 */
export class ExchangeSyncEngine {
    /**
     * Sync emails for a specific user.
     */
    async syncEmails(
        service: ExchangeService,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<{ synced: number; skipped: number; failed: number }> {
        const result = { synced: 0, skipped: 0, failed: 0 };
        const folderName = 'Inbox';

        try {
            const syncState = await syncService.getSyncState(tenantId, userId, 'email', folderName);
            const savedSyncState = syncState?.ews_sync_state || null;

            // SyncFolderItems with EWS — using any cast for library compatibility
            const syncResult: any = await service.SyncFolderItems(
                new FolderId(WellKnownFolderName.Inbox),
                PropertySet.FirstClassProperties,
                [] as any, // ignored items
                512,
                SyncFolderItemsScope.NormalItems,
                savedSyncState
            );

            const changeCount = syncResult.Count || 0;
            logger.info(`Exchange email sync: ${changeCount} changes found`, { tenantId, userId });

            for (let i = 0; i < changeCount; i++) {
                const change: any = syncResult.GetEnumerator ? syncResult.GetEnumerator()[i] : syncResult.__thisIndexer(i);

                if (change.ChangeType === ChangeType.Create || change.ChangeType === ChangeType.Update) {
                    try {
                        const item = change.Item;
                        if (item instanceof EmailMessage) {
                            await this.processEmail(service, item, tenantId, userId, classificationConfig, crmConnector);
                            result.synced++;
                        }
                    } catch (err: any) {
                        logger.error('Failed to process email', { tenantId, userId, error: err.message });
                        result.failed++;
                        await syncService.addToDeadLetterQueue({
                            tenant_id: tenantId, user_id: userId,
                            object_type: 'email', source_system: 'exchange',
                            source_item_id: change.Item?.Id?.UniqueId || 'unknown',
                            item_payload: { changeType: change.ChangeType },
                            error_message: err.message, error_stack: err.stack,
                        });
                    }
                }
            }

            await syncService.updateSyncState(tenantId, userId, 'email', folderName, {
                ews_sync_state: syncResult.SyncState || syncResult.MoreChangesAvailable ? syncResult.SyncState : savedSyncState,
                items_synced_total: (syncState?.items_synced_total || 0) + result.synced,
            });
        } catch (err: any) {
            logger.error('Exchange email sync failed', { tenantId, userId, error: err.message });
            throw err;
        }

        return result;
    }

    /**
     * Sync calendar events for a specific user.
     */
    async syncEvents(
        service: ExchangeService,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<{ synced: number; skipped: number; failed: number }> {
        const result = { synced: 0, skipped: 0, failed: 0 };

        try {
            const syncState = await syncService.getSyncState(tenantId, userId, 'event', 'Calendar');
            const savedSyncState = syncState?.ews_sync_state || null;

            const syncResult: any = await service.SyncFolderItems(
                new FolderId(WellKnownFolderName.Calendar),
                PropertySet.FirstClassProperties,
                [] as any,
                512,
                SyncFolderItemsScope.NormalItems,
                savedSyncState
            );

            const changeCount = syncResult.Count || 0;
            logger.info(`Exchange event sync: ${changeCount} changes found`, { tenantId, userId });

            for (let i = 0; i < changeCount; i++) {
                const change: any = syncResult.GetEnumerator ? syncResult.GetEnumerator()[i] : syncResult.__thisIndexer(i);

                if (change.ChangeType === ChangeType.Create || change.ChangeType === ChangeType.Update) {
                    try {
                        if (change.Item instanceof Appointment) {
                            await this.processEvent(service, change.Item, tenantId, userId, classificationConfig, crmConnector);
                            result.synced++;
                        }
                    } catch (err: any) {
                        logger.error('Failed to process event', { tenantId, userId, error: err.message });
                        result.failed++;
                        await syncService.addToDeadLetterQueue({
                            tenant_id: tenantId, user_id: userId,
                            object_type: 'event', source_system: 'exchange',
                            source_item_id: change.Item?.Id?.UniqueId || 'unknown',
                            item_payload: { changeType: change.ChangeType },
                            error_message: err.message, error_stack: err.stack,
                        });
                    }
                }
            }

            await syncService.updateSyncState(tenantId, userId, 'event', 'Calendar', {
                ews_sync_state: syncResult.SyncState,
                items_synced_total: (syncState?.items_synced_total || 0) + result.synced,
            });
        } catch (err: any) {
            logger.error('Exchange event sync failed', { tenantId, userId, error: err.message });
            throw err;
        }

        return result;
    }

    /**
     * Sync contacts for a specific user.
     */
    async syncContacts(
        service: ExchangeService,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<{ synced: number; skipped: number; failed: number }> {
        const result = { synced: 0, skipped: 0, failed: 0 };

        try {
            const syncState = await syncService.getSyncState(tenantId, userId, 'contact', 'Contacts');
            const savedSyncState = syncState?.ews_sync_state || null;

            const syncResult: any = await service.SyncFolderItems(
                new FolderId(WellKnownFolderName.Contacts),
                PropertySet.FirstClassProperties,
                [] as any,
                512,
                SyncFolderItemsScope.NormalItems,
                savedSyncState
            );

            const changeCount = syncResult.Count || 0;
            logger.info(`Exchange contact sync: ${changeCount} changes found`, { tenantId, userId });

            for (let i = 0; i < changeCount; i++) {
                const change: any = syncResult.GetEnumerator ? syncResult.GetEnumerator()[i] : syncResult.__thisIndexer(i);

                if (change.ChangeType === ChangeType.Create || change.ChangeType === ChangeType.Update) {
                    try {
                        if (change.Item instanceof Contact) {
                            await this.processContact(service, change.Item, tenantId, userId, classificationConfig, crmConnector);
                            result.synced++;
                        }
                    } catch (err: any) {
                        logger.error('Failed to process contact', { tenantId, userId, error: err.message });
                        result.failed++;
                        await syncService.addToDeadLetterQueue({
                            tenant_id: tenantId, user_id: userId,
                            object_type: 'contact', source_system: 'exchange',
                            source_item_id: change.Item?.Id?.UniqueId || 'unknown',
                            item_payload: { changeType: change.ChangeType },
                            error_message: err.message, error_stack: err.stack,
                        });
                    }
                }
            }

            await syncService.updateSyncState(tenantId, userId, 'contact', 'Contacts', {
                ews_sync_state: syncResult.SyncState,
                items_synced_total: (syncState?.items_synced_total || 0) + result.synced,
            });
        } catch (err: any) {
            logger.error('Exchange contact sync failed', { tenantId, userId, error: err.message });
            throw err;
        }

        return result;
    }

    // ========================================================
    // Private processing methods
    // ========================================================

    private async processEmail(
        service: ExchangeService,
        email: EmailMessage,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<void> {
        const startTime = Date.now();
        const emailAny = email as any;

        const emailData: EmailObjectData = {
            messageId: emailAny.InternetMessageId || email.Id.UniqueId,
            from: emailAny.From?.Address || '',
            to: this.extractRecipients(emailAny.ToRecipients),
            cc: this.extractRecipients(emailAny.CcRecipients),
            subject: emailAny.Subject || '',
            bodyPreview: (emailAny.Body?.Text || '').substring(0, 500),
            hasAttachments: emailAny.HasAttachments || false,
            attachmentNames: this.extractAttachmentNames(emailAny.Attachments),
            receivedAt: emailAny.DateTimeReceived?.ToISOString?.() || new Date().toISOString(),
        };

        let classificationResult: ClassificationResponse = { action: 'process' };
        if (classificationConfig) {
            classificationResult = await classificationClient.classify(classificationConfig, {
                tenantId, userId, objectType: 'email', sourceSystem: 'exchange',
                objectData: emailData, timestamp: new Date().toISOString(),
            });
        }

        let syncedToCrm = false;
        let crmEntityId: string | undefined;
        let sourceModified = false;
        let sourceModifications: any = {};

        if (classificationResult.action === 'process' && classificationResult.workflows) {
            if (classificationResult.workflows.syncToCrm && crmConnector) {
                try {
                    const interaction = await crmConnector.createInteraction({
                        type: 'email',
                        ...classificationResult.workflows.syncToCrm.mappingData,
                        subject: emailData.subject, from: emailData.from,
                        to: emailData.to, cc: emailData.cc,
                        bodyPreview: emailData.bodyPreview, receivedAt: emailData.receivedAt,
                    });
                    syncedToCrm = true;
                    crmEntityId = interaction?.id;
                } catch (err: any) {
                    logger.error('Failed to sync email to CRM', { error: err.message });
                }
            }

            if (classificationResult.workflows.modifySource) {
                try {
                    sourceModifications = await this.executeModifyWorkflow(email, classificationResult.workflows.modifySource);
                    sourceModified = true;
                } catch (err: any) {
                    logger.error('Failed to modify source email', { error: err.message });
                }
            }

            if (classificationResult.workflows.triggerWebhook) {
                await this.executeTriggerWebhook(classificationResult.workflows.triggerWebhook).catch(
                    (err: any) => logger.error('Webhook failed', { error: err.message })
                );
            }
        }

        await syncService.writeSyncLog({
            tenant_id: tenantId, user_id: userId,
            object_type: 'email', source_system: 'exchange',
            source_item_id: email.Id.UniqueId,
            classification_action: classificationResult.action,
            classification_response: classificationResult,
            workflows_executed: classificationResult.workflows || {},
            synced_to_crm: syncedToCrm, crm_entity_id: crmEntityId,
            source_modified: sourceModified, source_modifications: sourceModifications,
            status: classificationResult.action === 'skip' ? 'skipped' : 'success',
            duration_ms: Date.now() - startTime,
        });
    }

    private async processEvent(
        service: ExchangeService,
        appointment: Appointment,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<void> {
        const startTime = Date.now();
        const apptAny = appointment as any;

        const eventData: EventObjectData = {
            eventId: appointment.Id.UniqueId,
            subject: apptAny.Subject || '',
            body: (apptAny.Body?.Text || '').substring(0, 500),
            startTime: apptAny.Start?.ToISOString?.() || '',
            endTime: apptAny.End?.ToISOString?.() || '',
            location: apptAny.Location || '',
            organizer: apptAny.Organizer?.Address || '',
            attendees: this.extractAttendees(apptAny.RequiredAttendees),
            isAllDay: apptAny.IsAllDayEvent || false,
        };

        let classificationResult: ClassificationResponse = { action: 'process' };
        if (classificationConfig) {
            classificationResult = await classificationClient.classify(classificationConfig, {
                tenantId, userId, objectType: 'event', sourceSystem: 'exchange',
                objectData: eventData, timestamp: new Date().toISOString(),
            });
        }

        let syncedToCrm = false;
        let crmEntityId: string | undefined;

        if (classificationResult.action === 'process' && classificationResult.workflows) {
            if (classificationResult.workflows.syncToCrm && crmConnector) {
                try {
                    const interaction = await crmConnector.createInteraction({
                        type: 'meeting',
                        ...classificationResult.workflows.syncToCrm.mappingData,
                        subject: eventData.subject, startTime: eventData.startTime,
                        endTime: eventData.endTime, location: eventData.location,
                        attendees: eventData.attendees,
                    });
                    syncedToCrm = true;
                    crmEntityId = interaction?.id;
                } catch (err: any) {
                    logger.error('Failed to sync event to CRM', { error: err.message });
                }
            }

            if (classificationResult.workflows.triggerWebhook) {
                await this.executeTriggerWebhook(classificationResult.workflows.triggerWebhook).catch(
                    (err: any) => logger.error('Webhook failed', { error: err.message })
                );
            }
        }

        await syncService.writeSyncLog({
            tenant_id: tenantId, user_id: userId,
            object_type: 'event', source_system: 'exchange',
            source_item_id: appointment.Id.UniqueId,
            classification_action: classificationResult.action,
            classification_response: classificationResult,
            synced_to_crm: syncedToCrm, crm_entity_id: crmEntityId,
            status: classificationResult.action === 'skip' ? 'skipped' : 'success',
            duration_ms: Date.now() - startTime,
        });
    }

    private async processContact(
        service: ExchangeService,
        contact: Contact,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<void> {
        const startTime = Date.now();
        const contactAny = contact as any;

        const contactData: ContactObjectData = {
            contactId: contact.Id.UniqueId,
            displayName: contactAny.DisplayName || '',
            emailAddresses: this.extractEmailAddresses(contactAny.EmailAddresses),
            company: contactAny.CompanyName || '',
            jobTitle: contactAny.JobTitle || '',
            department: contactAny.Department || '',
        };

        let classificationResult: ClassificationResponse = { action: 'process' };
        if (classificationConfig) {
            classificationResult = await classificationClient.classify(classificationConfig, {
                tenantId, userId, objectType: 'contact', sourceSystem: 'exchange',
                objectData: contactData, timestamp: new Date().toISOString(),
            });
        }

        let syncedToCrm = false;
        let crmEntityId: string | undefined;
        let sourceModified = false;
        let sourceModifications: any = {};

        if (classificationResult.action === 'process' && classificationResult.workflows) {
            if (classificationResult.workflows.syncToCrm && crmConnector) {
                try {
                    const entity = await crmConnector.request('POST', '/contacts', {
                        ...classificationResult.workflows.syncToCrm.mappingData,
                        displayName: contactData.displayName,
                        emailAddresses: contactData.emailAddresses,
                        company: contactData.company, jobTitle: contactData.jobTitle,
                    });
                    syncedToCrm = true;
                    crmEntityId = entity?.id;
                } catch (err: any) {
                    logger.error('Failed to sync contact to CRM', { error: err.message });
                }
            }

            if (classificationResult.workflows.modifySource) {
                try {
                    sourceModifications = await this.executeModifyWorkflow(contact, classificationResult.workflows.modifySource);
                    sourceModified = true;
                } catch (err: any) {
                    logger.error('Failed to modify source contact', { error: err.message });
                }
            }

            if (classificationResult.workflows.triggerWebhook) {
                await this.executeTriggerWebhook(classificationResult.workflows.triggerWebhook).catch(
                    (err: any) => logger.error('Webhook failed', { error: err.message })
                );
            }
        }

        await syncService.writeSyncLog({
            tenant_id: tenantId, user_id: userId,
            object_type: 'contact', source_system: 'exchange',
            source_item_id: contact.Id.UniqueId,
            classification_action: classificationResult.action,
            classification_response: classificationResult,
            synced_to_crm: syncedToCrm, crm_entity_id: crmEntityId,
            source_modified: sourceModified, source_modifications: sourceModifications,
            status: classificationResult.action === 'skip' ? 'skipped' : 'success',
            duration_ms: Date.now() - startTime,
        });
    }

    // ========================================================
    // Helpers
    // ========================================================

    private extractRecipients(recipients: any): string[] {
        if (!recipients) return [];
        try {
            const items = recipients.GetEnumerator?.() || recipients.Items || [];
            return Array.from(items).map((r: any) => r.Address || '');
        } catch { return []; }
    }

    private extractAttendees(attendees: any): { email: string; name?: string; responseStatus?: string }[] {
        if (!attendees) return [];
        try {
            const items = attendees.GetEnumerator?.() || attendees.Items || [];
            return Array.from(items).map((a: any) => ({
                email: a.Address || '',
                name: a.Name,
                responseStatus: a.ResponseType?.toString(),
            }));
        } catch { return []; }
    }

    private extractAttachmentNames(attachments: any): string[] {
        if (!attachments) return [];
        try {
            const items = attachments.GetEnumerator?.() || attachments.Items || [];
            return Array.from(items).map((a: any) => a.Name || '');
        } catch { return []; }
    }

    private extractEmailAddresses(emailAddresses: any): string[] {
        if (!emailAddresses) return [];
        try {
            const entries = emailAddresses.Entries || emailAddresses.GetEnumerator?.() || [];
            return Array.from(entries).map((e: any) => e.Value || e.Address || '');
        } catch { return []; }
    }

    private async executeModifyWorkflow(item: any, modifySource: any): Promise<Record<string, any>> {
        const modifications: Record<string, any> = {};

        if (modifySource.addCategories?.length) {
            try {
                for (const cat of modifySource.addCategories) {
                    item.Categories?.Add?.(cat);
                }
                modifications.categoriesAdded = modifySource.addCategories;
            } catch { /* category add may fail for some item types */ }
        }

        if (modifySource.updateFields) {
            modifications.fieldsUpdated = modifySource.updateFields;
        }

        try {
            await item.Update?.(1); // ConflictResolutionMode.AutoResolve
            modifications.saved = true;
        } catch (err: any) {
            modifications.saved = false;
            modifications.saveError = err.message;
        }

        if (modifySource.moveToFolder) {
            modifications.moveRequested = modifySource.moveToFolder;
        }

        return modifications;
    }

    private async executeTriggerWebhook(webhook: any): Promise<void> {
        const response = await fetch(webhook.url, {
            method: webhook.method || 'POST',
            headers: { 'Content-Type': 'application/json', ...webhook.headers },
            body: JSON.stringify(webhook.payload),
        });
        if (!response.ok) throw new Error(`Webhook failed: ${response.status}`);
        logger.debug('Webhook triggered', { url: webhook.url });
    }
}

export const exchangeSyncEngine = new ExchangeSyncEngine();
