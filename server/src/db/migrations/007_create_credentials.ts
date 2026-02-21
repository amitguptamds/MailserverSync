import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('tenant_credentials', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');

        table.enum('platform', ['exchange', 'google']).notNullable();
        table.enum('auth_method', ['ntlm', 'oauth2', 'service_account']).notNullable();

        // Exchange: Secretary User credentials (encrypted)
        table.string('exchange_username_encrypted').nullable();
        table.string('exchange_password_encrypted').nullable();
        table.string('exchange_ews_url').nullable();
        table.string('exchange_domain').nullable();

        // Exchange OAuth2 (M365)
        table.string('exchange_client_id').nullable();
        table.string('exchange_client_secret_encrypted').nullable();
        table.string('exchange_tenant_id').nullable();

        // Google: Service account key (encrypted JSON)
        table.text('google_service_account_key_encrypted').nullable();
        table.string('google_domain').nullable();
        table.jsonb('google_scopes').nullable().defaultTo('["https://www.googleapis.com/auth/gmail.readonly","https://www.googleapis.com/auth/calendar.readonly","https://www.googleapis.com/auth/contacts.readonly"]');

        table.boolean('validated').defaultTo(false);
        table.timestamp('last_validated_at').nullable();
        table.text('validation_error').nullable();

        table.timestamps(true, true);
        table.unique(['tenant_id', 'platform']);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('tenant_credentials');
}
