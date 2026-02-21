/**
 * IClassificationPipeline — Classification Layer interface.
 *
 * Orchestrates: exclusion check → routing match → external API call → workflow list.
 */

import { SyncItem, Workflow, ObjectType } from '../types';

// ═══════════════ CLASSIFICATION PIPELINE ═══════════════

export interface IClassificationPipeline {
    /**
     * Run the full classification pipeline for a sync item.
     * Returns the action (process/skip/defer) and list of workflows to execute.
     */
    classify(
        tenantId: string,
        item: SyncItem,
        context: ClassificationContext
    ): Promise<ClassificationResult>;
}

// ═══════════════ CONTEXT & RESULT ═══════════════

export interface ClassificationContext {
    userId: string;
    syncSessionId: string;
    /** Pre-computed routing match (if any) */
    routingMatch?: RoutingMatch;
    /** Pre-computed exclusion result */
    exclusionResult?: ExclusionResult;
}

export interface ClassificationResult {
    /** Whether to process, skip, or defer this item */
    action: 'process' | 'skip' | 'defer';
    /** Ordered list of workflows to execute */
    workflows: Workflow[];
    /** Additional metadata from the classification API */
    metadata?: Record<string, any>;
    /** Reason for skip/defer (for logging) */
    reason?: string;
}

// ═══════════════ ROUTING & EXCLUSION ═══════════════

export interface RoutingMatch {
    ruleId: string;
    ruleName: string;
    ruleType: string;
    matchedPattern: string;
    targetEntityType: string;
    priority: number;
}

export interface ExclusionResult {
    excluded: boolean;
    ruleId?: string;
    ruleType?: string;
    pattern?: string;
    reason?: string;
}

// ═══════════════ WORKFLOW EXECUTOR ═══════════════

export interface IWorkflowExecutor {
    /**
     * Execute a single workflow (CRM sync, source modify, webhook, etc.)
     */
    execute(
        tenantId: string,
        userId: string,
        item: SyncItem,
        workflow: Workflow
    ): Promise<WorkflowResult>;
}

export interface WorkflowResult {
    workflowType: string;
    success: boolean;
    error?: string;
    /** Data returned from the workflow (e.g., CRM entity ID) */
    result?: any;
    durationMs: number;
}

// ═══════════════ CLASSIFICATION CLIENT ═══════════════

export interface IClassificationClient {
    /**
     * Call the external classification API for a specific object type.
     */
    classify(
        apiUrl: string,
        apiAuth: string,
        request: ClassificationApiRequest
    ): Promise<ClassificationApiResponse>;
}

export interface ClassificationApiRequest {
    tenantId: string;
    userId: string;
    objectType: ObjectType;
    sourceSystem: string;
    objectData: any;
    timestamp: string;
}

export interface ClassificationApiResponse {
    action: 'process' | 'skip' | 'defer';
    workflows?: Array<{
        type: string;
        [key: string]: any;
    }>;
    metadata?: Record<string, any>;
}
