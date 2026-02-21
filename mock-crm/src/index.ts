import express from 'express';
import cors from 'cors';
import { store } from './store';

const app = express();
const PORT = parseInt(process.env.MOCK_CRM_PORT || '4100', 10);

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ========================
// Auth middleware (simulated)
// ========================
app.use((req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Bearer token' });
        return;
    }
    // Accept any token for mock purposes
    (req as any).apiKey = authHeader.substring(7);
    next();
});

// ========================
// Health check
// ========================
app.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        service: 'Mock CRM API',
        timestamp: new Date().toISOString(),
        stats: {
            interactions: store.interactions.size,
            contacts: store.contacts.size,
            documents: store.documents.size,
            entities: store.entities.size,
        },
    });
});

// ========================
// INTERACTIONS
// ========================

// List interactions
app.get('/interactions', (req, res) => {
    const type = req.query.type as string;
    let items = Array.from(store.interactions.values());
    if (type) items = items.filter((i) => i.type === type);
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({
        data: items.slice(0, parseInt(req.query.limit as string) || 100),
        total: items.length,
    });
});

// Create interaction
app.post('/interactions', (req, res) => {
    const id = store.generateId();
    const interaction = {
        id,
        ...req.body,
        createdAt: store.now(),
        updatedAt: store.now(),
    };
    store.interactions.set(id, interaction);
    console.log(`[Mock CRM] Created interaction: ${id} (${interaction.type}: ${interaction.subject})`);
    res.status(201).json(interaction);
});

// Get interaction by ID
app.get('/interactions/:id', (req, res) => {
    const item = store.interactions.get(req.params.id as string);
    if (!item) { res.status(404).json({ error: 'Interaction not found' }); return; }
    res.json(item);
});

// Log email to interaction
app.post('/interactions/:id/emails', (req, res) => {
    const interaction = store.interactions.get(req.params.id as string);
    if (!interaction) { res.status(404).json({ error: 'Interaction not found' }); return; }
    const emailLog = {
        id: store.generateId(),
        interactionId: req.params.id,
        ...req.body,
        createdAt: store.now(),
    };
    console.log(`[Mock CRM] Email logged to interaction ${req.params.id}`);
    res.status(201).json(emailLog);
});

// Log calendar event to interaction
app.post('/interactions/:id/calendar-events', (req, res) => {
    const interaction = store.interactions.get(req.params.id as string);
    if (!interaction) { res.status(404).json({ error: 'Interaction not found' }); return; }
    const eventLog = {
        id: store.generateId(),
        interactionId: req.params.id,
        ...req.body,
        createdAt: store.now(),
    };
    console.log(`[Mock CRM] Calendar event logged to interaction ${req.params.id}`);
    res.status(201).json(eventLog);
});

// ========================
// CONTACTS
// ========================

// List contacts
app.get('/contacts', (req, res) => {
    let items = Array.from(store.contacts.values());
    const search = (req.query.search as string || '').toLowerCase();
    if (search) {
        items = items.filter((c) =>
            c.displayName.toLowerCase().includes(search) ||
            c.emailAddresses.some((e) => e.toLowerCase().includes(search)) ||
            (c.company || '').toLowerCase().includes(search)
        );
    }
    res.json({ data: items, total: items.length });
});

// Create contact
app.post('/contacts', (req, res) => {
    const id = store.generateId();
    const contact = {
        id,
        displayName: req.body.displayName || '',
        emailAddresses: req.body.emailAddresses || [],
        phoneNumbers: req.body.phoneNumbers || [],
        company: req.body.company || '',
        jobTitle: req.body.jobTitle || '',
        department: req.body.department || '',
        ...req.body,
        createdAt: store.now(),
        updatedAt: store.now(),
    };
    store.contacts.set(id, contact);
    console.log(`[Mock CRM] Created contact: ${id} (${contact.displayName})`);
    res.status(201).json(contact);
});

// Get contact by ID
app.get('/contacts/:id', (req, res) => {
    const item = store.contacts.get(req.params.id as string);
    if (!item) { res.status(404).json({ error: 'Contact not found' }); return; }
    res.json(item);
});

// Update contact
app.put('/contacts/:id', (req, res) => {
    const existing = store.contacts.get(req.params.id as string);
    if (!existing) { res.status(404).json({ error: 'Contact not found' }); return; }
    const updated = { ...existing, ...req.body, id: existing.id, updatedAt: store.now() };
    store.contacts.set(existing.id, updated);
    res.json(updated);
});

// ========================
// DOCUMENTS
// ========================

// Create document
app.post('/documents', (req, res) => {
    const id = store.generateId();
    const doc = {
        id,
        ...req.body,
        createdAt: store.now(),
        updatedAt: store.now(),
    };
    store.documents.set(id, doc);
    console.log(`[Mock CRM] Created document: ${id} (${doc.name})`);
    res.status(201).json(doc);
});

// List documents
app.get('/documents', (req, res) => {
    const items = Array.from(store.documents.values());
    res.json({ data: items, total: items.length });
});

// Get document by ID
app.get('/documents/:id', (req, res) => {
    const item = store.documents.get(req.params.id as string);
    if (!item) { res.status(404).json({ error: 'Document not found' }); return; }
    res.json(item);
});

// ========================
// ENTITIES (generic: accounts, deals, leads, etc.)
// ========================

// List entities by type
app.get('/entities', (req, res) => {
    const type = req.query.type as string;
    let items = Array.from(store.entities.values());
    if (type) items = items.filter((e) => e.type === type);
    res.json({ data: items, total: items.length });
});

// Fetch entities by type path (e.g., /accounts, /deals)
app.get('/:entityType', (req, res, next) => {
    const entityType = req.params.entityType as string;
    // Only match known entity types, skip other routes
    if (!['accounts', 'deals', 'leads', 'opportunities', 'tasks'].includes(entityType)) {
        next();
        return;
    }
    const singularType = entityType.replace(/s$/, '');
    let items = Array.from(store.entities.values()).filter((e) => e.type === singularType);
    const search = (req.query.search as string || '').toLowerCase();
    if (search) {
        items = items.filter((e) =>
            e.name.toLowerCase().includes(search) ||
            JSON.stringify(e.attributes).toLowerCase().includes(search)
        );
    }
    res.json({ data: items, total: items.length });
});

// Create entity
app.post('/entities', (req, res) => {
    const id = store.generateId();
    const entity = {
        id,
        type: req.body.type || 'generic',
        name: req.body.name || 'Untitled',
        attributes: req.body.attributes || {},
        createdAt: store.now(),
        updatedAt: store.now(),
    };
    store.entities.set(id, entity);
    console.log(`[Mock CRM] Created entity: ${id} (${entity.type}: ${entity.name})`);
    res.status(201).json(entity);
});

// Get entity by ID
app.get('/entities/:id', (req, res) => {
    const item = store.entities.get(req.params.id as string);
    if (!item) { res.status(404).json({ error: 'Entity not found' }); return; }
    res.json(item);
});

// ========================
// Webhook test endpoint
// ========================
app.post('/webhooks/inbound', (req, res) => {
    console.log(`[Mock CRM] Webhook received:`, JSON.stringify(req.body, null, 2));
    res.json({ received: true, timestamp: new Date().toISOString() });
});

// ========================
// Statistics / Admin
// ========================
app.get('/admin/stats', (req, res) => {
    res.json({
        interactions: store.interactions.size,
        contacts: store.contacts.size,
        documents: store.documents.size,
        entities: store.entities.size,
        entityBreakdown: getEntityBreakdown(),
        interactionBreakdown: getInteractionBreakdown(),
    });
});

function getEntityBreakdown(): Record<string, number> {
    const breakdown: Record<string, number> = {};
    for (const e of store.entities.values()) {
        breakdown[e.type] = (breakdown[e.type] || 0) + 1;
    }
    return breakdown;
}

function getInteractionBreakdown(): Record<string, number> {
    const breakdown: Record<string, number> = {};
    for (const i of store.interactions.values()) {
        breakdown[i.type] = (breakdown[i.type] || 0) + 1;
    }
    return breakdown;
}

// ========================
// Start Server
// ========================
app.listen(PORT, () => {
    console.log(`\n🟢 Mock CRM API running on http://localhost:${PORT}`);
    console.log(`   Health:      GET  http://localhost:${PORT}/health`);
    console.log(`   Stats:       GET  http://localhost:${PORT}/admin/stats`);
    console.log(`   Interactions: POST http://localhost:${PORT}/interactions`);
    console.log(`   Contacts:    POST http://localhost:${PORT}/contacts`);
    console.log(`   Documents:   POST http://localhost:${PORT}/documents`);
    console.log(`   Entities:    POST http://localhost:${PORT}/entities`);
    console.log(`   Webhook:     POST http://localhost:${PORT}/webhooks/inbound`);
    console.log(`\n📊 Seeded data: ${store.contacts.size} contacts, ${store.entities.size} entities\n`);
});

export default app;
