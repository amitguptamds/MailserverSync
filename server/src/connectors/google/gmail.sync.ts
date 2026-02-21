import { google, Auth } from 'googleapis';
import { logger } from '../../utils/logger';
import { syncService } from '../../modules/sync/sync.service';
import { classificationClient } from '../classification/classification.client';
import {
    ClassificationConfig,
    EmailObjectData,
    ClassificationResponse,
} from '../classification/classification.types';
import { CrmConnector } from '../crm/crm.connector';

/**
 * Gmail Sync Engine.
 * Performs incremental sync of emails from Gmail using historyId-based change tracking.
 */
export class GmailSyncEngine {
    async syncEmails(
        auth: Auth.JWT,
        tenantId: string,
        userId: string,
        userEmail: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<{ synced: number; skipped: number; failed: number }> {
        const result = { synced: 0, skipped: 0, failed: 0 };
        const gmail = google.gmail({ version: 'v1', auth });

        try {
            const syncState = await syncService.getSyncState(tenantId, userId, 'email', 'Gmail');
            const savedHistoryId = syncState?.gmail_history_id;

            if (!savedHistoryId) {
                // Initial sync — get recent messages and save historyId
                const profile = await gmail.users.getProfile({ userId: 'me' });
                const historyId = profile.data.historyId;

                // Fetch recent messages (last 100)
                const listResult = await gmail.users.messages.list({
                    userId: 'me',
                    maxResults: 100,
                });

                const messages = listResult.data.messages || [];
                logger.info(`Gmail initial sync: ${messages.length} messages found`, { tenantId, userId });

                for (const msgRef of messages) {
                    try {
                        await this.processMessage(gmail, msgRef.id!, tenantId, userId, classificationConfig, crmConnector);
                        result.synced++;
                    } catch (err: any) {
                        logger.error('Failed to process Gmail message', { error: err.message });
                        result.failed++;
                        await syncService.addToDeadLetterQueue({
                            tenant_id: tenantId, user_id: userId,
                            object_type: 'email', source_system: 'google',
                            source_item_id: msgRef.id!, item_payload: { messageId: msgRef.id },
                            error_message: err.message,
                        });
                    }
                }

                await syncService.updateSyncState(tenantId, userId, 'email', 'Gmail', {
                    gmail_history_id: historyId,
                    items_synced_total: result.synced,
                });
            } else {
                // Incremental sync — use history API
                try {
                    const historyResult = await gmail.users.history.list({
                        userId: 'me',
                        startHistoryId: savedHistoryId,
                        historyTypes: ['messageAdded'],
                    });

                    const histories = historyResult.data.history || [];
                    const newHistoryId = historyResult.data.historyId;

                    let messageIds: string[] = [];
                    for (const history of histories) {
                        for (const added of history.messagesAdded || []) {
                            if (added.message?.id) {
                                messageIds.push(added.message.id);
                            }
                        }
                    }

                    // Deduplicate
                    messageIds = [...new Set(messageIds)];

                    logger.info(`Gmail incremental sync: ${messageIds.length} new messages`, { tenantId, userId });

                    for (const messageId of messageIds) {
                        try {
                            await this.processMessage(gmail, messageId, tenantId, userId, classificationConfig, crmConnector);
                            result.synced++;
                        } catch (err: any) {
                            logger.error('Failed to process Gmail message', { error: err.message });
                            result.failed++;
                            await syncService.addToDeadLetterQueue({
                                tenant_id: tenantId, user_id: userId,
                                object_type: 'email', source_system: 'google',
                                source_item_id: messageId, item_payload: { messageId },
                                error_message: err.message,
                            });
                        }
                    }

                    await syncService.updateSyncState(tenantId, userId, 'email', 'Gmail', {
                        gmail_history_id: newHistoryId || savedHistoryId,
                        items_synced_total: (syncState.items_synced_total || 0) + result.synced,
                    });
                } catch (err: any) {
                    // If historyId is too old, Gmail returns 404. Do a full re-sync.
                    if (err.code === 404) {
                        logger.warn('Gmail historyId expired, performing full re-sync', { tenantId, userId });
                        // Reset sync state and re-run
                        await syncService.updateSyncState(tenantId, userId, 'email', 'Gmail', {
                            gmail_history_id: null,
                        });
                        return this.syncEmails(auth, tenantId, userId, userEmail, classificationConfig, crmConnector);
                    }
                    throw err;
                }
            }
        } catch (err: any) {
            logger.error('Gmail sync failed', { tenantId, userId, error: err.message });
            throw err;
        }

        return result;
    }

    private async processMessage(
        gmail: ReturnType<typeof google.gmail>,
        messageId: string,
        tenantId: string,
        userId: string,
        classificationConfig: ClassificationConfig | null,
        crmConnector: CrmConnector | null
    ): Promise<void> {
        const startTime = Date.now();

        // Fetch full message
        const msg = await gmail.users.messages.get({
            userId: 'me',
            id: messageId,
            format: 'full',
        });

        const headers = msg.data.payload?.headers || [];
        const getHeader = (name: string) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

        const emailData: EmailObjectData = {
            messageId: msg.data.id!,
            from: getHeader('From'),
            to: getHeader('To').split(',').map((s) => s.trim()).filter(Boolean),
            cc: getHeader('Cc').split(',').map((s) => s.trim()).filter(Boolean),
            subject: getHeader('Subject'),
            bodyPreview: (msg.data.snippet || '').substring(0, 500),
            hasAttachments: (msg.data.payload?.parts || []).some((p) => p.filename && p.filename.length > 0),
            attachmentNames: (msg.data.payload?.parts || [])
                .filter((p) => p.filename && p.filename.length > 0)
                .map((p) => p.filename!),
            receivedAt: new Date(parseInt(msg.data.internalDate || '0')).toISOString(),
        };

        let classificationResult: ClassificationResponse = { action: 'process' };
        if (classificationConfig) {
            classificationResult = await classificationClient.classify(classificationConfig, {
                tenantId, userId, objectType: 'email', sourceSystem: 'google',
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
                    sourceModifications = await this.modifyGmailMessage(
                        gmail, messageId, classificationResult.workflows.modifySource
                    );
                    sourceModified = true;
                } catch (err: any) {
                    logger.error('Failed to modify Gmail message', { error: err.message });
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
            object_type: 'email', source_system: 'google',
            source_item_id: messageId,
            classification_action: classificationResult.action,
            classification_response: classificationResult,
            synced_to_crm: syncedToCrm, crm_entity_id: crmEntityId,
            source_modified: sourceModified, source_modifications: sourceModifications,
            status: classificationResult.action === 'skip' ? 'skipped' : 'success',
            duration_ms: Date.now() - startTime,
        });
    }

    /**
     * Modify a Gmail message — add/remove labels (Gmail's equivalent of categories/folders).
     */
    private async modifyGmailMessage(
        gmail: ReturnType<typeof google.gmail>,
        messageId: string,
        modifySource: any
    ): Promise<Record<string, any>> {
        const modifications: Record<string, any> = {};

        const addLabelIds: string[] = modifySource.addLabels || [];
        const removeLabelIds: string[] = modifySource.removeLabels || [];

        if (addLabelIds.length || removeLabelIds.length) {
            await gmail.users.messages.modify({
                userId: 'me',
                id: messageId,
                requestBody: {
                    addLabelIds,
                    removeLabelIds,
                },
            });
            modifications.labelsAdded = addLabelIds;
            modifications.labelsRemoved = removeLabelIds;
        }

        return modifications;
    }
}

export const gmailSyncEngine = new GmailSyncEngine();
