import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    // Enable UUID extension
    await knex.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    await knex.schema.createTable('tenants', (table) => {
        table.uuid('id').primary().defaultTo(knex.raw('uuid_generate_v4()'));
        table.string('name').notNullable();
        table.string('slug').notNullable().unique();
        table.enum('status', ['active', 'inactive', 'suspended']).defaultTo('active');

        // CRM Configuration (generic, customer-specific)
        table.string('crm_api_url').nullable();
        table.string('crm_api_key_encrypted').nullable();
        table.jsonb('crm_config').nullable().defaultTo('{}');

        // Sync Configuration
        table.enum('mail_platform', ['exchange', 'google', 'both']).nullable();
        table.integer('sync_interval_seconds').defaultTo(300); // default 5 min
        table.boolean('sync_enabled').defaultTo(false);

        // Classification API Configuration (per object type)
        table.string('email_classification_api_url').nullable();
        table.string('email_classification_api_key_encrypted').nullable();
        table.integer('email_classification_timeout_ms').defaultTo(5000);
        table.enum('email_classification_fallback', ['process', 'skip']).defaultTo('skip');

        table.string('contact_classification_api_url').nullable();
        table.string('contact_classification_api_key_encrypted').nullable();
        table.integer('contact_classification_timeout_ms').defaultTo(5000);
        table.enum('contact_classification_fallback', ['process', 'skip']).defaultTo('skip');

        table.string('event_classification_api_url').nullable();
        table.string('event_classification_api_key_encrypted').nullable();
        table.integer('event_classification_timeout_ms').defaultTo(5000);
        table.enum('event_classification_fallback', ['process', 'skip']).defaultTo('skip');

        // Metadata
        table.jsonb('settings').nullable().defaultTo('{}');
        table.timestamps(true, true);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('tenants');
}
