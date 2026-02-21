/**
 * Google Adapter — IMailProvider implementation.
 *
 * Uses Gmail API (history-based delta), Calendar API (syncToken delta),
 * and People API (syncToken delta) for incremental sync.
 */

import { IMailProvider, FolderInfo } from '../../core/interfaces/provider.interface';
import { Platform, AuthSession, AuthCredential, SyncRequest, ChangeSet, ChangeItem, SyncItem, ItemModification, ObjectType } from '../../core/types';
import { logger } from '../../utils/logger';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1';
const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3';
const PEOPLE_BASE = 'https://people.googleapis.com/v1';

export class GoogleAdapter implements IMailProvider {
    readonly platform: Platform = 'google';

    async authenticate(credential: AuthCredential): Promise<AuthSession> {
        throw new Error('Use auth strategy via SyncOrchestrator');
    }

    async refreshSession(session: AuthSession): Promise<AuthSession> {
        throw new Error('Use auth strategy via SyncOrchestrator');
    }

    async getChanges(session: AuthSession, request: SyncRequest): Promise<ChangeSet> {
        switch (request.objectType) {
            case 'email': return this.getEmailChanges(session, request);
            case 'event': return this.getCalendarChanges(session, request);
            case 'contact': return this.getContactChanges(session, request);
            default: throw new Error(`Unsupported object type: ${request.objectType}`);
        }
    }

    async getItem(session: AuthSession, itemId: string, objectType: ObjectType): Promise<SyncItem> {
        const userId = session.impersonatedUserId || session.userId;

        switch (objectType) {
            case 'email': return this.getEmail(session, userId, itemId);
            case 'event': return this.getEvent(session, userId, itemId);
            case 'contact': return this.getContact(session, itemId);
            default: throw new Error(`Unsupported: ${objectType}`);
        }
    }

    async modifyItem(session: AuthSession, itemId: string, modifications: ItemModification): Promise<void> {
        const userId = session.impersonatedUserId || session.userId;

        if (modifications.addLabels || modifications.removeLabels) {
            await this.modifyLabels(session, userId, itemId, modifications);
        }
        logger.info(`Google item modified: ${itemId}`);
    }

    async listFolders(session: AuthSession, objectType: ObjectType): Promise<FolderInfo[]> {
        const userId = session.impersonatedUserId || session.userId;

        if (objectType === 'email') {
            const response = await fetch(`${GMAIL_BASE}/users/${userId}/labels`, {
                headers: { Authorization: `Bearer ${session.accessToken}` },
            });
            if (!response.ok) return [];
            const data = await response.json() as any;
            return (data.labels || []).map((l: any) => ({
                id: l.id,
                name: l.name,
                itemCount: l.messagesTotal,
            }));
        }

        if (objectType === 'event') {
            const response = await fetch(`${CALENDAR_BASE}/users/me/calendarList`, {
                headers: { Authorization: `Bearer ${session.accessToken}` },
            });
            if (!response.ok) return [];
            const data = await response.json() as any;
            return (data.items || []).map((c: any) => ({
                id: c.id,
                name: c.summary,
            }));
        }

        return [];
    }

    // ═══ Private: Email (Gmail) ═══

    private async getEmailChanges(session: AuthSession, request: SyncRequest): Promise<ChangeSet> {
        const userId = session.impersonatedUserId || session.userId;

        if (request.watermark) {
            // Incremental: use history.list
            const url = `${GMAIL_BASE}/users/${userId}/history?startHistoryId=${request.watermark}&maxResults=${request.maxItems || 50}`;
            const response = await fetch(url, {
                headers: { Authorization: `Bearer ${session.accessToken}` },
            });

            if (!response.ok) throw new Error(`Gmail history API error: ${response.status}`);
            const data = await response.json() as any;

            const changes: ChangeItem[] = [];
            for (const history of data.history || []) {
                for (const added of history.messagesAdded || []) {
                    changes.push({
                        itemId: added.message.id,
                        changeType: 'create',
                        objectType: 'email',
                    });
                }
                for (const deleted of history.messagesDeleted || []) {
                    changes.push({
                        itemId: deleted.message.id,
                        changeType: 'delete',
                        objectType: 'email',
                    });
                }
            }

            return {
                changes,
                newWatermark: data.historyId || request.watermark,
                hasMore: !!data.nextPageToken,
            };
        } else {
            // Initial sync: list messages
            const url = `${GMAIL_BASE}/users/${userId}/messages?maxResults=${request.maxItems || 50}`;
            const response = await fetch(url, {
                headers: { Authorization: `Bearer ${session.accessToken}` },
            });

            if (!response.ok) throw new Error(`Gmail list error: ${response.status}`);
            const data = await response.json() as any;

            const changes: ChangeItem[] = (data.messages || []).map((m: any) => ({
                itemId: m.id,
                changeType: 'create' as const,
                objectType: 'email' as ObjectType,
            }));

            // Get the current historyId from profile
            const profileRes = await fetch(`${GMAIL_BASE}/users/${userId}/profile`, {
                headers: { Authorization: `Bearer ${session.accessToken}` },
            });
            const profile = await profileRes.json() as any;

            return {
                changes,
                newWatermark: profile.historyId || '',
                hasMore: !!data.nextPageToken,
            };
        }
    }

    private async getEmail(session: AuthSession, userId: string, messageId: string): Promise<SyncItem> {
        const response = await fetch(`${GMAIL_BASE}/users/${userId}/messages/${messageId}?format=full`, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });

        if (!response.ok) throw new Error(`Gmail get message error: ${response.status}`);
        const raw = await response.json() as any;

        const headers = (raw.payload?.headers || []).reduce((acc: any, h: any) => {
            acc[h.name.toLowerCase()] = h.value;
            return acc;
        }, {} as Record<string, string>);

        return {
            id: raw.id,
            objectType: 'email',
            platform: 'google',
            data: {
                subject: headers['subject'] || '',
                from: headers['from'] || '',
                to: (headers['to'] || '').split(',').map((s: string) => s.trim()),
                cc: (headers['cc'] || '').split(',').map((s: string) => s.trim()).filter(Boolean),
                body: raw.snippet,
                receivedAt: headers['date'],
                labels: raw.labelIds || [],
                threadId: raw.threadId,
                historyId: raw.historyId,
            },
            rawData: raw,
        };
    }

    // ═══ Private: Calendar ═══

    private async getCalendarChanges(session: AuthSession, request: SyncRequest): Promise<ChangeSet> {
        const calendarId = request.folderId || 'primary';
        let url: string;

        if (request.watermark) {
            url = `${CALENDAR_BASE}/calendars/${calendarId}/events?syncToken=${request.watermark}&maxResults=${request.maxItems || 50}`;
        } else {
            const timeMin = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
            url = `${CALENDAR_BASE}/calendars/${calendarId}/events?timeMin=${timeMin}&maxResults=${request.maxItems || 50}`;
        }

        const response = await fetch(url, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });

        if (!response.ok) throw new Error(`Calendar API error: ${response.status}`);
        const data = await response.json() as any;

        const changes: ChangeItem[] = (data.items || []).map((event: any) => ({
            itemId: event.id,
            changeType: event.status === 'cancelled' ? 'delete' as const : 'update' as const,
            objectType: 'event' as ObjectType,
            data: event.status !== 'cancelled' ? this.normalizeEvent(event) : undefined,
        }));

        return {
            changes,
            newWatermark: data.nextSyncToken || request.watermark || '',
            hasMore: !!data.nextPageToken,
        };
    }

    private async getEvent(session: AuthSession, userId: string, eventId: string): Promise<SyncItem> {
        const response = await fetch(`${CALENDAR_BASE}/calendars/primary/events/${eventId}`, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (!response.ok) throw new Error(`Calendar get event error: ${response.status}`);
        const raw = await response.json() as any;
        return this.normalizeEvent(raw);
    }

    private normalizeEvent(raw: any): SyncItem {
        return {
            id: raw.id,
            objectType: 'event',
            platform: 'google',
            data: {
                subject: raw.summary,
                body: raw.description,
                start: raw.start?.dateTime || raw.start?.date,
                end: raw.end?.dateTime || raw.end?.date,
                organizer: raw.organizer?.email,
                attendees: (raw.attendees || []).map((a: any) => ({
                    email: a.email,
                    name: a.displayName,
                    response: a.responseStatus,
                })),
                location: raw.location,
                status: raw.status,
                htmlLink: raw.htmlLink,
            },
            rawData: raw,
        };
    }

    // ═══ Private: Contacts (People API) ═══

    private async getContactChanges(session: AuthSession, request: SyncRequest): Promise<ChangeSet> {
        let url: string;

        if (request.watermark) {
            url = `${PEOPLE_BASE}/people/me/connections?syncToken=${request.watermark}&personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=${request.maxItems || 50}`;
        } else {
            url = `${PEOPLE_BASE}/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations&pageSize=${request.maxItems || 50}`;
        }

        const response = await fetch(url, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });

        if (!response.ok) throw new Error(`People API error: ${response.status}`);
        const data = await response.json() as any;

        const changes: ChangeItem[] = (data.connections || []).map((person: any) => ({
            itemId: person.resourceName,
            changeType: 'update' as const,
            objectType: 'contact' as ObjectType,
            data: this.normalizeContact(person),
        }));

        return {
            changes,
            newWatermark: data.nextSyncToken || request.watermark || '',
            hasMore: !!data.nextPageToken,
        };
    }

    private async getContact(session: AuthSession, resourceName: string): Promise<SyncItem> {
        const response = await fetch(`${PEOPLE_BASE}/${resourceName}?personFields=names,emailAddresses,phoneNumbers,organizations`, {
            headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (!response.ok) throw new Error(`People get contact error: ${response.status}`);
        const raw = await response.json() as any;
        return this.normalizeContact(raw);
    }

    private normalizeContact(raw: any): SyncItem {
        return {
            id: raw.resourceName || raw.etag,
            objectType: 'contact',
            platform: 'google',
            data: {
                displayName: raw.names?.[0]?.displayName || '',
                givenName: raw.names?.[0]?.givenName || '',
                surname: raw.names?.[0]?.familyName || '',
                emailAddresses: (raw.emailAddresses || []).map((e: any) => e.value),
                phoneNumbers: (raw.phoneNumbers || []).map((p: any) => p.value),
                company: raw.organizations?.[0]?.name || '',
                jobTitle: raw.organizations?.[0]?.title || '',
            },
            rawData: raw,
        };
    }

    // ═══ Private: Modify ═══

    private async modifyLabels(
        session: AuthSession,
        userId: string,
        messageId: string,
        mods: ItemModification
    ): Promise<void> {
        await fetch(`${GMAIL_BASE}/users/${userId}/messages/${messageId}/modify`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                addLabelIds: mods.addLabels || [],
                removeLabelIds: mods.removeLabels || [],
            }),
        });
    }
}
