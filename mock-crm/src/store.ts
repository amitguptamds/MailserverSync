// In-memory data store for the mock CRM

/**
 * In-memory data store for the mock CRM.
 * Simulates a real CRM with interactions, contacts, documents, and entities.
 */

interface Interaction {
    id: string;
    type: string; // email, meeting, phone_call
    subject: string;
    from?: string;
    to?: string[];
    cc?: string[];
    bodyPreview?: string;
    receivedAt?: string;
    startTime?: string;
    endTime?: string;
    location?: string;
    attendees?: any[];
    entityType?: string;
    entityId?: string;
    mappingData?: Record<string, any>;
    createdAt: string;
    updatedAt: string;
}

interface Contact {
    id: string;
    displayName: string;
    emailAddresses: string[];
    phoneNumbers?: string[];
    company?: string;
    jobTitle?: string;
    department?: string;
    createdAt: string;
    updatedAt: string;
}

interface Document {
    id: string;
    name: string;
    mimeType?: string;
    size?: number;
    interactionId?: string;
    sourceUrl?: string;
    metadata?: Record<string, any>;
    createdAt: string;
    updatedAt: string;
}

interface Entity {
    id: string;
    type: string;
    name: string;
    attributes: Record<string, any>;
    createdAt: string;
    updatedAt: string;
}

// In-memory stores
const interactions: Map<string, Interaction> = new Map();
const contacts: Map<string, Contact> = new Map();
const documents: Map<string, Document> = new Map();
const entities: Map<string, Entity> = new Map();

function generateId(): string {
    // Simple UUID-like ID using crypto
    return `crm-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

function now(): string {
    return new Date().toISOString();
}

// Seed some sample contacts
function seedData() {
    const sampleContacts: Partial<Contact>[] = [
        { displayName: 'John Smith', emailAddresses: ['john.smith@acme.com'], company: 'Acme Corp', jobTitle: 'VP Sales' },
        { displayName: 'Sarah Johnson', emailAddresses: ['sarah.j@globex.com'], company: 'Globex Inc', jobTitle: 'CTO' },
        { displayName: 'Mike Chen', emailAddresses: ['mike@startup.io'], company: 'Startup.io', jobTitle: 'CEO' },
        { displayName: 'Lisa Park', emailAddresses: ['lpark@enterprise.com', 'lisa@enterprise.com'], company: 'Enterprise Ltd', jobTitle: 'Director' },
    ];

    for (const c of sampleContacts) {
        const id = generateId();
        contacts.set(id, { ...c, id, createdAt: now(), updatedAt: now() } as Contact);
    }

    const sampleEntities: Partial<Entity>[] = [
        { type: 'account', name: 'Acme Corp', attributes: { industry: 'Technology', size: 'Enterprise', revenue: '$50M' } },
        { type: 'account', name: 'Globex Inc', attributes: { industry: 'Manufacturing', size: 'Mid-Market', revenue: '$20M' } },
        { type: 'deal', name: 'Acme Q1 Renewal', attributes: { stage: 'Negotiation', value: '$120K', closeDate: '2026-03-30' } },
        { type: 'deal', name: 'Globex Implementation', attributes: { stage: 'Discovery', value: '$85K', closeDate: '2026-06-15' } },
    ];

    for (const e of sampleEntities) {
        const id = generateId();
        entities.set(id, { ...e, id, createdAt: now(), updatedAt: now() } as Entity);
    }

    console.log(`[Mock CRM] Seeded ${contacts.size} contacts and ${entities.size} entities`);
}

// Initialize seed data
seedData();

export const store = {
    interactions,
    contacts,
    documents,
    entities,
    generateId,
    now,
};
