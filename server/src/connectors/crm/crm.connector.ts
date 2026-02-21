import { logger } from '../../utils/logger';
import { withRetry } from '../../utils/retry';
import { CircuitBreaker } from '../../utils/circuitBreaker';

/**
 * Generic CRM connector.
 * Each tenant configures their own CRM API URL, auth, and entity structure.
 * This connector provides a uniform interface for the sync engine.
 */
export class CrmConnector {
    private circuitBreaker: CircuitBreaker;

    constructor(
        private config: {
            baseUrl: string;
            apiKey: string;
            headers?: Record<string, string>;
            timeoutMs?: number;
        }
    ) {
        this.circuitBreaker = new CircuitBreaker('crm-connector', {
            failureThreshold: 5,
            resetTimeoutMs: 60000,
        });
    }

    /**
     * Create an interaction record in the CRM.
     */
    async createInteraction(data: Record<string, any>): Promise<any> {
        return this.request('POST', '/interactions', data);
    }

    /**
     * Log email metadata to an interaction.
     */
    async logEmail(interactionId: string, data: Record<string, any>): Promise<any> {
        return this.request('POST', `/interactions/${interactionId}/emails`, data);
    }

    /**
     * Log calendar event metadata to an interaction.
     */
    async logCalendarEvent(interactionId: string, data: Record<string, any>): Promise<any> {
        return this.request('POST', `/interactions/${interactionId}/calendar-events`, data);
    }

    /**
     * Create a document record (from attachment).
     */
    async createDocument(data: Record<string, any>): Promise<any> {
        return this.request('POST', '/documents', data);
    }

    /**
     * Generic entity fetch for mapping suggestions.
     */
    async fetchEntities(entityType: string, query?: Record<string, string>): Promise<any[]> {
        const params = new URLSearchParams(query || {}).toString();
        const path = `/${entityType}${params ? `?${params}` : ''}`;
        return this.request('GET', path);
    }

    /**
     * Generic API call to tenant CRM.
     */
    async request(method: string, path: string, body?: any): Promise<any> {
        return this.circuitBreaker.execute(() =>
            withRetry(
                async () => {
                    const url = `${this.config.baseUrl}${path}`;
                    const controller = new AbortController();
                    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs || 10000);

                    try {
                        const response = await fetch(url, {
                            method,
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${this.config.apiKey}`,
                                ...this.config.headers,
                            },
                            body: body ? JSON.stringify(body) : undefined,
                            signal: controller.signal,
                        });

                        if (!response.ok) {
                            const errorText = await response.text();
                            const error: any = new Error(`CRM API ${method} ${path} returned ${response.status}: ${errorText}`);
                            error.status = response.status;
                            throw error;
                        }

                        if (response.status === 204) return null;
                        return response.json();
                    } finally {
                        clearTimeout(timeout);
                    }
                },
                {
                    maxAttempts: 3,
                    retryableErrors: (err) => {
                        const status = err?.status;
                        return status >= 500 || status === 429;
                    },
                }
            )
        );
    }
}
