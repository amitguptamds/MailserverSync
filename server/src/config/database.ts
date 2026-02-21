import knex, { Knex } from 'knex';
import { env } from './env';

const knexConfig: Knex.Config = {
    client: 'pg',
    connection: {
        host: env.DB_HOST,
        port: env.DB_PORT,
        database: env.DB_NAME,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
    },
    pool: {
        min: 2,
        max: 10,
    },
    migrations: {
        directory: '../db/migrations',
        extension: 'ts',
    },
};

export const db = knex(knexConfig);

export default knexConfig;
