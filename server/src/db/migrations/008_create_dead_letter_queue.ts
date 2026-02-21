import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('dead_letter_queue', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');

        table.enum('object_type', ['email', 'contact', 'event']).notNullable();
        table.enum('source_system', ['exchange', 'google']).notNullable();
        table.string('source_item_id').notNullable();

        // The original item payload
        table.jsonb('item_payload').notNullable();

        // Error details
        table.text('error_message').notNullable();
        table.text('error_stack').nullable();
        table.integer('retry_count').defaultTo(0);
        table.integer('max_retries').defaultTo(3);

        // Status
        table.enum('status', ['pending', 'retrying', 'resolved', 'abandoned']).defaultTo('pending');
        table.timestamp('last_retry_at').nullable();
        table.timestamp('resolved_at').nullable();

        table.timestamps(true, true);
    });

    await knex.raw('CREATE INDEX idx_dlq_tenant ON dead_letter_queue(tenant_id)');
    await knex.raw('CREATE INDEX idx_dlq_status ON dead_letter_queue(status)');
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('dead_letter_queue');
}
