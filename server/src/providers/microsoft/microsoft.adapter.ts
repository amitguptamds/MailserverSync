/**
 * Microsoft Adapter — IMailProvider implementation.
 *
 * Supports both EWS (for on-prem Exchange + EWS Impersonation)
 * and Microsoft Graph API (for M365 + admin consent).
 * Delegates auth to the appropriate IAuthStrategy.
 */

import { IMailProvider, FolderInfo } from '../../core/interfaces/provider.interface';
import { Platform, AuthSession, AuthCredential, SyncRequest, ChangeSet, ChangeItem, SyncItem, ItemModification, ObjectType } from '../../core/types';
import { logger } from '../../utils/logger';

export class MicrosoftAdapter implements IMailProvider {
    readonly platform: Platform = 'microsoft';

    async authenticate(credential: AuthCredential): Promise<AuthSession> {
        // Delegates to the appropriate auth strategy (registered in orchestrator)
        throw new Error('Use auth strategy via SyncOrchestrator — not called directly');
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        throw new Error('Use auth strategy via SyncOrchestrator');
    }

    async getChanges(session: AuthSession, request: SyncRequest): Promise<ChangeSet> {
        const targetUser = session.impersonatedUserId || session.userId;

        if (request.watermark) {
            return this.getIncrementalChanges(session, request, targetUser);
        } else {
            return this.getInitialSync(session, request, targetUser);
        }
    }

    async getItem(session: AuthSession, itemId: string, objectType: ObjectType): Promise<SyncItem> {
        const targetUser = session.impersonatedUserId || session.userId;

        // Use Graph API: GET /users/{userId}/messages/{id}
        const endpoint = this.getGraphEndpoint(objectType, targetUser, itemId);
        const response = await fetch(endpoint, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });

        if (!response.ok) throw new Error(`Graph API error: ${response.status}`);
        const data = await response.json() as any;

        return this.normalizeItem(data, objectType);
    }

    async modifyItem(session: AuthSession, itemId: string, modifications: ItemModification): Promise<void> {
        const targetUser = session.impersonatedUserId || session.userId;

        if (modifications.addCategories || modifications.removeCategories) {
            await this.updateCategories(session, targetUser, itemId, modifications);
        }

        if (modifications.moveToFolder) {
            await this.moveItem(session, targetUser, itemId, modifications.moveToFolder);
        }

        if (modifications.updateFields) {
            await this.updateFields(session, targetUser, itemId, modifications.updateFields);
        }

        if (modifications.setFlag !== undefined) {
            await this.setFlag(session, targetUser, itemId, modifications.setFlag);
        }

        logger.info(`Microsoft item modified: ${itemId}`);
    }

    async listFolders(session: AuthSession, objectType: ObjectType): Promise<FolderInfo[]> {
        const targetUser = session.impersonatedUserId || session.userId;
        let endpoint: string;

        switch (objectType) {
            case 'email':
                endpoint = `https://graph.microsoft.com/v1.0/users/${targetUser}/mailFolders`;
                break;
            case 'event':
                endpoint = `https://graph.microsoft.com/v1.0/users/${targetUser}/calendars`;
                break;
            case 'contact':
                endpoint = `https://graph.microsoft.com/v1.0/users/${targetUser}/contactFolders`;
                break;
            default:
                return [];
        }

        const response = await fetch(endpoint, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });

        if (!response.ok) throw new Error(`Graph API folder list error: ${response.status}`);
        const data = await response.json() as any;

        return (data.value || []).map((f: any) => ({
            id: f.id,
            name: f.displayName || f.name,
            parentId: f.parentFolderId,
            itemCount: f.totalItemCount || f.childFolderCount,
        }));
    }

    // ═══ Private: Sync Operations ═══

    private async getIncrementalChanges(
        session: AuthSession,
        request: SyncRequest,
        targetUser: string
    ): Promise<ChangeSet> {
        // Use Graph API delta queries
        const deltaUrl = request.watermark!; // The watermark IS the delta link

        const response = await fetch(deltaUrl, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });

        if (!response.ok) throw new Error(`Graph delta query failed: ${response.status}`);
        const data = await response.json() as any;

        const changes: ChangeItem[] = (data.value || []).map((item: any) => ({
            itemId: item.id,
            changeType: item['@removed'] ? 'delete' : 'update',
            objectType: request.objectType,
            data: item['@removed'] ? undefined : this.normalizeItem(item, request.objectType),
        }));

        return {
            changes,
            newWatermark: data['@odata.deltaLink'] || data['@odata.nextLink'] || request.watermark!,
            hasMore: !!data['@odata.nextLink'],
        };
    }

    private async getInitialSync(
        session: AuthSession,
        request: SyncRequest,
        targetUser: string
    ): Promise<ChangeSet> {
        const endpoint = this.getDeltaEndpoint(request.objectType, targetUser);
        const url = `${endpoint}?$top=${request.maxItems || 50}`;

        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                Prefer: 'odata.maxpagesize=50',
            },
        });

        if (!response.ok) throw new Error(`Graph initial sync failed: ${response.status}`);
        const data = await response.json() as any;

        const changes: ChangeItem[] = (data.value || []).map((item: any) => ({
            itemId: item.id,
            changeType: 'create' as const,
            objectType: request.objectType,
            data: this.normalizeItem(item, request.objectType),
        }));

        return {
            changes,
            newWatermark: data['@odata.deltaLink'] || data['@odata.nextLink'] || '',
            hasMore: !!data['@odata.nextLink'],
        };
    }

    // ═══ Private: Helpers ═══

    private getDeltaEndpoint(objectType: ObjectType, userId: string): string {
        switch (objectType) {
            case 'email': return `https://graph.microsoft.com/v1.0/users/${userId}/mailFolders/inbox/messages/delta`;
            case 'event': return `https://graph.microsoft.com/v1.0/users/${userId}/calendarView/delta`;
            case 'contact': return `https://graph.microsoft.com/v1.0/users/${userId}/contacts/delta`;
        }
    }

    private getGraphEndpoint(objectType: ObjectType, userId: string, itemId: string): string {
        switch (objectType) {
            case 'email': return `https://graph.microsoft.com/v1.0/users/${userId}/messages/${itemId}`;
            case 'event': return `https://graph.microsoft.com/v1.0/users/${userId}/events/${itemId}`;
            case 'contact': return `https://graph.microsoft.com/v1.0/users/${userId}/contacts/${itemId}`;
        }
    }

    private normalizeItem(raw: any, objectType: ObjectType): SyncItem {
        const base = {
            id: raw.id,
            objectType,
            platform: 'microsoft' as Platform,
            rawData: raw,
        };

        switch (objectType) {
            case 'email':
                return {
                    ...base,
                    data: {
                        subject: raw.subject,
                        from: raw.from?.emailAddress?.address,
                        to: (raw.toRecipients || []).map((r: any) => r.emailAddress?.address),
                        cc: (raw.ccRecipients || []).map((r: any) => r.emailAddress?.address),
                        body: raw.body?.content,
                        bodyType: raw.body?.contentType,
                        receivedAt: raw.receivedDateTime,
                        sentAt: raw.sentDateTime,
                        isRead: raw.isRead,
                        importance: raw.importance,
                        categories: raw.categories || [],
                        hasAttachments: raw.hasAttachments,
                        internetMessageId: raw.internetMessageId,
                        conversationId: raw.conversationId,
                    },
                };

            case 'contact':
                return {
                    ...base,
                    data: {
                        displayName: raw.displayName,
                        givenName: raw.givenName,
                        surname: raw.surname,
                        emailAddresses: (raw.emailAddresses || []).map((e: any) => e.address),
                        phoneNumbers: (raw.phones || []).map((p: any) => p.number),
                        company: raw.companyName,
                        jobTitle: raw.jobTitle,
                        department: raw.department,
                    },
                };

            case 'event':
                return {
                    ...base,
                    data: {
                        subject: raw.subject,
                        body: raw.body?.content,
                        start: raw.start?.dateTime,
                        end: raw.end?.dateTime,
                        organizer: raw.organizer?.emailAddress?.address,
                        attendees: (raw.attendees || []).map((a: any) => ({
                            email: a.emailAddress?.address,
                            name: a.emailAddress?.name,
                            response: a.status?.response,
                        })),
                        location: raw.location?.displayName,
                        isOnline: raw.isOnlineMeeting,
                        isCancelled: raw.isCancelled,
                    },
                };
        }
    }

    private async updateCategories(
        session: AuthSession,
        userId: string,
        itemId: string,
        mods: ItemModification
    ): Promise<void> {
        const current = await this.getItem(session, itemId, 'email');
        let categories: string[] = current.data.categories || [];

        if (mods.addCategories) {
            categories = [...new Set([...categories, ...mods.addCategories])];
        }
        if (mods.removeCategories) {
            categories = categories.filter(c => !mods.removeCategories!.includes(c));
        }

        await fetch(`https://graph.microsoft.com/v1.0/users/${userId}/messages/${itemId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ categories }),
        });
    }

    private async moveItem(session: AuthSession, userId: string, itemId: string, folderId: string): Promise<void> {
        await fetch(`https://graph.microsoft.com/v1.0/users/${userId}/messages/${itemId}/move`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ destinationId: folderId }),
        });
    }

    private async updateFields(session: AuthSession, userId: string, itemId: string, fields: Record<string, any>): Promise<void> {
        await fetch(`https://graph.microsoft.com/v1.0/users/${userId}/messages/${itemId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(fields),
        });
    }

    private async setFlag(session: AuthSession, userId: string, itemId: string, flagged: boolean): Promise<void> {
        await fetch(`https://graph.microsoft.com/v1.0/users/${userId}/messages/${itemId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ flag: { flagStatus: flagged ? 'flagged' : 'notFlagged' } }),
        });
    }
}
