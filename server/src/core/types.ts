/**
 * Core shared types used across all layers of the sync platform.
 */

// ═══════════════ OBJECT TYPES ═══════════════

export type ObjectType = 'email' | 'contact' | 'event';
export type Platform = 'microsoft' | 'google';
export type AuthMode = 'individual_oauth' | 'secretary_user' | 'domain_delegation';

// ═══════════════ SYNC ITEM ═══════════════

/** Normalized representation of any synced object (email, contact, event). */
export interface SyncItem {
    id: string;
    objectType: ObjectType;
    platform: Platform;
    /** Normalized key-value data (sender, subject, body, etc.) */
    data: Record<string, any>;
    /** Original platform-specific payload (EWS XML, Google JSON) */
    rawData?: any;
    /** ISO timestamp of the item */
    timestamp?: string;
}

// ═══════════════ CHANGE TRACKING ═══════════════

export interface SyncRequest {
    userId: string;
    objectType: ObjectType;
    /** Optional folder/label scope */
    folderId?: string;
    /** Knowledge token — syncToken, historyId, EWS SyncState */
    watermark?: string;
    /** Max items per batch */
    maxItems?: number;
}

export interface ChangeSet {
    changes: ChangeItem[];
    /** Updated knowledge token after this batch */
    newWatermark: string;
    /** Whether there are more changes to fetch */
    hasMore: boolean;
}

export interface ChangeItem {
    itemId: string;
    changeType: 'create' | 'update' | 'delete';
    objectType: ObjectType;
    /** Full item data — null for deletes */
    data?: SyncItem;
}

// ═══════════════ ITEM MODIFICATION ═══════════════

/** Write-back modifications applied to the source item after classification. */
export interface ItemModification {
    addCategories?: string[];
    removeCategories?: string[];
    addLabels?: string[];
    removeLabels?: string[];
    updateFields?: Record<string, any>;
    addHeaders?: Record<string, string>;
    moveToFolder?: string;
    setFlag?: boolean;
}

// ═══════════════ SYNC KNOWLEDGE ═══════════════

/** Persisted knowledge per (tenant, user, objectType, folder). */
export interface SyncKnowledge {
    id: string;
    tenantId: string;
    userId: string;
    objectType: ObjectType;
    platform: Platform;
    folderId: string;
    /** Current watermark (historyId, syncToken, EWS SyncState) */
    watermark: string;
    lastSyncedAt: Date;
    itemsSynced: number;
    /** Optimistic concurrency version */
    version: number;
}

// ═══════════════ SYNC SESSION ═══════════════

export type SyncSessionStatus = 'running' | 'completed' | 'failed' | 'partial';

export interface SyncSession {
    id: string;
    tenantId: string;
    userId: string;
    objectType: ObjectType;
    platform: Platform;
    startedAt: Date;
    completedAt?: Date;
    status: SyncSessionStatus;

    /** Knowledge snapshots */
    watermarkBefore: string;
    watermarkAfter?: string;

    /** Metrics */
    itemsProcessed: number;
    itemsSynced: number;
    itemsSkipped: number;
    itemsFailed: number;
    errors: SyncError[];
}

export interface SyncError {
    itemId: string;
    error: string;
    stack?: string;
    timestamp: Date;
    retryable: boolean;
}

// ═══════════════ SYNC RESULTS ═══════════════

export interface SyncResult {
    sessionId: string;
    status: SyncSessionStatus;
    itemsProcessed: number;
    itemsSynced: number;
    itemsSkipped: number;
    itemsFailed: number;
    durationMs: number;
}

export interface TenantSyncResult {
    tenantId: string;
    userResults: SyncResult[];
    totalDurationMs: number;
}

// ═══════════════ CONFLICT ═══════════════

export type ConflictPolicy = 'source_wins' | 'destination_wins' | 'latest_wins' | 'manual';

export interface ConflictRecord {
    id: string;
    sessionId: string;
    tenantId: string;
    userId: string;
    itemId: string;
    objectType: ObjectType;
    sourceVersion: any;
    destinationVersion: any;
    policy: ConflictPolicy;
    resolution?: 'applied' | 'skipped' | 'manual_pending';
    resolvedAt?: Date;
    createdAt: Date;
}

// ═══════════════ WORKFLOW TYPES ═══════════════

export type Workflow =
    | SyncToCrmWorkflow
    | ModifySourceWorkflow
    | TriggerWebhookWorkflow
    | AddLabelWorkflow
    | MoveToFolderWorkflow;

export interface SyncToCrmWorkflow {
    type: 'syncToCrm';
    entity: string;
    mapping: Record<string, any>;
}

export interface ModifySourceWorkflow {
    type: 'modifySource';
    modifications: ItemModification;
}

export interface TriggerWebhookWorkflow {
    type: 'triggerWebhook';
    url: string;
    payload: any;
}

export interface AddLabelWorkflow {
    type: 'addLabel';
    labels: string[];
}

export interface MoveToFolderWorkflow {
    type: 'moveToFolder';
    folderId: string;
}

// ═══════════════ AUTH TYPES ═══════════════

export interface AuthSession {
    accessToken: string;
    refreshToken?: string;
    expiresAt: Date;
    platform: Platform;
    userId: string;
    impersonatedUserId?: string;
    scopes?: string[];
}

export interface AuthCredential {
    mode: AuthMode;
    platform: Platform;
    tenantId: string;

    // Mode (a): Individual OAuth
    accessToken?: string;
    refreshToken?: string;
    oauthClientId?: string;
    oauthClientSecret?: string;
    oauthRedirectUri?: string;

    // Mode (b): Secretary User
    secretaryEmail?: string;
    secretaryPassword?: string;
    impersonateEmail?: string;

    // Mode (c): Domain-wide delegation
    serviceAccountKey?: string;      // Google JSON key (encrypted)
    azureClientId?: string;          // Microsoft app registration
    azureClientSecret?: string;
    azureTenantId?: string;          // Azure AD tenant
    tenantDomain?: string;
    adminConsentGranted?: boolean;
}
