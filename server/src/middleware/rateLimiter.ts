import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

/**
 * Per-tenant rate limiter using a simple in-memory token bucket.
 * In production, replace with Redis-based rate limiting for distributed deployments.
 */
const buckets: Map<string, { tokens: number; lastRefill: number }> = new Map();

const DEFAULT_MAX_TOKENS = 100;
const DEFAULT_REFILL_RATE = 10; // tokens per second
const DEFAULT_REFILL_INTERVAL = 1000; // ms

export function rateLimiter(
    maxTokens: number = DEFAULT_MAX_TOKENS,
    refillRate: number = DEFAULT_REFILL_RATE
) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const tenantId = (req as any).tenantId || 'global';
        const now = Date.now();

        let bucket = buckets.get(tenantId);
        if (!bucket) {
            bucket = { tokens: maxTokens, lastRefill: now };
            buckets.set(tenantId, bucket);
        }

        // Refill tokens
        const elapsed = now - bucket.lastRefill;
        const tokensToAdd = Math.floor(elapsed / DEFAULT_REFILL_INTERVAL) * refillRate;
        if (tokensToAdd > 0) {
            bucket.tokens = Math.min(maxTokens, bucket.tokens + tokensToAdd);
            bucket.lastRefill = now;
        }

        if (bucket.tokens > 0) {
            bucket.tokens--;
            next();
        } else {
            logger.warn(`Rate limit exceeded for tenant: ${tenantId}`);
            res.status(429).json({ error: 'Too many requests. Please try again later.' });
        }
    };
}
