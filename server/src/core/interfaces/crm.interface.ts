/**
 * ICrmConnector — CRM Connector Layer interface.
 *
 * Each CRM integration (generic REST, mock, specific CRMs) implements this.
 * The workflow executor calls these methods without knowing which CRM is behind it.
 */

export interface ICrmConnector {
    readonly name: string;

    // ═══ Interactions (emails, meetings logged to CRM) ═══

    createInteraction(data: CrmInteractionPayload): Promise<CrmResponse>;
    updateInteraction(id: string, data: Partial<CrmInteractionPayload>): Promise<CrmResponse>;

    // ═══ Contacts ═══

    createContact(data: CrmContactPayload): Promise<CrmResponse>;
    updateContact(id: string, data: Partial<CrmContactPayload>): Promise<CrmResponse>;
    findContact(query: CrmSearchQuery): Promise<CrmEntity | null>;

    // ═══ Documents / Attachments ═══

    createDocument(data: CrmDocumentPayload): Promise<CrmResponse>;

    // ═══ Generic Entities (deals, accounts, tickets, etc.) ═══

    searchEntities(query: CrmSearchQuery): Promise<CrmEntity[]>;
    createEntity(type: string, data: Record<string, any>): Promise<CrmResponse>;
    updateEntity(type: string, id: string, data: Record<string, any>): Promise<CrmResponse>;
    linkEntities(sourceType: string, sourceId: string, targetType: string, targetId: string): Promise<void>;

    // ═══ Health ═══

    healthCheck(): Promise<boolean>;
}

// ═══════════════ CRM PAYLOADS ═══════════════

export interface CrmInteractionPayload {
    type: 'email' | 'meeting' | 'call' | 'note';
    subject: string;
    body?: string;
    from?: string;
    to?: string[];
    cc?: string[];
    date?: string;
    direction?: 'inbound' | 'outbound';
    contactId?: string;
    entityId?: string;
    entityType?: string;
    metadata?: Record<string, any>;
}

export interface CrmContactPayload {
    displayName: string;
    emailAddresses: string[];
    phoneNumbers?: string[];
    company?: string;
    jobTitle?: string;
    metadata?: Record<string, any>;
}

export interface CrmDocumentPayload {
    name: string;
    mimeType: string;
    size: number;
    content?: string;  // base64
    interactionId?: string;
    contactId?: string;
    metadata?: Record<string, any>;
}

export interface CrmSearchQuery {
    type?: string;
    email?: string;
    name?: string;
    query?: string;
    limit?: number;
}

export interface CrmEntity {
    id: string;
    type: string;
    name: string;
    attributes: Record<string, any>;
}

export interface CrmResponse {
    id: string;
    success: boolean;
    data?: any;
    error?: string;
}
