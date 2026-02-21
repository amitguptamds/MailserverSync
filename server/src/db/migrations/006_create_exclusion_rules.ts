import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('exclusion_rules', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').nullable().references('id').inTable('users').onDelete('CASCADE');

        // Scope: tenant-wide (user_id null) or per-user
        table.enum('scope', ['tenant', 'user']).notNullable().defaultTo('user');
        table.enum('object_type', ['email', 'contact', 'event', 'all']).defaultTo('all');

        // Rule type
        table.enum('rule_type', ['address', 'domain', 'subject_keyword', 'category', 'label']).notNullable();
        table.string('pattern').notNullable();
        table.boolean('enabled').defaultTo(true);

        table.timestamps(true, true);
    });

    await knex.raw('CREATE INDEX idx_exclusion_rules_tenant ON exclusion_rules(tenant_id)');
    await knex.raw('CREATE INDEX idx_exclusion_rules_user ON exclusion_rules(user_id)');
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('exclusion_rules');
}
