import { env } from '../config/env';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVELS: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
};

const currentLevel = LOG_LEVELS[env.LOG_LEVEL as LogLevel] ?? LOG_LEVELS.info;

function formatMessage(level: LogLevel, message: string, meta?: Record<string, any>): string {
    const timestamp = new Date().toISOString();
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
}

export const logger = {
    debug(message: string, meta?: Record<string, any>) {
        if (currentLevel <= LOG_LEVELS.debug) {
            console.debug(formatMessage('debug', message, meta));
        }
    },
    info(message: string, meta?: Record<string, any>) {
        if (currentLevel <= LOG_LEVELS.info) {
            console.info(formatMessage('info', message, meta));
        }
    },
    warn(message: string, meta?: Record<string, any>) {
        if (currentLevel <= LOG_LEVELS.warn) {
            console.warn(formatMessage('warn', message, meta));
        }
    },
    error(message: string, meta?: Record<string, any>) {
        if (currentLevel <= LOG_LEVELS.error) {
            console.error(formatMessage('error', message, meta));
        }
    },
};
