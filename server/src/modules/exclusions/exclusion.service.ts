import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';

export interface ExclusionRule {
    id: string;
    tenant_id: string;
    user_id: string | null;
    scope: 'tenant' | 'user';
    object_type: 'email' | 'contact' | 'event' | 'all';
    rule_type: 'address' | 'domain' | 'subject_keyword' | 'category' | 'label';
    pattern: string;
    enabled: boolean;
}

export interface CreateExclusionInput {
    user_id?: string;
    scope?: 'tenant' | 'user';
    object_type?: 'email' | 'contact' | 'event' | 'all';
    rule_type: 'address' | 'domain' | 'subject_keyword' | 'category' | 'label';
    pattern: string;
}

export class ExclusionService {
    // ================= CRUD =================

    async list(tenantId: string, userId?: string): Promise<ExclusionRule[]> {
        let query = db('exclusion_rules').where({ tenant_id: tenantId });
        if (userId) {
            // Return tenant-wide + user-specific rules
            query = query.where(function () {
                this.where({ user_id: userId }).orWhereNull('user_id');
            });
        }
        return query.orderBy('created_at', 'desc');
    }

    async getById(tenantId: string, id: string): Promise<ExclusionRule> {
        const rule = await db('exclusion_rules').where({ id, tenant_id: tenantId }).first();
        if (!rule) throw new AppError('Exclusion rule not found', 404);
        return rule;
    }

    async create(tenantId: string, input: CreateExclusionInput): Promise<ExclusionRule> {
        const [rule] = await db('exclusion_rules')
            .insert({
                tenant_id: tenantId,
                user_id: input.user_id || null,
                scope: input.user_id ? 'user' : (input.scope || 'tenant'),
                object_type: input.object_type || 'all',
                rule_type: input.rule_type,
                pattern: input.pattern,
            })
            .returning('*');
        return rule;
    }

    async update(tenantId: string, id: string, input: Partial<CreateExclusionInput> & { enabled?: boolean }): Promise<ExclusionRule> {
        const data: any = { updated_at: db.fn.now() };
        for (const f of ['user_id', 'scope', 'object_type', 'rule_type', 'pattern', 'enabled']) {
            if ((input as any)[f] !== undefined) data[f] = (input as any)[f];
        }
        const [rule] = await db('exclusion_rules').where({ id, tenant_id: tenantId }).update(data).returning('*');
        if (!rule) throw new AppError('Exclusion rule not found', 404);
        return rule;
    }

    async delete(tenantId: string, id: string): Promise<void> {
        const deleted = await db('exclusion_rules').where({ id, tenant_id: tenantId }).del();
        if (!deleted) throw new AppError('Exclusion rule not found', 404);
    }

    // ================= Evaluation Engine =================

    /**
     * Check if an object should be excluded from sync.
     * Evaluates both tenant-wide and user-specific exclusion rules.
     */
    async shouldExclude(
        tenantId: string,
        userId: string,
        objectType: 'email' | 'contact' | 'event',
        objectData: {
            from?: string;
            to?: string[];
            subject?: string;
            categories?: string[];
            labels?: string[];
            emailAddresses?: string[];
            domains?: string[];
        }
    ): Promise<{ excluded: boolean; reason?: string; ruleId?: string }> {
        const rules = await db('exclusion_rules')
            .where({ tenant_id: tenantId, enabled: true })
            .where(function () {
                this.whereNull('user_id').orWhere({ user_id: userId });
            })
            .where(function () {
                this.where({ object_type: 'all' }).orWhere({ object_type: objectType });
            });

        for (const rule of rules) {
            if (this.matchExclusion(rule, objectData)) {
                logger.debug(`Exclusion match: rule "${rule.rule_type}:${rule.pattern}"`, {
                    tenantId, userId, objectType, ruleId: rule.id,
                });
                return {
                    excluded: true,
                    reason: `Excluded by ${rule.scope} ${rule.rule_type} rule: ${rule.pattern}`,
                    ruleId: rule.id,
                };
            }
        }

        return { excluded: false };
    }

    private matchExclusion(rule: ExclusionRule, data: any): boolean {
        const pattern = rule.pattern.toLowerCase().trim();

        switch (rule.rule_type) {
            case 'address': {
                const addresses = [data.from, ...(data.to || []), ...(data.emailAddresses || [])].filter(Boolean);
                return addresses.some((a: string) => a.toLowerCase().trim() === pattern);
            }

            case 'domain': {
                const allAddresses = [data.from, ...(data.to || []), ...(data.emailAddresses || [])].filter(Boolean);
                const domains = allAddresses.map((a: string) => a.split('@')[1]?.toLowerCase().trim());
                return domains.includes(pattern) || (data.domains || []).some((d: string) => d.toLowerCase() === pattern);
            }

            case 'subject_keyword': {
                const subject = (data.subject || '').toLowerCase();
                return subject.includes(pattern);
            }

            case 'category': {
                const categories = (data.categories || []).map((c: string) => c.toLowerCase());
                return categories.includes(pattern);
            }

            case 'label': {
                const labels = (data.labels || []).map((l: string) => l.toLowerCase());
                return labels.includes(pattern);
            }

            default:
                return false;
        }
    }
}

export const exclusionService = new ExclusionService();
