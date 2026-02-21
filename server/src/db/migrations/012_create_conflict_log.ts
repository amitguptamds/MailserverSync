import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('conflict_log', (table) => {
        table.uuid('id').primary().defaultTo(knex.fn.uuid());
        table.uuid('session_id').notNullable().references('id').inTable('sync_sessions').onDelete('CASCADE');
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('item_id', 500).notNullable();
        table.string('object_type', 20).notNullable();
        table.jsonb('source_version').nullable();
        table.jsonb('destination_version').nullable();
        table.string('policy', 20).notNullable();      // source_wins, destination_wins, latest_wins, manual
        table.string('resolution', 20).nullable();      // applied, skipped, manual_pending
        table.timestamp('resolved_at').nullable();
        table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());

        table.index(['tenant_id', 'created_at']);
        table.index(['tenant_id', 'resolution']);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('conflict_log');
}
