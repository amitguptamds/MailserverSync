/**
 * ISyncEngine — Core Sync Engine interface.
 *
 * Modeled on Microsoft Sync Framework: knowledge-based synchronization
 * with change tracking, conflict resolution, and session management.
 */

import {
    ObjectType,
    SyncKnowledge,
    SyncSession,
    SyncResult,
    TenantSyncResult,
    ConflictRecord,
    ConflictPolicy,
} from '../types';

// ═══════════════ SYNC ENGINE ═══════════════

export interface ISyncEngine {
    /**
     * Run a sync session for a specific user + object type.
     * The engine handles: load knowledge → get changes → classify → execute → update knowledge.
     */
    syncUser(tenantId: string, userId: string, objectType: ObjectType): Promise<SyncResult>;

    /**
     * Run sync for all enabled users of a tenant (all object types).
     */
    syncTenant(tenantId: string): Promise<TenantSyncResult>;

    /**
     * Get current sync status for a user across all object types.
     */
    getUserSyncStatus(tenantId: string, userId: string): Promise<SyncKnowledge[]>;
}

// ═══════════════ CHANGE TRACKER ═══════════════

export interface IChangeTracker {
    /**
     * Load the current knowledge (watermark) for a sync scope.
     */
    getKnowledge(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        folderId?: string
    ): Promise<SyncKnowledge | null>;

    /**
     * Update knowledge after a successful sync batch.
     * Uses optimistic concurrency via version field.
     */
    updateKnowledge(knowledge: SyncKnowledge): Promise<void>;

    /**
     * Initialize knowledge for a new user/scope (first sync).
     */
    initializeKnowledge(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        platform: string,
        folderId?: string
    ): Promise<SyncKnowledge>;

    /**
     * Reset knowledge (force full re-sync).
     */
    resetKnowledge(tenantId: string, userId: string, objectType?: ObjectType): Promise<void>;
}

// ═══════════════ SESSION MANAGER ═══════════════

export interface ISyncSessionManager {
    /**
     * Start a new sync session.
     */
    startSession(
        tenantId: string,
        userId: string,
        objectType: ObjectType,
        platform: string,
        watermarkBefore: string
    ): Promise<SyncSession>;

    /**
     * Complete a session (success or failure).
     */
    completeSession(session: SyncSession): Promise<void>;

    /**
     * Get recent sessions for a tenant (for monitoring UI).
     */
    getRecentSessions(tenantId: string, limit?: number): Promise<SyncSession[]>;

    /**
     * Get session by ID (for detail view).
     */
    getSession(sessionId: string): Promise<SyncSession | null>;
}

// ═══════════════ CONFLICT RESOLVER ═══════════════

export interface IConflictResolver {
    /**
     * Detect if a change conflicts with existing data.
     */
    detectConflict(
        tenantId: string,
        itemId: string,
        sourceVersion: any,
        destinationVersion: any
    ): Promise<boolean>;

    /**
     * Resolve a conflict using the tenant's configured policy.
     */
    resolveConflict(conflict: ConflictRecord, policy: ConflictPolicy): Promise<ConflictRecord>;

    /**
     * Get unresolved conflicts for a tenant.
     */
    getUnresolvedConflicts(tenantId: string): Promise<ConflictRecord[]>;

    /**
     * Log a conflict for audit.
     */
    logConflict(conflict: Omit<ConflictRecord, 'id' | 'createdAt'>): Promise<ConflictRecord>;
}
