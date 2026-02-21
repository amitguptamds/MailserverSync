/**
 * Integration tests for the Mock CRM API.
 * Tests all CRUD endpoints against the mock-crm server.
 * These tests can be run independently or as part of the full test suite.
 */

const MOCK_CRM_URL = process.env.MOCK_CRM_URL || 'http://localhost:4100';
const AUTH_TOKEN = 'mock-dev-key';

const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${AUTH_TOKEN}`,
};

// Helper to skip tests if mock CRM is not running
async function isMockCrmRunning(): Promise<boolean> {
    try {
        const res = await fetch(`${MOCK_CRM_URL}/health`, { headers });
        return res.ok;
    } catch {
        return false;
    }
}

describe('Mock CRM API', () => {
    let mockCrmAvailable = false;

    beforeAll(async () => {
        mockCrmAvailable = await isMockCrmRunning();
        if (!mockCrmAvailable) {
            console.warn('⚠️  Mock CRM not running — skipping integration tests. Start with: cd mock-crm && npm run dev');
        }
    });

    // =============== HEALTH ===============
    describe('Health', () => {
        it('should return health status', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/health`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.status).toBe('ok');
            expect(data.service).toBe('Mock CRM API');
            expect(data.stats).toBeDefined();
        });
    });

    // =============== INTERACTIONS ===============
    describe('Interactions', () => {
        let createdId: string;

        it('should create an interaction', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/interactions`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    type: 'email',
                    subject: 'Test Email from Jest',
                    from: 'test@jest.com',
                    to: ['recipient@company.com'],
                }),
            });
            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.id).toBeDefined();
            expect(data.type).toBe('email');
            expect(data.subject).toBe('Test Email from Jest');
            createdId = data.id;
        });

        it('should list interactions', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/interactions`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.data).toBeDefined();
            expect(Array.isArray(data.data)).toBe(true);
        });

        it('should get interaction by ID', async () => {
            if (!mockCrmAvailable || !createdId) return;
            const res = await fetch(`${MOCK_CRM_URL}/interactions/${createdId}`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.id).toBe(createdId);
        });
    });

    // =============== CONTACTS ===============
    describe('Contacts', () => {
        let createdId: string;

        it('should create a contact', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/contacts`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    displayName: 'Jest Test Contact',
                    emailAddresses: ['jest@test.com'],
                    company: 'Jest Corp',
                }),
            });
            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.id).toBeDefined();
            expect(data.displayName).toBe('Jest Test Contact');
            createdId = data.id;
        });

        it('should list contacts', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/contacts`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.total).toBeGreaterThan(0);
        });

        it('should search contacts', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/contacts?search=jest`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.data.some((c: any) => c.displayName.includes('Jest'))).toBe(true);
        });

        it('should update a contact', async () => {
            if (!mockCrmAvailable || !createdId) return;
            const res = await fetch(`${MOCK_CRM_URL}/contacts/${createdId}`, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ jobTitle: 'Lead Tester' }),
            });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.jobTitle).toBe('Lead Tester');
        });
    });

    // =============== ENTITIES ===============
    describe('Entities', () => {
        it('should create an entity', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/entities`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    type: 'deal',
                    name: 'Jest Test Deal',
                    attributes: { value: '$10K', stage: 'Qualification' },
                }),
            });
            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.type).toBe('deal');
            expect(data.name).toBe('Jest Test Deal');
        });

        it('should list entities by type', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/entities?type=deal`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.data.every((e: any) => e.type === 'deal')).toBe(true);
        });

        it('should list seeded accounts', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/entities?type=account`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.total).toBeGreaterThanOrEqual(2);
        });
    });

    // =============== DOCUMENTS ===============
    describe('Documents', () => {
        it('should create a document', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/documents`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    name: 'test-attachment.pdf',
                    mimeType: 'application/pdf',
                    size: 1024,
                }),
            });
            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.name).toBe('test-attachment.pdf');
        });
    });

    // =============== WEBHOOK ===============
    describe('Webhook', () => {
        it('should accept webhook payload', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/webhooks/inbound`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ event: 'test', data: { foo: 'bar' } }),
            });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(data.received).toBe(true);
        });
    });

    // =============== ADMIN STATS ===============
    describe('Admin Stats', () => {
        it('should return stats', async () => {
            if (!mockCrmAvailable) return;
            const res = await fetch(`${MOCK_CRM_URL}/admin/stats`, { headers });
            expect(res.ok).toBe(true);
            const data = await res.json();
            expect(typeof data.interactions).toBe('number');
            expect(typeof data.contacts).toBe('number');
            expect(typeof data.entities).toBe('number');
        });
    });
});
