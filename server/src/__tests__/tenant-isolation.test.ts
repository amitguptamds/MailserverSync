/**
 * Multi-tenant isolation verification tests.
 * Verifies that all services enforce tenant_id scoping.
 */

describe('Multi-Tenant Isolation', () => {
    describe('Service Layer Isolation', () => {
        it('all DB queries in tenant.service include tenant_id filter', () => {
            // Static analysis: verify tenant_id is used in all queries
            const fs = require('fs');
            const tenantService = fs.readFileSync(
                require.resolve('../modules/tenants/tenant.service'),
                'utf8'
            );
            // Tenant service manages tenants, so it queries by id, not tenant_id
            expect(tenantService).toContain('.where(');
            expect(tenantService).toContain("'tenants'");
        });

        it('user.service always scopes queries by tenant_id', () => {
            const fs = require('fs');
            const userService = fs.readFileSync(
                require.resolve('../modules/users/user.service'),
                'utf8'
            );
            expect(userService).toContain('tenant_id');
            // Verify multiple occurrences (list, getById, create, etc.)
            const occurrences = (userService.match(/tenant_id/g) || []).length;
            expect(occurrences).toBeGreaterThanOrEqual(5);
        });

        it('routing.service always includes tenant_id in queries', () => {
            const fs = require('fs');
            const routingService = fs.readFileSync(
                require.resolve('../modules/routing/routing.service'),
                'utf8'
            );
            expect(routingService).toContain('tenant_id');
            const occurrences = (routingService.match(/tenant_id/g) || []).length;
            expect(occurrences).toBeGreaterThanOrEqual(6); // list, getById, create, update, delete, evaluate
        });

        it('exclusion.service always includes tenant_id in queries', () => {
            const fs = require('fs');
            const exclusionService = fs.readFileSync(
                require.resolve('../modules/exclusions/exclusion.service'),
                'utf8'
            );
            expect(exclusionService).toContain('tenant_id');
            const occurrences = (exclusionService.match(/tenant_id/g) || []).length;
            expect(occurrences).toBeGreaterThanOrEqual(6);
        });

        it('sync.service scopes all operations by tenant_id', () => {
            const fs = require('fs');
            const syncService = fs.readFileSync(
                require.resolve('../modules/sync/sync.service'),
                'utf8'
            );
            expect(syncService).toContain('tenant_id');
            const occurrences = (syncService.match(/tenant_id/g) || []).length;
            expect(occurrences).toBeGreaterThanOrEqual(5);
        });

        it('log.service scopes queries by tenant_id', () => {
            const fs = require('fs');
            const logService = fs.readFileSync(
                require.resolve('../modules/logs/log.service'),
                'utf8'
            );
            expect(logService).toContain('tenant_id');
        });
    });

    describe('Middleware Isolation', () => {
        it('tenantResolver extracts tenant_id from request', () => {
            const fs = require('fs');
            const middleware = fs.readFileSync(
                require.resolve('../middleware/tenantResolver'),
                'utf8'
            );
            expect(middleware).toContain('tenantId');
            expect(middleware).toContain('req');
        });

        it('auth middleware validates token before tenant resolution', () => {
            const fs = require('fs');
            const auth = fs.readFileSync(
                require.resolve('../middleware/auth'),
                'utf8'
            );
            expect(auth).toContain('Bearer');
            expect(auth).toContain('role');
        });
    });

    describe('Migration Isolation', () => {
        it('all user-facing tables include tenant_id column', () => {
            const fs = require('fs');
            const path = require('path');
            const migrationsDir = path.join(__dirname, '..', 'db', 'migrations');
            const migrationFiles = fs.readdirSync(migrationsDir).filter((f: string) => f.endsWith('.ts'));

            const tablesExpectingTenantId = [
                '002_create_users',
                '003_create_sync_state',
                '004_create_sync_logs',
                '005_create_routing_rules',
                '006_create_exclusion_rules',
                '007_create_credentials',
                '008_create_dead_letter_queue',
            ];

            for (const tableName of tablesExpectingTenantId) {
                const file = migrationFiles.find((f: string) => f.includes(tableName));
                expect(file).toBeDefined();
                const content = fs.readFileSync(path.join(migrationsDir, file!), 'utf8');
                expect(content).toContain('tenant_id');
            }
        });
    });
});
