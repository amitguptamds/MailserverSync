import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('sync_state', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');

        // Object type being synced
        table.enum('object_type', ['email', 'contact', 'event']).notNullable();

        // Folder / Source identification
        table.string('folder_name').nullable(); // e.g., 'Inbox', 'SentItems', 'Calendar'

        // Exchange checkpoint (SyncState from EWS SyncFolderItems)
        table.text('ews_sync_state').nullable();

        // Google checkpoint
        table.string('gmail_history_id').nullable();
        table.string('google_sync_token').nullable();

        // Generic checkpoint for future connectors
        table.text('checkpoint_data').nullable();

        // Tracking
        table.timestamp('last_sync_at').nullable();
        table.integer('items_synced_total').defaultTo(0);
        table.enum('status', ['idle', 'running', 'error', 'disabled']).defaultTo('idle');
        table.text('last_error').nullable();

        table.timestamps(true, true);
        table.unique(['tenant_id', 'user_id', 'object_type', 'folder_name']);
    });

    await knex.raw('CREATE INDEX idx_sync_state_tenant ON sync_state(tenant_id)');
    await knex.raw('CREATE INDEX idx_sync_state_user ON sync_state(user_id)');
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('sync_state');
}
