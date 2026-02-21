/**
 * Classification Pipeline — orchestrates exclusion → routing → API → workflow list.
 * Implements IClassificationPipeline.
 */

import { IClassificationPipeline, ClassificationContext, ClassificationResult, IClassificationClient, ClassificationApiRequest } from '../core/interfaces/classification.interface';
import { SyncItem, Workflow, ObjectType } from '../core/types';
import { logger } from '../utils/logger';
import { Knex } from 'knex';

interface TenantClassificationConfig {
    emailApiUrl?: string;
    emailApiAuth?: string;
    contactApiUrl?: string;
    contactApiAuth?: string;
    eventApiUrl?: string;
    eventApiAuth?: string;
}

export class ClassificationPipeline implements IClassificationPipeline {
    constructor(
        private db: Knex,
        private client: IClassificationClient
    ) { }

    async classify(
        tenantId: string,
        item: SyncItem,
        context: ClassificationContext
    ): Promise<ClassificationResult> {
        // Step 1: Check exclusion rules
        if (context.exclusionResult?.excluded) {
            return {
                action: 'skip',
                workflows: [],
                reason: `Excluded by rule: ${context.exclusionResult.ruleType} — ${context.exclusionResult.pattern}`,
            };
        }

        // Step 2: Load classification API config for this tenant + object type
        const config = await this.loadConfig(tenantId);
        const apiUrl = this.getApiUrl(config, item.objectType);
        const apiAuth = this.getApiAuth(config, item.objectType);

        if (!apiUrl) {
            // No classification API configured → process with routing only
            const workflows: Workflow[] = [];

            if (context.routingMatch) {
                workflows.push({
                    type: 'syncToCrm',
                    entity: context.routingMatch.targetEntityType,
                    mapping: { matchedBy: context.routingMatch.ruleName },
                });
            }

            return {
                action: workflows.length > 0 ? 'process' : 'skip',
                workflows,
                reason: workflows.length === 0 ? 'No classification API and no routing match' : undefined,
            };
        }

        // Step 3: Call the external classification API
        try {
            const apiRequest: ClassificationApiRequest = {
                tenantId,
                userId: context.userId,
                objectType: item.objectType,
                sourceSystem: item.platform,
                objectData: item.data,
                timestamp: new Date().toISOString(),
            };

            const apiResponse = await this.client.classify(apiUrl, apiAuth, apiRequest);

            // Step 4: Convert API response to typed workflows
            const workflows: Workflow[] = (apiResponse.workflows || []).map(w => this.parseWorkflow(w));

            return {
                action: apiResponse.action,
                workflows,
                metadata: apiResponse.metadata,
            };
        } catch (err: any) {
            logger.error(`Classification API call failed for tenant=${tenantId}: ${err.message}`);

            // Fallback: defer the item for retry
            return {
                action: 'defer',
                workflows: [],
                reason: `Classification API error: ${err.message}`,
            };
        }
    }

    private parseWorkflow(raw: any): Workflow {
        switch (raw.type) {
            case 'syncToCrm':
                return { type: 'syncToCrm', entity: raw.entity, mapping: raw.mapping || {} };
            case 'modifySource':
                return { type: 'modifySource', modifications: raw.modifications || {} };
            case 'triggerWebhook':
                return { type: 'triggerWebhook', url: raw.url, payload: raw.payload };
            case 'addLabel':
                return { type: 'addLabel', labels: raw.labels || [] };
            case 'moveToFolder':
                return { type: 'moveToFolder', folderId: raw.folderId };
            default:
                logger.warn(`Unknown workflow type: ${raw.type}`);
                return { type: 'syncToCrm', entity: 'unknown', mapping: raw };
        }
    }

    private getApiUrl(config: TenantClassificationConfig, objectType: ObjectType): string | undefined {
        switch (objectType) {
            case 'email': return config.emailApiUrl;
            case 'contact': return config.contactApiUrl;
            case 'event': return config.eventApiUrl;
        }
    }

    private getApiAuth(config: TenantClassificationConfig, objectType: ObjectType): string {
        switch (objectType) {
            case 'email': return config.emailApiAuth || '';
            case 'contact': return config.contactApiAuth || '';
            case 'event': return config.eventApiAuth || '';
        }
    }

    private async loadConfig(tenantId: string): Promise<TenantClassificationConfig> {
        const row = await this.db('tenants').where({ id: tenantId }).first();
        if (!row) return {};
        return {
            emailApiUrl: row.classification_email_url,
            emailApiAuth: row.classification_email_auth,
            contactApiUrl: row.classification_contact_url,
            contactApiAuth: row.classification_contact_auth,
            eventApiUrl: row.classification_event_url,
            eventApiAuth: row.classification_event_auth,
        };
    }
}
