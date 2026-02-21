/**
 * IMailProvider — Provider Layer interface.
 *
 * Each mail platform (Microsoft, Google) implements this interface.
 * The Core Sync Engine calls these methods without knowing which platform it's using.
 */

import {
    Platform,
    ObjectType,
    AuthSession,
    AuthCredential,
    SyncRequest,
    ChangeSet,
    SyncItem,
    ItemModification,
} from '../types';

export interface IMailProvider {
    readonly platform: Platform;

    /**
     * Authenticate using the given credential (supports all 3 auth modes).
     * Returns a session that can be reused for subsequent calls.
     */
    authenticate(credential: AuthCredential): Promise<AuthSession>;

    /**
     * Refresh an expired session.
     */
    refreshSession(session: AuthSession): Promise<AuthSession>;

    /**
     * Get incremental changes since the last known watermark.
     * If no watermark → initial sync (full scan).
     */
    getChanges(session: AuthSession, request: SyncRequest): Promise<ChangeSet>;

    /**
     * Fetch a single item by ID.
     */
    getItem(session: AuthSession, itemId: string, objectType: ObjectType): Promise<SyncItem>;

    /**
     * Write-back modifications to the source item (categories, labels, move, etc.)
     * Called after classification workflows determine source modifications.
     */
    modifyItem(session: AuthSession, itemId: string, modifications: ItemModification): Promise<void>;

    /**
     * List available folders/labels for a user (used in admin UI for config).
     */
    listFolders(session: AuthSession, objectType: ObjectType): Promise<FolderInfo[]>;
}

export interface FolderInfo {
    id: string;
    name: string;
    parentId?: string;
    itemCount?: number;
}
