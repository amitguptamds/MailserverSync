import crypto from 'crypto';

/**
 * Generate an idempotency key for deduplication.
 * Uses a combination of tenant, user, object type, and a unique identifier from the source.
 */
export function generateIdempotencyKey(
    tenantId: string,
    userId: string,
    objectType: string,
    sourceId: string
): string {
    const raw = `${tenantId}:${userId}:${objectType}:${sourceId}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
}
