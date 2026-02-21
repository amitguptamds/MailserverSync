import { google, Auth } from 'googleapis';
import { logger } from '../../utils/logger';
import { syncService } from '../../modules/sync/sync.service';
import { classificationClient } from '../classification/classification.client';
import {
    ClassificationConfig,
    EventObjectData,
    ClassificationResponse,
} from '../classification/classification.types';
import { CrmConnector } from '../crm/crm.connector';

/**
 * Google Calendar Sync Engine.
 * Performs incremental sync of calendar events using syncToken-based change tracking.
 */
export class CalendarSyncEngine {
    async syncEvents(
        auth: Auth.JWT,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<{ synced: number; skipped: number; failed: number }> {
        const result = { synced: 0, skipped: 0, failed: 0 };
        const calendar = google.calendar({ version: 'v3', auth });

        try {
            const syncState = await syncService.getSyncState(tenantId, userId, 'event', 'GoogleCalendar');
            const savedSyncToken = syncState?.google_sync_token;

            let events: any[] = [];
            let nextSyncToken: string | undefined;

            if (savedSyncToken) {
                // Incremental sync
                try {
                    const res = await calendar.events.list({
                        calendarId: 'primary',
                        syncToken: savedSyncToken,
                    });
                    events = res.data.items || [];
                    nextSyncToken = res.data.nextSyncToken || undefined;
                } catch (err: any) {
                    if (err.code === 410) {
                        // Token expired — full re-sync
                        logger.warn('Google Calendar syncToken expired, full re-sync', { tenantId, userId });
                        await syncService.updateSyncState(tenantId, userId, 'event', 'GoogleCalendar', {
                            google_sync_token: null,
                        });
                        return this.syncEvents(auth, tenantId, userId, classificationConfig, crmConnector);
                    }
                    throw err;
                }
            } else {
                // Initial sync — get events from the last 30 days
                const timeMin = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
                const res = await calendar.events.list({
                    calendarId: 'primary',
                    timeMin,
                    maxResults: 500,
                    singleEvents: true,
                    orderBy: 'startTime',
                });
                events = res.data.items || [];
                nextSyncToken = res.data.nextSyncToken || undefined;
            }

            logger.info(`Google Calendar sync: ${events.length} events found`, { tenantId, userId });

            for (const event of events) {
                if (event.status === 'cancelled') continue;

                try {
                    await this.processEvent(event, tenantId, userId, classificationConfig, crmConnector);
                    result.synced++;
                } catch (err: any) {
                    logger.error('Failed to process calendar event', { error: err.message });
                    result.failed++;
                    await syncService.addToDeadLetterQueue({
                        tenant_id: tenantId, user_id: userId,
                        object_type: 'event', source_system: 'google',
                        source_item_id: event.id, item_payload: event,
                        error_message: err.message,
                    });
                }
            }

            if (nextSyncToken) {
                await syncService.updateSyncState(tenantId, userId, 'event', 'GoogleCalendar', {
                    google_sync_token: nextSyncToken,
                    items_synced_total: (syncState?.items_synced_total || 0) + result.synced,
                });
            }
        } catch (err: any) {
            logger.error('Google Calendar sync failed', { tenantId, userId, error: err.message });
            throw err;
        }

        return result;
    }

    private async processEvent(
        event: any,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<void> {
        const startTime = Date.now();

        const eventData: EventObjectData = {
            eventId: event.id,
            subject: event.summary || '',
            body: event.description || '',
            startTime: event.start?.dateTime || event.start?.date || '',
            endTime: event.end?.dateTime || event.end?.date || '',
            location: event.location || '',
            organizer: event.organizer?.email || '',
            attendees: (event.attendees || []).map((a: any) => ({
                email: a.email,
                name: a.displayName,
                responseStatus: a.responseStatus,
            })),
            isAllDay: !!event.start?.date,
        };

        let classificationResult: ClassificationResponse = { action: 'process' };
        if (classificationConfig) {
            classificationResult = await classificationClient.classify(classificationConfig, {
                tenantId, userId, objectType: 'event', sourceSystem: 'google',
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
                        subject: eventData.subject,
                        startTime: eventData.startTime, endTime: eventData.endTime,
                        location: eventData.location, attendees: eventData.attendees,
                    });
                    syncedToCrm = true;
                    crmEntityId = interaction?.id;
                } catch (err: any) {
                    logger.error('Failed to sync event to CRM', { error: err.message });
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
            object_type: 'event', source_system: 'google',
            source_item_id: event.id,
            classification_action: classificationResult.action,
            classification_response: classificationResult,
            synced_to_crm: syncedToCrm, crm_entity_id: crmEntityId,
            status: classificationResult.action === 'skip' ? 'skipped' : 'success',
            duration_ms: Date.now() - startTime,
        });
    }
}

export const calendarSyncEngine = new CalendarSyncEngine();
