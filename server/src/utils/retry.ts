import { logger } from './logger';

interface RetryOptions {
    maxAttempts?: number;
    initialDelayMs?: number;
    maxDelayMs?: number;
    backoffMultiplier?: number;
    retryableErrors?: (error: any) => boolean;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
    maxAttempts: 3,
    initialDelayMs: 1000,
    maxDelayMs: 30000,
    backoffMultiplier: 2,
    retryableErrors: () => true,
};

/**
 * Execute a function with exponential backoff retry.
 */
export async function withRetry<T>(
    fn: () => Promise<T>,
    options?: RetryOptions
): Promise<T> {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    let lastError: any;

    for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
        try {
            return await fn();
        } catch (error: any) {
            lastError = error;

            if (attempt === opts.maxAttempts || !opts.retryableErrors(error)) {
                throw error;
            }

            const delay = Math.min(
                opts.initialDelayMs * Math.pow(opts.backoffMultiplier, attempt - 1),
                opts.maxDelayMs
            );
            const jitter = delay * (0.5 + Math.random() * 0.5);

            logger.warn(`Retry attempt ${attempt}/${opts.maxAttempts} after ${Math.round(jitter)}ms`, {
                error: error.message,
            });

            await new Promise((resolve) => setTimeout(resolve, jitter));
        }
    }

    throw lastError;
}
