import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('user_auth_credentials', (table) => {
        table.uuid('id').primary().defaultTo(knex.fn.uuid());
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('platform', 20).notNullable();     // microsoft, google
        table.string('auth_mode', 30).notNullable();     // individual_oauth, secretary_user, domain_delegation

        // Individual OAuth tokens (encrypted)
        table.text('access_token_encrypted').nullable();
        table.text('refresh_token_encrypted').nullable();
        table.timestamp('token_expires_at').nullable();
        table.text('scopes').nullable();

        // OAuth app config (can also be at tenant level)
        table.string('oauth_client_id').nullable();
        table.text('oauth_client_secret_encrypted').nullable();
        table.text('oauth_redirect_uri').nullable();

        // Secretary user
        table.string('secretary_email').nullable();
        table.text('secretary_password_encrypted').nullable();
        table.string('impersonate_email').nullable();

        // Domain-wide delegation
        table.text('service_account_key_encrypted').nullable();
        table.string('azure_client_id').nullable();
        table.text('azure_client_secret_encrypted').nullable();
        table.string('azure_tenant_id').nullable();
        table.string('tenant_domain').nullable();
        table.boolean('admin_consent_granted').defaultTo(false);

        // Status
        table.string('status', 20).defaultTo('active');  // active, expired, revoked
        table.timestamp('last_used_at').nullable();
        table.timestamps(true, true);

        // One credential per (tenant, user, platform)
        table.unique(['tenant_id', 'user_id', 'platform']);
        table.index(['tenant_id', 'auth_mode']);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('user_auth_credentials');
}
