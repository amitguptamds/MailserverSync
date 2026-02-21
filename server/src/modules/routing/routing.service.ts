import { db } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { logger } from '../../utils/logger';

export interface RoutingRule {
    id: string;
    tenant_id: string;
    name: string;
    description: string | null;
    rule_type: 'alias_match' | 'contact_match' | 'domain_match' | 'regex';
    pattern: string;
    match_field: 'from' | 'to' | 'cc' | 'any';
    target_entity_type: string | null;
    target_entity_id: string | null;
    priority: number;
    enabled: boolean;
}

export interface CreateRoutingRuleInput {
    name: string;
    description?: string;
    rule_type: 'alias_match' | 'contact_match' | 'domain_match' | 'regex';
    pattern: string;
    match_field?: 'from' | 'to' | 'cc' | 'any';
    target_entity_type?: string;
    target_entity_id?: string;
    priority?: number;
}

export interface RoutingMatch {
    ruleId: string;
    ruleName: string;
    ruleType: string;
    matchedOn: string; // the email address that matched
    targetEntityType: string | null;
    targetEntityId: string | null;
}

export class RoutingService {
    // ================= CRUD =================

    async list(tenantId: string): Promise<RoutingRule[]> {
        return db('routing_rules')
            .where({ tenant_id: tenantId })
            .orderBy('priority', 'asc');
    }

    async getById(tenantId: string, id: string): Promise<RoutingRule> {
        const rule = await db('routing_rules').where({ id, tenant_id: tenantId }).first();
        if (!rule) throw new AppError('Routing rule not found', 404);
        return rule;
    }

    async create(tenantId: string, input: CreateRoutingRuleInput): Promise<RoutingRule> {
        const [rule] = await db('routing_rules')
            .insert({
                tenant_id: tenantId,
                name: input.name,
                description: input.description,
                rule_type: input.rule_type,
                pattern: input.pattern,
                match_field: input.match_field || 'any',
                target_entity_type: input.target_entity_type,
                target_entity_id: input.target_entity_id,
                priority: input.priority || 100,
            })
            .returning('*');
        return rule;
    }

    async update(tenantId: string, id: string, input: Partial<CreateRoutingRuleInput> & { enabled?: boolean }): Promise<RoutingRule> {
        const data: any = { updated_at: db.fn.now() };
        const fields = ['name', 'description', 'rule_type', 'pattern', 'match_field', 'target_entity_type', 'target_entity_id', 'priority', 'enabled'];
        for (const f of fields) {
            if ((input as any)[f] !== undefined) data[f] = (input as any)[f];
        }
        const [rule] = await db('routing_rules').where({ id, tenant_id: tenantId }).update(data).returning('*');
        if (!rule) throw new AppError('Routing rule not found', 404);
        return rule;
    }

    async delete(tenantId: string, id: string): Promise<void> {
        const deleted = await db('routing_rules').where({ id, tenant_id: tenantId }).del();
        if (!deleted) throw new AppError('Routing rule not found', 404);
    }

    // ================= Matching Engine =================

    /**
     * Evaluate all routing rules for a set of email addresses.
     * Returns the first matching rule (by priority) or null.
     */
    async evaluate(
        tenantId: string,
        addresses: { from: string; to: string[]; cc: string[] }
    ): Promise<RoutingMatch | null> {
        const rules = await db('routing_rules')
            .where({ tenant_id: tenantId, enabled: true })
            .orderBy('priority', 'asc');

        for (const rule of rules) {
            const match = this.matchRule(rule, addresses);
            if (match) {
                logger.debug(`Routing match found: rule "${rule.name}"`, {
                    tenantId,
                    ruleId: rule.id,
                    matchedOn: match,
                });
                return {
                    ruleId: rule.id,
                    ruleName: rule.name,
                    ruleType: rule.rule_type,
                    matchedOn: match,
                    targetEntityType: rule.target_entity_type,
                    targetEntityId: rule.target_entity_id,
                };
            }
        }

        return null;
    }

    private matchRule(
        rule: RoutingRule,
        addresses: { from: string; to: string[]; cc: string[] }
    ): string | null {
        const candidateAddresses = this.getCandidateAddresses(rule.match_field, addresses);

        for (const addr of candidateAddresses) {
            if (this.testPattern(rule.rule_type, rule.pattern, addr)) {
                return addr;
            }
        }

        return null;
    }

    private getCandidateAddresses(
        matchField: string,
        addresses: { from: string; to: string[]; cc: string[] }
    ): string[] {
        switch (matchField) {
            case 'from': return [addresses.from].filter(Boolean);
            case 'to': return addresses.to;
            case 'cc': return addresses.cc;
            case 'any':
            default:
                return [addresses.from, ...addresses.to, ...addresses.cc].filter(Boolean);
        }
    }

    private testPattern(ruleType: string, pattern: string, email: string): boolean {
        const normalizedEmail = email.toLowerCase().trim();
        const normalizedPattern = pattern.toLowerCase().trim();

        switch (ruleType) {
            case 'alias_match':
                // Match by alias prefix (before the +) e.g., user+crm@domain → user@domain matches
                const aliasBase = normalizedEmail.replace(/\+.*@/, '@');
                return aliasBase === normalizedPattern || normalizedEmail === normalizedPattern;

            case 'contact_match':
                // Exact email match
                return normalizedEmail === normalizedPattern;

            case 'domain_match':
                // Match by domain
                const domain = normalizedEmail.split('@')[1] || '';
                return domain === normalizedPattern;

            case 'regex':
                try {
                    return new RegExp(pattern, 'i').test(email);
                } catch {
                    logger.warn(`Invalid regex pattern: ${pattern}`);
                    return false;
                }

            default:
                return false;
        }
    }
}

export const routingService = new RoutingService();
