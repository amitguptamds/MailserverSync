/**
 * CRM Connector Registry + Generic REST Connector.
 *
 * Registry pattern allows tenants to use different CRM backends.
 * GenericRestCrmConnector works with any REST API via configurable URL + auth.
 */

import { ICrmConnector, CrmInteractionPayload, CrmContactPayload, CrmDocumentPayload, CrmSearchQuery, CrmEntity, CrmResponse } from '../core/interfaces/crm.interface';
import { CircuitBreaker } from '../utils/circuitBreaker';
import { withRetry } from '../utils/retry';
import { logger } from '../utils/logger';

// ═══════════════ REGISTRY ═══════════════

export class CrmRegistry {
    private connectors: Map<string, ICrmConnector> = new Map();

    register(name: string, connector: ICrmConnector): void {
        this.connectors.set(name, connector);
        logger.info(`CRM connector registered: ${name}`);
    }

    get(name: string): ICrmConnector | undefined {
        return this.connectors.get(name);
    }

    getOrThrow(name: string): ICrmConnector {
        const connector = this.connectors.get(name);
        if (!connector) throw new Error(`CRM connector not found: ${name}`);
        return connector;
    }

    list(): string[] {
        return Array.from(this.connectors.keys());
    }
}

// ═══════════════ GENERIC REST CRM CONNECTOR ═══════════════

interface GenericRestConfig {
    baseUrl: string;
    authHeader: string;
    authValue: string;
}

export class GenericRestCrmConnector implements ICrmConnector {
    readonly name: string;
    private config: GenericRestConfig;
    private circuitBreaker: CircuitBreaker;

    constructor(name: string, config: GenericRestConfig) {
        this.name = name;
        this.config = config;
        this.circuitBreaker = new CircuitBreaker(`crm:${name}`, {
            failureThreshold: 5,
            resetTimeoutMs: 30000,
        });
    }

    async createInteraction(data: CrmInteractionPayload): Promise<CrmResponse> {
        return this.post('/interactions', data);
    }

    async updateInteraction(id: string, data: Partial<CrmInteractionPayload>): Promise<CrmResponse> {
        return this.put(`/interactions/${id}`, data);
    }

    async createContact(data: CrmContactPayload): Promise<CrmResponse> {
        return this.post('/contacts', data);
    }

    async updateContact(id: string, data: Partial<CrmContactPayload>): Promise<CrmResponse> {
        return this.put(`/contacts/${id}`, data);
    }

    async findContact(query: CrmSearchQuery): Promise<CrmEntity | null> {
        const results = await this.searchEntities({ ...query, type: 'contact', limit: 1 });
        return results.length > 0 ? results[0] : null;
    }

    async createDocument(data: CrmDocumentPayload): Promise<CrmResponse> {
        return this.post('/documents', data);
    }

    async searchEntities(query: CrmSearchQuery): Promise<CrmEntity[]> {
        const params = new URLSearchParams();
        if (query.type) params.set('type', query.type);
        if (query.email) params.set('email', query.email);
        if (query.name) params.set('name', query.name);
        if (query.query) params.set('search', query.query);
        if (query.limit) params.set('limit', query.limit.toString());

        const response = await this.request('GET', `/entities?${params.toString()}`);
        return response.data || [];
    }

    async createEntity(type: string, data: Record<string, any>): Promise<CrmResponse> {
        return this.post('/entities', { type, ...data });
    }

    async updateEntity(type: string, id: string, data: Record<string, any>): Promise<CrmResponse> {
        return this.put(`/entities/${id}`, { type, ...data });
    }

    async linkEntities(sourceType: string, sourceId: string, targetType: string, targetId: string): Promise<void> {
        await this.post('/entities/link', { sourceType, sourceId, targetType, targetId });
    }

    async healthCheck(): Promise<boolean> {
        try {
            const response = await fetch(`${this.config.baseUrl}/health`, {
                headers: this.getHeaders(),
            });
            return response.ok;
        } catch {
            return false;
        }
    }

    // ═══ Private ═══

    private async post(path: string, data: any): Promise<CrmResponse> {
        return this.request('POST', path, data);
    }

    private async put(path: string, data: any): Promise<CrmResponse> {
        return this.request('PUT', path, data);
    }

    private async request(method: string, path: string, body?: any): Promise<any> {
        return this.circuitBreaker.execute(() =>
            withRetry(async () => {
                const response = await fetch(`${this.config.baseUrl}${path}`, {
                    method,
                    headers: {
                        ...this.getHeaders(),
                        'Content-Type': 'application/json',
                    },
                    ...(body ? { body: JSON.stringify(body) } : {}),
                });

                if (!response.ok) {
                    throw new Error(`CRM API error: ${response.status} ${response.statusText}`);
                }

                return response.json();
            }, { maxAttempts: 2, initialDelayMs: 500 })
        );
    }

    private getHeaders(): Record<string, string> {
        return {
            [this.config.authHeader || 'Authorization']: this.config.authValue,
        };
    }
}

// ═══════════════ MOCK CRM CONNECTOR ═══════════════

export class MockCrmConnector extends GenericRestCrmConnector {
    constructor(baseUrl: string = 'http://localhost:4100') {
        super('mock-crm', {
            baseUrl,
            authHeader: 'Authorization',
            authValue: 'Bearer mock-dev-key',
        });
    }
}
