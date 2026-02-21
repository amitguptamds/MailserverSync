/**
 * Unit tests for the Exclusion Rules matching engine.
 * Tests all exclusion rule types: address, domain, subject_keyword, category, label.
 */

type ExclusionRuleType = 'address' | 'domain' | 'subject_keyword' | 'category' | 'label';

// Extract pure matching logic from exclusion.service.ts
function matchExclusion(
    ruleType: ExclusionRuleType,
    pattern: string,
    data: {
        from?: string;
        to?: string[];
        subject?: string;
        categories?: string[];
        labels?: string[];
        emailAddresses?: string[];
        domains?: string[];
    }
): boolean {
    const normalizedPattern = pattern.toLowerCase().trim();

    switch (ruleType) {
        case 'address': {
            const addresses = [data.from, ...(data.to || []), ...(data.emailAddresses || [])].filter(Boolean);
            return addresses.some((a: string) => a.toLowerCase().trim() === normalizedPattern);
        }
        case 'domain': {
            const allAddresses = [data.from, ...(data.to || []), ...(data.emailAddresses || [])].filter(Boolean);
            const domains = allAddresses.map((a: string) => a.split('@')[1]?.toLowerCase().trim());
            return domains.includes(normalizedPattern) || (data.domains || []).some((d: string) => d.toLowerCase() === normalizedPattern);
        }
        case 'subject_keyword': {
            const subject = (data.subject || '').toLowerCase();
            return subject.includes(normalizedPattern);
        }
        case 'category': {
            const categories = (data.categories || []).map((c: string) => c.toLowerCase());
            return categories.includes(normalizedPattern);
        }
        case 'label': {
            const labels = (data.labels || []).map((l: string) => l.toLowerCase());
            return labels.includes(normalizedPattern);
        }
        default:
            return false;
    }
}

// =================== TESTS ===================

describe('Exclusion Rules - Address Matching', () => {
    it('should exclude by exact from address', () => {
        expect(matchExclusion('address', 'newsletter@spam.com', { from: 'newsletter@spam.com' })).toBe(true);
    });

    it('should exclude by to address', () => {
        expect(matchExclusion('address', 'noreply@company.com', { to: ['noreply@company.com'] })).toBe(true);
    });

    it('should be case-insensitive', () => {
        expect(matchExclusion('address', 'NOREPLY@Company.com', { from: 'noreply@company.com' })).toBe(true);
    });

    it('should not match partial address', () => {
        expect(matchExclusion('address', 'reply@company.com', { from: 'noreply@company.com' })).toBe(false);
    });

    it('should check emailAddresses field too', () => {
        expect(matchExclusion('address', 'test@test.com', { emailAddresses: ['test@test.com'] })).toBe(true);
    });
});

describe('Exclusion Rules - Domain Matching', () => {
    it('should exclude by sender domain', () => {
        expect(matchExclusion('domain', 'noreply.com', { from: 'admin@noreply.com' })).toBe(true);
    });

    it('should exclude by recipient domain', () => {
        expect(matchExclusion('domain', 'internal.co', { to: ['team@internal.co'] })).toBe(true);
    });

    it('should not match different domain', () => {
        expect(matchExclusion('domain', 'noreply.com', { from: 'admin@reply.com' })).toBe(false);
    });

    it('should check domains field', () => {
        expect(matchExclusion('domain', 'internal.example.com', { domains: ['internal.example.com'] })).toBe(true);
    });
});

describe('Exclusion Rules - Subject Keyword', () => {
    it('should match keyword in subject', () => {
        expect(matchExclusion('subject_keyword', 'unsubscribe', { subject: 'Please click to unsubscribe' })).toBe(true);
    });

    it('should be case-insensitive', () => {
        expect(matchExclusion('subject_keyword', 'UNSUBSCRIBE', { subject: 'Click to Unsubscribe' })).toBe(true);
    });

    it('should not match absent keyword', () => {
        expect(matchExclusion('subject_keyword', 'unsubscribe', { subject: 'Important meeting tomorrow' })).toBe(false);
    });

    it('should handle empty subject', () => {
        expect(matchExclusion('subject_keyword', 'test', { subject: '' })).toBe(false);
    });

    it('should handle undefined subject', () => {
        expect(matchExclusion('subject_keyword', 'test', {})).toBe(false);
    });
});

describe('Exclusion Rules - Category', () => {
    it('should match by category', () => {
        expect(matchExclusion('category', 'internal', { categories: ['Internal', 'Team'] })).toBe(true);
    });

    it('should not match absent category', () => {
        expect(matchExclusion('category', 'spam', { categories: ['Internal', 'Team'] })).toBe(false);
    });

    it('should handle empty categories', () => {
        expect(matchExclusion('category', 'test', { categories: [] })).toBe(false);
    });
});

describe('Exclusion Rules - Label', () => {
    it('should match by label', () => {
        expect(matchExclusion('label', 'promotions', { labels: ['PROMOTIONS', 'UNREAD'] })).toBe(true);
    });

    it('should not match absent label', () => {
        expect(matchExclusion('label', 'spam', { labels: ['INBOX', 'IMPORTANT'] })).toBe(false);
    });
});
