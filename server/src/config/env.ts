import dotenv from 'dotenv';
dotenv.config();

export const env = {
    // Server
    PORT: parseInt(process.env.PORT || '4000', 10),
    NODE_ENV: process.env.NODE_ENV || 'development',

    // Database
    DB_HOST: process.env.DB_HOST || 'localhost',
    DB_PORT: parseInt(process.env.DB_PORT || '5432', 10),
    DB_NAME: process.env.DB_NAME || 'mailserversync',
    DB_USER: process.env.DB_USER || 'postgres',
    DB_PASSWORD: process.env.DB_PASSWORD || '',

    // Redis (for BullMQ)
    REDIS_HOST: process.env.REDIS_HOST || 'localhost',
    REDIS_PORT: parseInt(process.env.REDIS_PORT || '6379', 10),
    REDIS_PASSWORD: process.env.REDIS_PASSWORD || '',

    // Encryption
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || 'change-me-32-character-secret!!',

    // JWT / Auth
    JWT_SECRET: process.env.JWT_SECRET || 'change-me-jwt-secret',

    // Logging
    LOG_LEVEL: process.env.LOG_LEVEL || 'info',
};
