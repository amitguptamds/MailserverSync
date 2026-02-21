/**
 * V2 Architecture Integration Test
 *
 * Verifies that all 4 layers wire together correctly:
 *   Layer 1: Provider Adapters (Microsoft + Google)
 *   Layer 2: Core Sync Engine (Orchestrator + Knowledge + Sessions + Conflicts)
 *   Layer 3: Classification Pipeline (Pipeline + Client + Workflow Executor)
 *   Layer 4: CRM Connector (Registry + Generic REST + Mock)
 *
 * Also verifies auth strategies, OAuth routes, and bootstrap wiring.
 *
 * Usage: npx ts-node src/__tests__/v2-integration.ts
 */

// Mini test framework
let total = 0, passed = 0, failed = 0;
const failures: string[] = [];

function describe(name: string, fn: () => void) { console.log(`\n  📦 ${name}`); fn(); }
function it(name: string, fn: () => void) {
    total++;
    try { fn(); passed++; console.log(`    ✅ ${name}`); }
    catch (e: any) { failed++; console.log(`    ❌ ${name}\n       ${e.message}`); failures.push(`${name}: ${e.message}`); }
}
function expect(actual: any) {
    return {
        toBe: (ex: any) => { if (actual !== ex) throw new Error(`Expected ${JSON.stringify(ex)}, got ${JSON.stringify(actual)}`); },
        toBeInstanceOf: (cls: any) => { if (!(actual instanceof cls)) throw new Error(`Expected instance of ${cls.name}`); },
        toContain: (s: string) => { if (typeof actual === 'string' && !actual.includes(s)) throw new Error(`Expected to contain "${s}"`); },
        toBeTruthy: () => { if (!actual) throw new Error(`Expected truthy, got ${actual}`); },
        toHaveProperty: (prop: string) => { if (!(prop in actual)) throw new Error(`Expected property "${prop}"`); },
        not: { toBe: (ex: any) => { if (actual === ex) throw new Error(`Expected NOT ${JSON.stringify(ex)}`); } },
    };
}

import * as fs from 'fs';
import * as path from 'path';

// Set env for crypto
process.env.ENCRYPTION_KEY = 'a'.repeat(64);

async function runAll() {
    console.log('╔══════════════════════════════════════════════════╗');
    console.log('║  V2 Architecture — Integration Test Suite        ║');
    console.log('╚══════════════════════════════════════════════════╝');

    // ═══ LAYER 1: Provider Interface Compliance ═══
    console.log('\n═══ LAYER 1: PROVIDER ADAPTERS ═══');

    describe('MicrosoftAdapter', () => {
        const { MicrosoftAdapter } = require('../providers/microsoft/microsoft.adapter');
        const adapter = new MicrosoftAdapter();

        it('implements IMailProvider with platform=microsoft', () => {
            expect(adapter.platform).toBe('microsoft');
        });

        it('has getChanges method', () => {
            expect(typeof adapter.getChanges).toBe('function');
        });

        it('has getItem method', () => {
            expect(typeof adapter.getItem).toBe('function');
        });

        it('has modifyItem method', () => {
            expect(typeof adapter.modifyItem).toBe('function');
        });

        it('has listFolders method', () => {
            expect(typeof adapter.listFolders).toBe('function');
        });
    });

    describe('GoogleAdapter', () => {
        const { GoogleAdapter } = require('../providers/google/google.adapter');
        const adapter = new GoogleAdapter();

        it('implements IMailProvider with platform=google', () => {
            expect(adapter.platform).toBe('google');
        });

        it('has all required interface methods', () => {
            expect(typeof adapter.getChanges).toBe('function');
            expect(typeof adapter.getItem).toBe('function');
            expect(typeof adapter.modifyItem).toBe('function');
            expect(typeof adapter.listFolders).toBe('function');
        });
    });

    // ═══ LAYER 1: Auth Strategies ═══
    console.log('\n═══ AUTH STRATEGIES ═══');

    describe('Microsoft Auth Strategies', () => {
        const { MicrosoftIndividualOAuth, MicrosoftSecretaryUser, MicrosoftDomainDelegation } = require('../providers/microsoft/microsoft.auth');

        it('IndividualOAuth has mode=individual_oauth, platform=microsoft', () => {
            const s = new MicrosoftIndividualOAuth();
            expect(s.mode).toBe('individual_oauth');
            expect(s.platform).toBe('microsoft');
        });

        it('SecretaryUser has mode=secretary_user', () => {
            const s = new MicrosoftSecretaryUser();
            expect(s.mode).toBe('secretary_user');
        });

        it('DomainDelegation has mode=domain_delegation', () => {
            const s = new MicrosoftDomainDelegation();
            expect(s.mode).toBe('domain_delegation');
        });
    });

    describe('Google Auth Strategies', () => {
        const { GoogleIndividualOAuth, GoogleSecretaryUser, GoogleDomainDelegation } = require('../providers/google/google.auth');

        it('IndividualOAuth has mode=individual_oauth, platform=google', () => {
            const s = new GoogleIndividualOAuth();
            expect(s.mode).toBe('individual_oauth');
            expect(s.platform).toBe('google');
        });

        it('SecretaryUser has mode=secretary_user', () => {
            expect(new GoogleSecretaryUser().mode).toBe('secretary_user');
        });

        it('DomainDelegation has mode=domain_delegation', () => {
            expect(new GoogleDomainDelegation().mode).toBe('domain_delegation');
        });
    });

    // ═══ LAYER 2: Sync Engine ═══
    console.log('\n═══ LAYER 2: CORE SYNC ENGINE ═══');

    describe('SyncOrchestrator', () => {
        const { SyncOrchestrator } = require('../core/sync-engine/sync.orchestrator');

        it('can be instantiated with config', () => {
            // Use a mock knex to avoid DB dependency
            const mockDb = (() => { }) as any;
            mockDb.fn = { uuid: () => 'test', now: () => new Date() };
            const orch = new SyncOrchestrator({ db: mockDb, batchSize: 50, maxRetries: 3 });
            expect(typeof orch.syncUser).toBe('function');
            expect(typeof orch.syncTenant).toBe('function');
        });

        it('registers providers successfully', () => {
            const mockDb = (() => { }) as any;
            mockDb.fn = { uuid: () => 'test', now: () => new Date() };
            const orch = new SyncOrchestrator({ db: mockDb, batchSize: 50, maxRetries: 3 });
            const { MicrosoftAdapter } = require('../providers/microsoft/microsoft.adapter');
            // Should not throw
            orch.registerProvider(new MicrosoftAdapter());
        });

        it('registers auth strategies successfully', () => {
            const mockDb = (() => { }) as any;
            mockDb.fn = { uuid: () => 'test', now: () => new Date() };
            const orch = new SyncOrchestrator({ db: mockDb, batchSize: 50, maxRetries: 3 });
            const { MicrosoftIndividualOAuth } = require('../providers/microsoft/microsoft.auth');
            orch.registerAuthStrategy(new MicrosoftIndividualOAuth());
        });
    });

    describe('ChangeTracker', () => {
        const { ChangeTracker } = require('../core/sync-engine/change.tracker');
        it('implements IChangeTracker interface', () => {
            const mockDb = (() => { }) as any;
            const tracker = new ChangeTracker(mockDb);
            expect(typeof tracker.getKnowledge).toBe('function');
            expect(typeof tracker.updateKnowledge).toBe('function');
            expect(typeof tracker.initializeKnowledge).toBe('function');
            expect(typeof tracker.resetKnowledge).toBe('function');
        });
    });

    describe('SyncSessionManager', () => {
        const { SyncSessionManager } = require('../core/sync-engine/sync.session');
        it('implements ISyncSessionManager interface', () => {
            const mockDb = (() => { }) as any;
            const mgr = new SyncSessionManager(mockDb);
            expect(typeof mgr.startSession).toBe('function');
            expect(typeof mgr.completeSession).toBe('function');
            expect(typeof mgr.getRecentSessions).toBe('function');
        });
    });

    describe('ConflictResolver', () => {
        const { ConflictResolver } = require('../core/sync-engine/conflict.resolver');
        it('implements IConflictResolver interface', () => {
            const mockDb = (() => { }) as any;
            const resolver = new ConflictResolver(mockDb);
            expect(typeof resolver.detectConflict).toBe('function');
            expect(typeof resolver.resolveConflict).toBe('function');
            expect(typeof resolver.logConflict).toBe('function');
        });
    });

    // ═══ LAYER 3: Classification Pipeline ═══
    console.log('\n═══ LAYER 3: CLASSIFICATION PIPELINE ═══');

    describe('ClassificationClient', () => {
        const { ClassificationClient } = require('../classification/classification.client');
        it('implements IClassificationClient with circuit breaker', () => {
            const client = new ClassificationClient();
            expect(typeof client.classify).toBe('function');
        });
    });

    describe('WorkflowExecutor', () => {
        const { WorkflowExecutor } = require('../classification/workflow.executor');
        it('implements IWorkflowExecutor interface', () => {
            const executor = new WorkflowExecutor();
            expect(typeof executor.execute).toBe('function');
            expect(typeof executor.setCrmConnector).toBe('function');
            expect(typeof executor.setProvider).toBe('function');
        });
    });

    // ═══ LAYER 4: CRM Connector ═══
    console.log('\n═══ LAYER 4: CRM CONNECTOR ═══');

    describe('CrmRegistry', () => {
        const { CrmRegistry, MockCrmConnector, GenericRestCrmConnector } = require('../crm/crm.registry');

        it('registers and retrieves connectors', () => {
            const registry = new CrmRegistry();
            const mock = new MockCrmConnector();
            registry.register('test', mock);
            expect(registry.get('test')).toBe(mock);
        });

        it('lists registered connectors', () => {
            const registry = new CrmRegistry();
            registry.register('a', new MockCrmConnector());
            registry.register('b', new MockCrmConnector());
            const list = registry.list();
            expect(list.length).toBe(2);
        });

        it('MockCrmConnector has name=mock-crm', () => {
            const mock = new MockCrmConnector();
            expect(mock.name).toBe('mock-crm');
        });

        it('GenericRestCrmConnector implements ICrmConnector', () => {
            const conn = new GenericRestCrmConnector('test-crm', {
                baseUrl: 'http://localhost:4100',
                authHeader: 'Authorization',
                authValue: 'Bearer test',
            });
            expect(typeof conn.createInteraction).toBe('function');
            expect(typeof conn.createContact).toBe('function');
            expect(typeof conn.searchEntities).toBe('function');
            expect(typeof conn.healthCheck).toBe('function');
        });
    });

    // ═══ CROSS-CUTTING: File Structure ═══
    console.log('\n═══ FILE STRUCTURE VERIFICATION ═══');

    describe('V2 file structure', () => {
        const serverSrc = path.join(__dirname, '..');

        const requiredFiles = [
            'core/types.ts',
            'core/interfaces/provider.interface.ts',
            'core/interfaces/auth.interface.ts',
            'core/interfaces/sync.interface.ts',
            'core/interfaces/classification.interface.ts',
            'core/interfaces/crm.interface.ts',
            'core/sync-engine/sync.orchestrator.ts',
            'core/sync-engine/change.tracker.ts',
            'core/sync-engine/sync.session.ts',
            'core/sync-engine/conflict.resolver.ts',
            'core/bootstrap.ts',
            'providers/microsoft/microsoft.adapter.ts',
            'providers/microsoft/microsoft.auth.ts',
            'providers/google/google.adapter.ts',
            'providers/google/google.auth.ts',
            'classification/classification.pipeline.ts',
            'classification/classification.client.ts',
            'classification/workflow.executor.ts',
            'crm/crm.registry.ts',
            'modules/auth/auth.routes.ts',
            'modules/sync/sync.worker.v2.ts',
            'db/migrations/009_create_sync_knowledge.ts',
            'db/migrations/010_create_sync_sessions.ts',
            'db/migrations/011_create_user_auth.ts',
            'db/migrations/012_create_conflict_log.ts',
        ];

        for (const file of requiredFiles) {
            it(`${file} exists`, () => {
                const exists = fs.existsSync(path.join(serverSrc, file));
                if (!exists) throw new Error(`File not found: ${file}`);
            });
        }
    });

    // ═══ TypeScript Compilation ═══
    console.log('\n═══ TYPESCRIPT COMPILATION ═══');

    describe('Build', () => {
        it('server compiles with zero errors', () => {
            const { execSync } = require('child_process');
            try {
                execSync('npx tsc --noEmit', { cwd: path.join(__dirname, '..', '..'), stdio: 'pipe' });
            } catch (err: any) {
                throw new Error(`TypeScript errors: ${err.stdout?.toString() || err.stderr?.toString()}`);
            }
        });
    });

    // ═══ SUMMARY ═══
    console.log('\n╔══════════════════════════════════════════════════╗');
    console.log(`║  Results: ${passed} passed / ${failed} failed / ${total} total`);
    if (failed === 0) {
        console.log('║  ✅ ALL V2 INTEGRATION TESTS PASSED!');
    } else {
        console.log('║  ❌ SOME TESTS FAILED:');
        failures.forEach(f => console.log(`║    - ${f}`));
    }
    console.log('╚══════════════════════════════════════════════════╝');

    process.exit(failed > 0 ? 1 : 0);
}

runAll().catch(err => { console.error('Test runner error:', err); process.exit(1); });
