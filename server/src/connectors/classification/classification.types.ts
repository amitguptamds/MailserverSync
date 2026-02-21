/**
 * Classification API types.
 * Each tenant can configure different Classification API endpoints per object type
 * (email, contact, event). The API returns key-value pairs that drive workflows.
 */

export type ObjectType = 'email' | 'contact' | 'event';
export type SourceSystem = 'exchange' | 'google';

/**
 * Request sent to the external Classification API.
 */
export interface ClassificationRequest {
    tenantId: string;
    userId: string;
    objectType: ObjectType;
    sourceSystem: SourceSystem;
    objectData: EmailObjectData | ContactObjectData | EventObjectData;
    timestamp: string;
}

export interface EmailObjectData {
    messageId: string;
    from: string;
    to: string[];
    cc: string[];
    bcc?: string[];
    subject: string;
    bodyPreview: string;
    hasAttachments: boolean;
    attachmentNames: string[];
    receivedAt: string;
    headers?: Record<string, string>;
}

export interface ContactObjectData {
    contactId: string;
    displayName: string;
    emailAddresses: string[];
    phoneNumbers?: string[];
    company?: string;
    jobTitle?: string;
    department?: string;
}

export interface EventObjectData {
    eventId: string;
    subject: string;
    body?: string;
    startTime: string;
    endTime: string;
    location?: string;
    organizer: string;
    attendees: { email: string; name?: string; responseStatus?: string }[];
    isAllDay: boolean;
    recurrence?: string;
}

/**
 * Response from the external Classification API.
 * The API returns an action and optional workflow instructions.
 */
export interface ClassificationResponse {
    action: 'process' | 'skip';
    reason?: string;

    /** Workflow instructions — key-value pairs driving sync engine behavior */
    workflows?: {
        /** Sync the object to a CRM entity */
        syncToCrm?: {
            targetEntity: string;
            mappingData: Record<string, any>;
        };

        /** Modify the source object in Exchange/Google */
        modifySource?: {
            addHeaders?: Record<string, string>;
            addCategories?: string[];
            updateFields?: Record<string, any>;
            moveToFolder?: string;
            addLabels?: string[];
            removeLabels?: string[];
        };

        /** Trigger a webhook with custom data */
        triggerWebhook?: {
            url: string;
            method?: 'POST' | 'PUT';
            headers?: Record<string, string>;
            payload: any;
        };

        /** Custom key-value pairs for tenant-specific workflows */
        custom?: Record<string, any>;
    };
}

/**
 * Per-tenant classification API configuration.
 */
export interface ClassificationConfig {
    apiUrl: string;
    apiKey: string;
    timeoutMs: number;
    fallbackAction: 'process' | 'skip';
}
