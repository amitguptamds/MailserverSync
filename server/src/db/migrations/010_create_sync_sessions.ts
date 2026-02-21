import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('sync_sessions', (table) => {
        table.uuid('id').primary().defaultTo(knex.fn.uuid());
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('object_type', 20).notNullable();
        table.string('platform', 20).notNullable();
        table.timestamp('started_at').notNullable();
        table.timestamp('completed_at').nullable();
        table.string('status', 20).notNullable().defaultTo('running'); // running, completed, failed, partial
        table.text('watermark_before').notNullable().defaultTo('');
        table.text('watermark_after').nullable();

        // Metrics
        table.integer('items_processed').notNullable().defaultTo(0);
        table.integer('items_synced').notNullable().defaultTo(0);
        table.integer('items_skipped').notNullable().defaultTo(0);
        table.integer('items_failed').notNullable().defaultTo(0);
        table.jsonb('errors').defaultTo('[]');

        table.timestamps(true, true);

        table.index(['tenant_id', 'started_at']);
        table.index(['tenant_id', 'user_id', 'status']);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('sync_sessions');
}
