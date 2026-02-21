import { db } from '../../config/database';
import { encrypt, decrypt } from '../../utils/crypto';
import { AppError } from '../../middleware/errorHandler';

export interface Tenant {
    id: string;
    name: string;
    slug: string;
    status: 'active' | 'inactive' | 'suspended';
    mail_platform: 'exchange' | 'google' | 'both' | null;
    sync_interval_seconds: number;
    sync_enabled: boolean;
    crm_api_url: string | null;
    crm_config: Record<string, any>;
    email_classification_api_url: string | null;
    email_classification_timeout_ms: number;
    email_classification_fallback: 'process' | 'skip';
    contact_classification_api_url: string | null;
    contact_classification_timeout_ms: number;
    contact_classification_fallback: 'process' | 'skip';
    event_classification_api_url: string | null;
    event_classification_timeout_ms: number;
    event_classification_fallback: 'process' | 'skip';
    settings: Record<string, any>;
    created_at: string;
    updated_at: string;
}

export interface CreateTenantInput {
    name: string;
    slug: string;
    mail_platform?: 'exchange' | 'google' | 'both';
    sync_interval_seconds?: number;
    crm_api_url?: string;
    crm_api_key?: string;
    crm_config?: Record<string, any>;
    settings?: Record<string, any>;
}

export interface UpdateTenantInput {
    name?: string;
    status?: 'active' | 'inactive' | 'suspended';
    mail_platform?: 'exchange' | 'google' | 'both';
    sync_interval_seconds?: number;
    sync_enabled?: boolean;
    crm_api_url?: string;
    crm_api_key?: string;
    crm_config?: Record<string, any>;
    email_classification_api_url?: string;
    email_classification_api_key?: string;
    email_classification_timeout_ms?: number;
    email_classification_fallback?: 'process' | 'skip';
    contact_classification_api_url?: string;
    contact_classification_api_key?: string;
    contact_classification_timeout_ms?: number;
    contact_classification_fallback?: 'process' | 'skip';
    event_classification_api_url?: string;
    event_classification_api_key?: string;
    event_classification_timeout_ms?: number;
    event_classification_fallback?: 'process' | 'skip';
    settings?: Record<string, any>;
}

export class TenantService {
    async list(filters?: { status?: string }): Promise<Tenant[]> {
        let query = db('tenants').select('*').orderBy('created_at', 'desc');
        if (filters?.status) {
            query = query.where('status', filters.status);
        }
        return query;
    }

    async getById(id: string): Promise<Tenant> {
        const tenant = await db('tenants').where({ id }).first();
        if (!tenant) {
            throw new AppError('Tenant not found', 404);
        }
        return tenant;
    }

    async getBySlug(slug: string): Promise<Tenant> {
        const tenant = await db('tenants').where({ slug }).first();
        if (!tenant) {
            throw new AppError('Tenant not found', 404);
        }
        return tenant;
    }

    async create(input: CreateTenantInput): Promise<Tenant> {
        const existing = await db('tenants').where({ slug: input.slug }).first();
        if (existing) {
            throw new AppError('Tenant with this slug already exists', 409);
        }

        const data: any = {
            name: input.name,
            slug: input.slug,
            mail_platform: input.mail_platform,
            sync_interval_seconds: input.sync_interval_seconds || 300,
            crm_api_url: input.crm_api_url,
            crm_config: JSON.stringify(input.crm_config || {}),
            settings: JSON.stringify(input.settings || {}),
        };

        if (input.crm_api_key) {
            data.crm_api_key_encrypted = encrypt(input.crm_api_key);
        }

        const [tenant] = await db('tenants').insert(data).returning('*');
        return tenant;
    }

    async update(id: string, input: UpdateTenantInput): Promise<Tenant> {
        const data: any = {};

        // Map simple fields
        const simpleFields = [
            'name', 'status', 'mail_platform', 'sync_interval_seconds', 'sync_enabled',
            'crm_api_url',
            'email_classification_api_url', 'email_classification_timeout_ms', 'email_classification_fallback',
            'contact_classification_api_url', 'contact_classification_timeout_ms', 'contact_classification_fallback',
            'event_classification_api_url', 'event_classification_timeout_ms', 'event_classification_fallback',
        ];

        for (const field of simpleFields) {
            if ((input as any)[field] !== undefined) {
                data[field] = (input as any)[field];
            }
        }

        // Handle encrypted fields
        if (input.crm_api_key) data.crm_api_key_encrypted = encrypt(input.crm_api_key);
        if (input.email_classification_api_key) data.email_classification_api_key_encrypted = encrypt(input.email_classification_api_key);
        if (input.contact_classification_api_key) data.contact_classification_api_key_encrypted = encrypt(input.contact_classification_api_key);
        if (input.event_classification_api_key) data.event_classification_api_key_encrypted = encrypt(input.event_classification_api_key);

        // Handle JSON fields
        if (input.crm_config) data.crm_config = JSON.stringify(input.crm_config);
        if (input.settings) data.settings = JSON.stringify(input.settings);

        data.updated_at = db.fn.now();

        const [tenant] = await db('tenants').where({ id }).update(data).returning('*');
        if (!tenant) {
            throw new AppError('Tenant not found', 404);
        }
        return tenant;
    }

    async delete(id: string): Promise<void> {
        const deleted = await db('tenants').where({ id }).del();
        if (!deleted) {
            throw new AppError('Tenant not found', 404);
        }
    }
}

export const tenantService = new TenantService();
