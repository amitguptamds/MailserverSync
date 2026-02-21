import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('sync_logs', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');

        table.enum('object_type', ['email', 'contact', 'event']).notNullable();
        table.enum('source_system', ['exchange', 'google']).notNullable();

        // The source item identifier (e.g., EWS ItemId, Gmail messageId)
        table.string('source_item_id').nullable();
        table.string('idempotency_key').nullable();

        // Classification result
        table.enum('classification_action', ['process', 'skip']).nullable();
        table.jsonb('classification_response').nullable();

        // Workflow execution log
        table.jsonb('workflows_executed').nullable();

        // CRM logging result
        table.boolean('synced_to_crm').defaultTo(false);
        table.string('crm_entity_id').nullable();
        table.string('crm_entity_type').nullable();

        // Source modification result
        table.boolean('source_modified').defaultTo(false);
        table.jsonb('source_modifications').nullable();

        // Status
        table.enum('status', ['success', 'failed', 'skipped', 'partial']).notNullable();
        table.text('error_message').nullable();
        table.integer('retry_count').defaultTo(0);

        // Timing
        table.integer('duration_ms').nullable();
        table.timestamp('started_at').notNullable().defaultTo(knex.fn.now());
        table.timestamp('completed_at').nullable();

        table.timestamps(true, true);
    });

    await knex.raw('CREATE INDEX idx_sync_logs_tenant ON sync_logs(tenant_id)');
    await knex.raw('CREATE INDEX idx_sync_logs_user ON sync_logs(user_id)');
    await knex.raw('CREATE INDEX idx_sync_logs_status ON sync_logs(status)');
    await knex.raw('CREATE INDEX idx_sync_logs_created ON sync_logs(created_at DESC)');
    await knex.raw('CREATE INDEX idx_sync_logs_idempotency ON sync_logs(idempotency_key)');
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('sync_logs');
}
