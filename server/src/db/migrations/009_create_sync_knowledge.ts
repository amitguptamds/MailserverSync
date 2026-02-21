import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('sync_knowledge', (table) => {
        table.uuid('id').primary().defaultTo(knex.fn.uuid());
        table.uuid('tenant_id').notNullable().references('id').inTable('tenants').onDelete('CASCADE');
        table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
        table.string('object_type', 20).notNullable(); // email, contact, event
        table.string('platform', 20).notNullable();    // microsoft, google
        table.string('folder_id', 255).notNullable().defaultTo('default');
        table.text('watermark').notNullable().defaultTo('');
        table.timestamp('last_synced_at').nullable();
        table.integer('items_synced').notNullable().defaultTo(0);
        table.integer('version').notNullable().defaultTo(1);
        table.timestamps(true, true);

        // Unique constraint: one knowledge record per (tenant, user, objectType, folder)
        table.unique(['tenant_id', 'user_id', 'object_type', 'folder_id']);
        table.index(['tenant_id', 'user_id']);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('sync_knowledge');
}
