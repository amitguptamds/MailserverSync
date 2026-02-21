import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('routing_rules', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');

        table.string('name').notNullable();
        table.text('description').nullable();
        table.enum('rule_type', ['alias_match', 'contact_match', 'domain_match', 'regex']).notNullable();

        // Rule definition
        table.string('pattern').notNullable(); // regex pattern or alias format
        table.enum('match_field', ['from', 'to', 'cc', 'any']).defaultTo('any');

        // Target entity mapping
        table.string('target_entity_type').nullable();
        table.string('target_entity_id').nullable();

        // Priority (lower = higher priority)
        table.integer('priority').defaultTo(100);
        table.boolean('enabled').defaultTo(true);

        table.timestamps(true, true);
    });

    await knex.raw('CREATE INDEX idx_routing_rules_tenant ON routing_rules(tenant_id)');
    await knex.raw('CREATE INDEX idx_routing_rules_enabled ON routing_rules(tenant_id, enabled)');
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('routing_rules');
}
