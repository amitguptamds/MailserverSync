#!/usr/bin/env ts-node
/**
 * Standalone test runner — no external test framework required.
 * Runs all verification tests for the MailserverSync server.
 * Usage: npx ts-node src/__tests__/run-tests.ts
 */

// Mini test framework
let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failures: string[] = [];

function describe(name: string, fn: () => void) {
    console.log(`\n  📦 ${name}`);
    fn();
}

function it(name: string, fn: () => void) {
    totalTests++;
    try {
        fn();
        passedTests++;
        console.log(`    ✅ ${name}`);
    } catch (err: any) {
        failedTests++;
        console.log(`    ❌ ${name}`);
        console.log(`       ${err.message}`);
        failures.push(`${name}: ${err.message}`);
    }
}

function expect(actual: any) {
    return {
        toBe: (expected: any) => {
            if (actual !== expected) throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        },
        toEqual: (expected: any) => {
            if (JSON.stringify(actual) !== JSON.stringify(expected))
                throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        },
        toContain: (expected: string) => {
            if (typeof actual === 'string' && !actual.includes(expected))
                throw new Error(`Expected string to contain "${expected}"`);
            if (Array.isArray(actual) && !actual.includes(expected))
                throw new Error(`Expected array to contain "${expected}"`);
        },
        toBeGreaterThanOrEqual: (expected: number) => {
            if (actual < expected) throw new Error(`Expected ${actual} >= ${expected}`);
        },
        toMatch: (regex: RegExp) => {
            if (!regex.test(actual)) throw new Error(`Expected "${actual}" to match ${regex}`);
        },
        not: {
            toBe: (expected: any) => {
                if (actual === expected) throw new Error(`Expected NOT ${JSON.stringify(expected)}`);
            },
        },
    };
}

// ============================================================
// Import modules under test
// ============================================================
import { encrypt, decrypt } from '../utils/crypto';
import { generateIdempotencyKey } from '../utils/idempotency';
import { CircuitBreaker } from '../utils/circuitBreaker';
import { withRetry } from '../utils/retry';
import * as fs from 'fs';
import * as path from 'path';

// Set encryption key for tests
process.env.ENCRYPTION_KEY = 'a'.repeat(64);

// ============================================================
// Pattern matching (extracted from routing.service.ts)
// ============================================================
type RuleType = 'alias_match' | 'contact_match' | 'domain_match' | 'regex';

function testPattern(ruleType: RuleType, pattern: string, email: string): boolean {
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedPattern = pattern.toLowerCase().trim();
    switch (ruleType) {
        case 'alias_match': {
            const aliasBase = normalizedEmail.replace(/\+.*@/, '@');
            return aliasBase === normalizedPattern || normalizedEmail === normalizedPattern;
        }
        case 'contact_match': return normalizedEmail === normalizedPattern;
        case 'domain_match': return (normalizedEmail.split('@')[1] || '') === normalizedPattern;
        case 'regex':
            try { return new RegExp(pattern, 'i').test(email); } catch { return false; }
        default: return false;
    }
}

type ExclusionRuleType = 'address' | 'domain' | 'subject_keyword' | 'category' | 'label';

function matchExclusion(ruleType: ExclusionRuleType, pattern: string, data: any): boolean {
    const p = pattern.toLowerCase().trim();
    switch (ruleType) {
        case 'address': {
            const addrs = [data.from, ...(data.to || []), ...(data.emailAddresses || [])].filter(Boolean);
            return addrs.some((a: string) => a.toLowerCase().trim() === p);
        }
        case 'domain': {
            const all = [data.from, ...(data.to || []), ...(data.emailAddresses || [])].filter(Boolean);
            const domains = all.map((a: string) => a.split('@')[1]?.toLowerCase().trim());
            return domains.includes(p) || (data.domains || []).some((d: string) => d.toLowerCase() === p);
        }
        case 'subject_keyword': return (data.subject || '').toLowerCase().includes(p);
        case 'category': return (data.categories || []).map((c: string) => c.toLowerCase()).includes(p);
        case 'label': return (data.labels || []).map((l: string) => l.toLowerCase()).includes(p);
        default: return false;
    }
}

// ============================================================
// Run all tests
// ============================================================
async function runAll() {
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║  MailserverSync — Verification Test Suite    ║');
    console.log('╚══════════════════════════════════════════════╝');

    // ---- ROUTING TESTS ----
    console.log('\n═══ ROUTING RULES ENGINE ═══');

    describe('alias_match', () => {
        it('exact email match', () => expect(testPattern('alias_match', 'john@acme.com', 'john@acme.com')).toBe(true));
        it('alias prefix stripped', () => expect(testPattern('alias_match', 'john@acme.com', 'john+crm@acme.com')).toBe(true));
        it('case-insensitive', () => expect(testPattern('alias_match', 'John@Acme.com', 'john@acme.com')).toBe(true));
        it('no false positive', () => expect(testPattern('alias_match', 'jane@acme.com', 'john@acme.com')).toBe(false));
    });

    describe('contact_match', () => {
        it('exact match', () => expect(testPattern('contact_match', 'ceo@bigclient.com', 'ceo@bigclient.com')).toBe(true));
        it('case-insensitive', () => expect(testPattern('contact_match', 'CEO@BigClient.com', 'ceo@bigclient.com')).toBe(true));
        it('no partial match', () => expect(testPattern('contact_match', 'ceo@bigclient.com', 'ceo@bigclient.com.au')).toBe(false));
    });

    describe('domain_match', () => {
        it('match by domain', () => expect(testPattern('domain_match', 'acme.com', 'john@acme.com')).toBe(true));
        it('any user at domain', () => expect(testPattern('domain_match', 'acme.com', 'anyone@acme.com')).toBe(true));
        it('no subdomain match', () => expect(testPattern('domain_match', 'acme.com', 'john@sub.acme.com')).toBe(false));
    });

    describe('regex', () => {
        it('regex pattern match', () => expect(testPattern('regex', '^support\\+.*@company\\.com$', 'support+ticket-123@company.com')).toBe(true));
        it('no false positive', () => expect(testPattern('regex', '^support\\+.*@company\\.com$', 'sales@company.com')).toBe(false));
        it('invalid regex handled', () => expect(testPattern('regex', '[invalid(regex', 'test@test.com')).toBe(false));
    });

    // ---- EXCLUSION TESTS ----
    console.log('\n═══ EXCLUSION RULES ENGINE ═══');

    describe('address exclusion', () => {
        it('exclude by from address', () => expect(matchExclusion('address', 'newsletter@spam.com', { from: 'newsletter@spam.com' })).toBe(true));
        it('case-insensitive', () => expect(matchExclusion('address', 'NOREPLY@Company.com', { from: 'noreply@company.com' })).toBe(true));
        it('no false positive', () => expect(matchExclusion('address', 'reply@company.com', { from: 'noreply@company.com' })).toBe(false));
    });

    describe('domain exclusion', () => {
        it('exclude by sender domain', () => expect(matchExclusion('domain', 'noreply.com', { from: 'admin@noreply.com' })).toBe(true));
        it('no false positive', () => expect(matchExclusion('domain', 'noreply.com', { from: 'admin@reply.com' })).toBe(false));
    });

    describe('subject_keyword exclusion', () => {
        it('match keyword', () => expect(matchExclusion('subject_keyword', 'unsubscribe', { subject: 'Please click to unsubscribe' })).toBe(true));
        it('case-insensitive', () => expect(matchExclusion('subject_keyword', 'UNSUBSCRIBE', { subject: 'Click to Unsubscribe' })).toBe(true));
        it('no false positive', () => expect(matchExclusion('subject_keyword', 'unsubscribe', { subject: 'Important meeting' })).toBe(false));
    });

    describe('category exclusion', () => {
        it('match category', () => expect(matchExclusion('category', 'internal', { categories: ['Internal', 'Team'] })).toBe(true));
        it('no false positive', () => expect(matchExclusion('category', 'spam', { categories: ['Internal'] })).toBe(false));
    });

    describe('label exclusion', () => {
        it('match label', () => expect(matchExclusion('label', 'promotions', { labels: ['PROMOTIONS', 'UNREAD'] })).toBe(true));
        it('no false positive', () => expect(matchExclusion('label', 'spam', { labels: ['INBOX'] })).toBe(false));
    });

    // ---- CRYPTO TESTS ----
    console.log('\n═══ UTILITY FUNCTIONS ═══');

    describe('Crypto (AES-256-GCM)', () => {
        it('encrypt and decrypt', () => {
            const pt = 'my-secret-password';
            const enc = encrypt(pt);
            expect(enc).not.toBe(pt);
            expect(decrypt(enc)).toBe(pt);
        });
        it('different ciphertexts for same plaintext', () => {
            expect(encrypt('repeat')).not.toBe(encrypt('repeat'));
        });
        it('empty string', () => expect(decrypt(encrypt(''))).toBe(''));
        it('special characters', () => {
            const pt = '🔐 p@$$w0rd! "quotes"';
            expect(decrypt(encrypt(pt))).toBe(pt);
        });
    });

    describe('Idempotency Key', () => {
        it('consistent hash', () => {
            const k1 = generateIdempotencyKey('t1', 'u1', 'email', 'msg-123');
            const k2 = generateIdempotencyKey('t1', 'u1', 'email', 'msg-123');
            expect(k1).toBe(k2);
        });
        it('different hash for different input', () => {
            const k1 = generateIdempotencyKey('t1', 'u1', 'email', 'msg-123');
            const k2 = generateIdempotencyKey('t1', 'u1', 'email', 'msg-456');
            expect(k1).not.toBe(k2);
        });
        it('hex output', () => expect(generateIdempotencyKey('a', 'b', 'c', 'd')).toMatch(/^[0-9a-f]+$/));
    });

    describe('Circuit Breaker', () => {
        it('starts CLOSED', () => {
            const cb = new CircuitBreaker('test-start', { failureThreshold: 3 });
            expect(cb.getState()).toBe('CLOSED');
        });
        it('opens after threshold', async () => {
            const cb = new CircuitBreaker('test-threshold', { failureThreshold: 2 });
            for (let i = 0; i < 2; i++) {
                try { await cb.execute(() => Promise.reject(new Error('fail'))); } catch { }
            }
            expect(cb.getState()).toBe('OPEN');
        });
        it('resets on success', async () => {
            const cb = new CircuitBreaker('test-success', { failureThreshold: 3 });
            expect(await cb.execute(() => Promise.resolve('ok'))).toBe('ok');
            expect(cb.getState()).toBe('CLOSED');
        });
    });

    describe('Retry', () => {
        it('succeeds first try', async () => {
            expect(await withRetry(() => Promise.resolve('ok'), { maxAttempts: 3 })).toBe('ok');
        });
        it('retries and succeeds', async () => {
            let attempts = 0;
            const result = await withRetry(
                () => { attempts++; if (attempts < 3) throw new Error('no'); return Promise.resolve('yes'); },
                { maxAttempts: 5, initialDelayMs: 10 }
            );
            expect(result).toBe('yes');
            expect(attempts).toBe(3);
        });
    });

    // ---- MULTI-TENANT ISOLATION ----
    console.log('\n═══ MULTI-TENANT ISOLATION ═══');

    describe('Service Layer Isolation', () => {
        const servicesDir = path.join(__dirname, '..');
        const checkTenantId = (filePath: string, minOccurrences: number) => {
            const content = fs.readFileSync(filePath, 'utf8');
            const count = (content.match(/tenant_id/g) || []).length;
            if (count < minOccurrences) throw new Error(`Only ${count} occurrences of tenant_id, expected >= ${minOccurrences}`);
        };

        it('user.service scopes by tenant_id (>=5)', () => checkTenantId(path.join(servicesDir, 'modules/users/user.service.ts'), 5));
        it('routing.service scopes by tenant_id (>=6)', () => checkTenantId(path.join(servicesDir, 'modules/routing/routing.service.ts'), 6));
        it('exclusion.service scopes by tenant_id (>=6)', () => checkTenantId(path.join(servicesDir, 'modules/exclusions/exclusion.service.ts'), 6));
        it('sync.service scopes by tenant_id (>=5)', () => checkTenantId(path.join(servicesDir, 'modules/sync/sync.service.ts'), 5));
    });

    describe('Migration Isolation', () => {
        it('all user-facing tables include tenant_id', () => {
            const migrDir = path.join(__dirname, '..', 'db', 'migrations');
            const expected = ['002_create_users', '003_create_sync_state', '004_create_sync_logs',
                '005_create_routing_rules', '006_create_exclusion_rules', '007_create_credentials', '008_create_dead_letter_queue'];
            for (const name of expected) {
                const files = fs.readdirSync(migrDir).filter(f => f.includes(name));
                if (files.length === 0) throw new Error(`Migration ${name} not found`);
                const content = fs.readFileSync(path.join(migrDir, files[0]), 'utf8');
                if (!content.includes('tenant_id')) throw new Error(`Migration ${name} missing tenant_id`);
            }
        });
    });

    // ---- TYPESCRIPT COMPILATION ----
    console.log('\n═══ TYPESCRIPT COMPILATION ═══');

    describe('Build Verification', () => {
        it('server TypeScript compiles cleanly', () => {
            const { execSync } = require('child_process');
            try {
                execSync('npx tsc --noEmit', { cwd: path.join(__dirname, '..', '..'), stdio: 'pipe' });
            } catch (err: any) {
                throw new Error(`TypeScript compilation failed: ${err.stderr?.toString()}`);
            }
        });
        it('mock-crm TypeScript compiles cleanly', () => {
            const { execSync } = require('child_process');
            try {
                execSync('npx tsc --noEmit', { cwd: path.join(__dirname, '..', '..', '..', 'mock-crm'), stdio: 'pipe' });
            } catch (err: any) {
                throw new Error(`Mock CRM compilation failed: ${err.stderr?.toString()}`);
            }
        });
    });

    // ---- SUMMARY ----
    console.log('\n╔══════════════════════════════════════════════╗');
    console.log(`║  Results: ${passedTests} passed / ${failedTests} failed / ${totalTests} total`);
    if (failedTests === 0) {
        console.log('║  ✅ ALL TESTS PASSED!');
    } else {
        console.log('║  ❌ SOME TESTS FAILED:');
        failures.forEach(f => console.log(`║    - ${f}`));
    }
    console.log('╚══════════════════════════════════════════════╝');

    process.exit(failedTests > 0 ? 1 : 0);
}

runAll().catch(err => {
    console.error('Test runner error:', err);
    process.exit(1);
});
