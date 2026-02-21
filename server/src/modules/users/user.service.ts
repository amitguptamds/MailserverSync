import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';

export interface User {
    id: string;
    tenant_id: string;
    email: string;
    display_name: string | null;
    role: 'superadmin' | 'admin' | 'user';
    sync_enabled: boolean;
    exchange_mailbox_address: string | null;
    exchange_delegate_granted: boolean;
    google_user_email: string | null;
    google_delegation_active: boolean;
    monitored_folders: string[];
    created_at: string;
    updated_at: string;
}

export interface CreateUserInput {
    email: string;
    display_name?: string;
    role?: 'admin' | 'user';
    exchange_mailbox_address?: string;
    google_user_email?: string;
    monitored_folders?: string[];
}

export interface UpdateUserInput {
    display_name?: string;
    role?: 'admin' | 'user';
    sync_enabled?: boolean;
    exchange_mailbox_address?: string;
    exchange_delegate_granted?: boolean;
    google_user_email?: string;
    google_delegation_active?: boolean;
    monitored_folders?: string[];
}

export class UserService {
    async listByTenant(tenantId: string): Promise<User[]> {
        return db('users').where({ tenant_id: tenantId }).orderBy('created_at', 'desc');
    }

    async getById(tenantId: string, id: string): Promise<User> {
        const user = await db('users').where({ id, tenant_id: tenantId }).first();
        if (!user) {
            throw new AppError('User not found', 404);
        }
        return user;
    }

    async create(tenantId: string, input: CreateUserInput): Promise<User> {
        const existing = await db('users')
            .where({ tenant_id: tenantId, email: input.email })
            .first();
        if (existing) {
            throw new AppError('User with this email already exists in this tenant', 409);
        }

        const data: any = {
            tenant_id: tenantId,
            email: input.email,
            display_name: input.display_name,
            role: input.role || 'user',
            exchange_mailbox_address: input.exchange_mailbox_address,
            google_user_email: input.google_user_email,
        };

        if (input.monitored_folders) {
            data.monitored_folders = JSON.stringify(input.monitored_folders);
        }

        const [user] = await db('users').insert(data).returning('*');
        return user;
    }

    async update(tenantId: string, id: string, input: UpdateUserInput): Promise<User> {
        const data: any = {};

        const simpleFields = [
            'display_name', 'role', 'sync_enabled',
            'exchange_mailbox_address', 'exchange_delegate_granted',
            'google_user_email', 'google_delegation_active',
        ];

        for (const field of simpleFields) {
            if ((input as any)[field] !== undefined) {
                data[field] = (input as any)[field];
            }
        }

        if (input.monitored_folders) {
            data.monitored_folders = JSON.stringify(input.monitored_folders);
        }

        data.updated_at = db.fn.now();

        const [user] = await db('users')
            .where({ id, tenant_id: tenantId })
            .update(data)
            .returning('*');

        if (!user) {
            throw new AppError('User not found', 404);
        }
        return user;
    }

    async delete(tenantId: string, id: string): Promise<void> {
        const deleted = await db('users').where({ id, tenant_id: tenantId }).del();
        if (!deleted) {
            throw new AppError('User not found', 404);
        }
    }

    /**
     * Get all sync-enabled users for a tenant (used by the sync engine).
     */
    async getSyncEnabledUsers(tenantId: string): Promise<User[]> {
        return db('users').where({ tenant_id: tenantId, sync_enabled: true });
    }
}

export const userService = new UserService();
