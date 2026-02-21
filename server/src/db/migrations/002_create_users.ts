import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('users', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.string('email').notNullable();
        table.string('display_name').nullable();
        table.enum('role', ['superadmin', 'admin', 'user']).defaultTo('user');
        table.boolean('sync_enabled').defaultTo(true);

        // Exchange-specific
        table.string('exchange_mailbox_address').nullable();
        table.boolean('exchange_delegate_granted').defaultTo(false);

        // Google-specific
        table.string('google_user_email').nullable();
        table.boolean('google_delegation_active').defaultTo(false);

        // Sync folders to monitor
        table.jsonb('monitored_folders').defaultTo('["Inbox", "SentItems"]');

        table.timestamps(true, true);
        table.unique(['tenant_id', 'email']);
    });

    // Index for tenant-scoped queries
    await knex.raw('CREATE INDEX idx_users_tenant_id ON users(tenant_id)');
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('users');
}
