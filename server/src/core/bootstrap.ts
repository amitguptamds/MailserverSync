/**
 * Orchestrator Bootstrap — wires all V2 layers together.
 * Creates and configures the SyncOrchestrator with providers, auth strategies,
 * classification pipeline, and CRM connector.
 */

import { db } from '../config/database';
import { SyncOrchestrator } from './sync-engine/sync.orchestrator';
import { MicrosoftAdapter } from '../providers/microsoft/microsoft.adapter';
import { GoogleAdapter } from '../providers/google/google.adapter';
import {
    MicrosoftIndividualOAuth,
    MicrosoftSecretaryUser,
    MicrosoftDomainDelegation,
} from '../providers/microsoft/microsoft.auth';
import {
    GoogleIndividualOAuth,
    GoogleSecretaryUser,
    GoogleDomainDelegation,
} from '../providers/google/google.auth';
import { ClassificationPipeline } from '../classification/classification.pipeline';
import { ClassificationClient } from '../classification/classification.client';
import { WorkflowExecutor } from '../classification/workflow.executor';
import { CrmRegistry, MockCrmConnector, GenericRestCrmConnector } from '../crm/crm.registry';
import { logger } from '../utils/logger';

let orchestrator: SyncOrchestrator | null = null;
let crmRegistry: CrmRegistry | null = null;

/**
 * Initialize and return the global SyncOrchestrator.
 */
export function getOrchestrator(): SyncOrchestrator {
    if (orchestrator) return orchestrator;

    logger.info('Bootstrapping V2 SyncOrchestrator...');

    // 1. Create the orchestrator
    orchestrator = new SyncOrchestrator({
        db,
        batchSize: 50,
        maxRetries: 3,
    });

    // 2. Register providers
    const microsoftAdapter = new MicrosoftAdapter();
    const googleAdapter = new GoogleAdapter();
    orchestrator.registerProvider(microsoftAdapter);
    orchestrator.registerProvider(googleAdapter);

    // 3. Register auth strategies (3 per platform = 6 total)
    orchestrator.registerAuthStrategy(new MicrosoftIndividualOAuth());
    orchestrator.registerAuthStrategy(new MicrosoftSecretaryUser());
    orchestrator.registerAuthStrategy(new MicrosoftDomainDelegation());
    orchestrator.registerAuthStrategy(new GoogleIndividualOAuth());
    orchestrator.registerAuthStrategy(new GoogleSecretaryUser());
    orchestrator.registerAuthStrategy(new GoogleDomainDelegation());

    // 4. Register classification pipeline
    const classificationClient = new ClassificationClient();
    const pipeline = new ClassificationPipeline(db, classificationClient);
    orchestrator.registerClassificationPipeline(pipeline);

    // 5. Register workflow executor with CRM
    const workflowExecutor = new WorkflowExecutor();
    crmRegistry = new CrmRegistry();

    // Default: mock CRM connector
    const mockCrm = new MockCrmConnector(process.env.MOCK_CRM_URL || 'http://localhost:4100');
    crmRegistry.register('mock-crm', mockCrm);
    workflowExecutor.setCrmConnector(mockCrm);

    // Register providers in workflow executor (for source modifications)
    workflowExecutor.setProvider(microsoftAdapter);
    workflowExecutor.setProvider(googleAdapter);

    orchestrator.registerWorkflowExecutor(workflowExecutor);

    logger.info('V2 SyncOrchestrator bootstrapped successfully', {
        providers: ['microsoft', 'google'],
        authStrategies: 6,
        crmConnectors: crmRegistry.list(),
    });

    return orchestrator;
}

/**
 * Get the CRM registry (for dynamic connector registration).
 */
export function getCrmRegistry(): CrmRegistry {
    if (!crmRegistry) getOrchestrator(); // Bootstrap if needed
    return crmRegistry!;
}

/**
 * Register a custom CRM connector at runtime.
 */
export function registerCrmConnector(
    name: string,
    baseUrl: string,
    authHeader: string,
    authValue: string
): void {
    const registry = getCrmRegistry();
    registry.register(name, new GenericRestCrmConnector(name, {
        baseUrl,
        authHeader,
        authValue,
    }));
    logger.info(`Custom CRM connector registered: ${name} → ${baseUrl}`);
}
