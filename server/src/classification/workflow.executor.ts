/**
 * Workflow Executor — executes classification workflows.
 * Routes each workflow type to the appropriate handler (CRM, source modify, webhook).
 */

import { IWorkflowExecutor, WorkflowResult } from '../core/interfaces/classification.interface';
import { ICrmConnector } from '../core/interfaces/crm.interface';
import { IMailProvider } from '../core/interfaces/provider.interface';
import { SyncItem, Workflow, AuthSession } from '../core/types';
import { logger } from '../utils/logger';

export class WorkflowExecutor implements IWorkflowExecutor {
    private crmConnector?: ICrmConnector;
    private providers: Map<string, IMailProvider> = new Map();
    private sessionResolver?: (tenantId: string, userId: string) => Promise<AuthSession>;

    setCrmConnector(connector: ICrmConnector): void {
        this.crmConnector = connector;
    }

    setProvider(provider: IMailProvider): void {
        this.providers.set(provider.platform, provider);
    }

    setSessionResolver(resolver: (tenantId: string, userId: string) => Promise<AuthSession>): void {
        this.sessionResolver = resolver;
    }

    async execute(
        tenantId: string,
        userId: string,
        item: SyncItem,
        workflow: Workflow
    ): Promise<WorkflowResult> {
        const startTime = Date.now();

        try {
            switch (workflow.type) {
                case 'syncToCrm':
                    return await this.executeSyncToCrm(item, workflow, startTime);

                case 'modifySource':
                    return await this.executeModifySource(tenantId, userId, item, workflow, startTime);

                case 'triggerWebhook':
                    return await this.executeTriggerWebhook(workflow, item, startTime);

                case 'addLabel':
                    return await this.executeAddLabel(tenantId, userId, item, workflow, startTime);

                case 'moveToFolder':
                    return await this.executeMoveToFolder(tenantId, userId, item, workflow, startTime);

                default:
                    return {
                        workflowType: (workflow as any).type,
                        success: false,
                        error: `Unknown workflow type: ${(workflow as any).type}`,
                        durationMs: Date.now() - startTime,
                    };
            }
        } catch (err: any) {
            logger.error(`Workflow ${workflow.type} failed: ${err.message}`);
            return {
                workflowType: workflow.type,
                success: false,
                error: err.message,
                durationMs: Date.now() - startTime,
            };
        }
    }

    private async executeSyncToCrm(
        item: SyncItem,
        workflow: Extract<Workflow, { type: 'syncToCrm' }>,
        startTime: number
    ): Promise<WorkflowResult> {
        if (!this.crmConnector) throw new Error('No CRM connector configured');

        let result;
        switch (item.objectType) {
            case 'email':
                result = await this.crmConnector.createInteraction({
                    type: 'email',
                    subject: item.data.subject,
                    body: item.data.body,
                    from: item.data.from,
                    to: item.data.to,
                    cc: item.data.cc,
                    date: item.data.receivedAt || item.data.sentAt,
                    entityType: workflow.entity,
                    metadata: workflow.mapping,
                });
                break;

            case 'contact':
                result = await this.crmConnector.createContact({
                    displayName: item.data.displayName,
                    emailAddresses: item.data.emailAddresses || [],
                    phoneNumbers: item.data.phoneNumbers || [],
                    company: item.data.company,
                    jobTitle: item.data.jobTitle,
                    metadata: workflow.mapping,
                });
                break;

            case 'event':
                result = await this.crmConnector.createInteraction({
                    type: 'meeting',
                    subject: item.data.subject,
                    body: item.data.body,
                    date: item.data.start,
                    metadata: { ...workflow.mapping, attendees: item.data.attendees },
                });
                break;
        }

        return {
            workflowType: 'syncToCrm',
            success: result?.success || false,
            result: result?.id,
            durationMs: Date.now() - startTime,
        };
    }

    private async executeModifySource(
        tenantId: string,
        userId: string,
        item: SyncItem,
        workflow: Extract<Workflow, { type: 'modifySource' }>,
        startTime: number
    ): Promise<WorkflowResult> {
        const provider = this.providers.get(item.platform);
        if (!provider) throw new Error(`No provider for ${item.platform}`);
        if (!this.sessionResolver) throw new Error('No session resolver configured');

        const session = await this.sessionResolver(tenantId, userId);
        await provider.modifyItem(session, item.id, workflow.modifications);

        return {
            workflowType: 'modifySource',
            success: true,
            durationMs: Date.now() - startTime,
        };
    }

    private async executeTriggerWebhook(
        workflow: Extract<Workflow, { type: 'triggerWebhook' }>,
        item: SyncItem,
        startTime: number
    ): Promise<WorkflowResult> {
        const response = await fetch(workflow.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...workflow.payload, item: item.data }),
        });

        return {
            workflowType: 'triggerWebhook',
            success: response.ok,
            error: response.ok ? undefined : `Webhook returned ${response.status}`,
            durationMs: Date.now() - startTime,
        };
    }

    private async executeAddLabel(
        tenantId: string,
        userId: string,
        item: SyncItem,
        workflow: Extract<Workflow, { type: 'addLabel' }>,
        startTime: number
    ): Promise<WorkflowResult> {
        const provider = this.providers.get(item.platform);
        if (!provider) throw new Error(`No provider for ${item.platform}`);
        if (!this.sessionResolver) throw new Error('No session resolver configured');

        const session = await this.sessionResolver(tenantId, userId);
        await provider.modifyItem(session, item.id, { addLabels: workflow.labels });

        return { workflowType: 'addLabel', success: true, durationMs: Date.now() - startTime };
    }

    private async executeMoveToFolder(
        tenantId: string,
        userId: string,
        item: SyncItem,
        workflow: Extract<Workflow, { type: 'moveToFolder' }>,
        startTime: number
    ): Promise<WorkflowResult> {
        const provider = this.providers.get(item.platform);
        if (!provider) throw new Error(`No provider for ${item.platform}`);
        if (!this.sessionResolver) throw new Error('No session resolver configured');

        const session = await this.sessionResolver(tenantId, userId);
        await provider.modifyItem(session, item.id, { moveToFolder: workflow.folderId });

        return { workflowType: 'moveToFolder', success: true, durationMs: Date.now() - startTime };
    }
}
