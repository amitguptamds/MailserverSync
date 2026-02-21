/**
 * Unit tests for the Routing Rules matching engine.
 * Tests all four rule types: alias_match, contact_match, domain_match, regex.
 */

// We test the private matching logic by extracting it into a testable structure.
// Since the RoutingService depends on DB, we test the matching logic directly.

type RuleType = 'alias_match' | 'contact_match' | 'domain_match' | 'regex';

// Extract pure matching logic from routing.service.ts for unit testing
function testPattern(ruleType: RuleType, pattern: string, email: string): boolean {
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedPattern = pattern.toLowerCase().trim();

    switch (ruleType) {
        case 'alias_match': {
            const aliasBase = normalizedEmail.replace(/\+.*@/, '@');
            return aliasBase === normalizedPattern || normalizedEmail === normalizedPattern;
        }
        case 'contact_match':
            return normalizedEmail === normalizedPattern;
        case 'domain_match': {
            const domain = normalizedEmail.split('@')[1] || '';
            return domain === normalizedPattern;
        }
        case 'regex':
            try {
                return new RegExp(pattern, 'i').test(email);
            } catch {
                return false;
            }
        default:
            return false;
    }
}

function getCandidateAddresses(
    matchField: string,
    addresses: { from: string; to: string[]; cc: string[] }
): string[] {
    switch (matchField) {
        case 'from': return [addresses.from].filter(Boolean);
        case 'to': return addresses.to;
        case 'cc': return addresses.cc;
        case 'any':
        default:
            return [addresses.from, ...addresses.to, ...addresses.cc].filter(Boolean);
    }
}

// =================== TESTS ===================

describe('Routing Rules - Pattern Matching', () => {
    describe('alias_match', () => {
        it('should match exact email address', () => {
            expect(testPattern('alias_match', 'john@acme.com', 'john@acme.com')).toBe(true);
        });

        it('should match email with alias prefix stripped', () => {
            expect(testPattern('alias_match', 'john@acme.com', 'john+crm@acme.com')).toBe(true);
        });

        it('should match case-insensitively', () => {
            expect(testPattern('alias_match', 'John@Acme.com', 'john@acme.com')).toBe(true);
        });

        it('should not match different base address', () => {
            expect(testPattern('alias_match', 'jane@acme.com', 'john@acme.com')).toBe(false);
        });

        it('should handle complex alias patterns', () => {
            expect(testPattern('alias_match', 'sales@company.com', 'sales+deal-123@company.com')).toBe(true);
        });
    });

    describe('contact_match', () => {
        it('should match exact email', () => {
            expect(testPattern('contact_match', 'ceo@bigclient.com', 'ceo@bigclient.com')).toBe(true);
        });

        it('should be case-insensitive', () => {
            expect(testPattern('contact_match', 'CEO@BigClient.com', 'ceo@bigclient.com')).toBe(true);
        });

        it('should not match partial email', () => {
            expect(testPattern('contact_match', 'ceo@bigclient.com', 'ceo@bigclient.com.au')).toBe(false);
        });

        it('should not match different address', () => {
            expect(testPattern('contact_match', 'cfo@bigclient.com', 'ceo@bigclient.com')).toBe(false);
        });
    });

    describe('domain_match', () => {
        it('should match by domain', () => {
            expect(testPattern('domain_match', 'acme.com', 'john@acme.com')).toBe(true);
        });

        it('should match any user at that domain', () => {
            expect(testPattern('domain_match', 'acme.com', 'anyone@acme.com')).toBe(true);
        });

        it('should not match subdomains', () => {
            expect(testPattern('domain_match', 'acme.com', 'john@sub.acme.com')).toBe(false);
        });

        it('should not match different domain', () => {
            expect(testPattern('domain_match', 'acme.com', 'john@notacme.com')).toBe(false);
        });

        it('should be case-insensitive', () => {
            expect(testPattern('domain_match', 'ACME.COM', 'john@acme.com')).toBe(true);
        });
    });

    describe('regex', () => {
        it('should match with regex pattern', () => {
            expect(testPattern('regex', '^support\\+.*@company\\.com$', 'support+ticket-123@company.com')).toBe(true);
        });

        it('should not match non-matching string', () => {
            expect(testPattern('regex', '^support\\+.*@company\\.com$', 'sales@company.com')).toBe(false);
        });

        it('should handle invalid regex gracefully', () => {
            expect(testPattern('regex', '[invalid(regex', 'test@test.com')).toBe(false);
        });

        it('should be case-insensitive', () => {
            expect(testPattern('regex', 'vip@.*', 'VIP@bigcorp.com')).toBe(true);
        });
    });
});

describe('Routing Rules - Candidate Address Selection', () => {
    const addresses = {
        from: 'sender@acme.com',
        to: ['recipient1@acme.com', 'recipient2@globex.com'],
        cc: ['cc1@startup.io'],
    };

    it('should return only from address for "from" field', () => {
        const result = getCandidateAddresses('from', addresses);
        expect(result).toEqual(['sender@acme.com']);
    });

    it('should return only to addresses for "to" field', () => {
        const result = getCandidateAddresses('to', addresses);
        expect(result).toEqual(['recipient1@acme.com', 'recipient2@globex.com']);
    });

    it('should return only cc addresses for "cc" field', () => {
        const result = getCandidateAddresses('cc', addresses);
        expect(result).toEqual(['cc1@startup.io']);
    });

    it('should return all addresses for "any" field', () => {
        const result = getCandidateAddresses('any', addresses);
        expect(result).toEqual(['sender@acme.com', 'recipient1@acme.com', 'recipient2@globex.com', 'cc1@startup.io']);
    });

    it('should filter out empty from address', () => {
        const result = getCandidateAddresses('from', { from: '', to: [], cc: [] });
        expect(result).toEqual([]);
    });
});
