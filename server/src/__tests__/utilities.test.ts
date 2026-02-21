/**
 * Unit tests for utility functions:
 * - crypto (encrypt/decrypt)
 * - idempotency (key generation)
 * - circuit breaker (state transitions)
 * - retry (exponential backoff)
 */

// =================== CRYPTO TESTS ===================
// We test the crypto module by importing it directly
import { encrypt, decrypt } from '../utils/crypto';
import { generateIdempotencyKey } from '../utils/idempotency';
import { CircuitBreaker } from '../utils/circuitBreaker';
import { withRetry } from '../utils/retry';

describe('Crypto - AES-256-GCM', () => {
    const originalEnv = process.env.ENCRYPTION_KEY;

    beforeAll(() => {
        // Set a valid 32-byte hex key for testing
        process.env.ENCRYPTION_KEY = 'a'.repeat(64);
    });

    afterAll(() => {
        process.env.ENCRYPTION_KEY = originalEnv;
    });

    it('should encrypt and decrypt a string correctly', () => {
        const plaintext = 'my-secret-password';
        const encrypted = encrypt(plaintext);
        expect(encrypted).not.toBe(plaintext);
        expect(encrypted).toContain(':'); // iv:encrypted:authTag format
        const decrypted = decrypt(encrypted);
        expect(decrypted).toBe(plaintext);
    });

    it('should produce different ciphertexts for the same plaintext', () => {
        const plaintext = 'repeat-me';
        const enc1 = encrypt(plaintext);
        const enc2 = encrypt(plaintext);
        expect(enc1).not.toBe(enc2); // Different IVs
    });

    it('should handle empty string', () => {
        const encrypted = encrypt('');
        const decrypted = decrypt(encrypted);
        expect(decrypted).toBe('');
    });

    it('should handle special characters', () => {
        const plaintext = '🔐 p@$$w0rd! "quotes" & <tags>';
        const encrypted = encrypt(plaintext);
        const decrypted = decrypt(encrypted);
        expect(decrypted).toBe(plaintext);
    });
});

// =================== IDEMPOTENCY TESTS ===================

describe('Idempotency Key Generation', () => {
    it('should produce consistent hash for same inputs', () => {
        const key1 = generateIdempotencyKey('tenant-1', 'user-1', 'email', 'msg-123');
        const key2 = generateIdempotencyKey('tenant-1', 'user-1', 'email', 'msg-123');
        expect(key1).toBe(key2);
    });

    it('should produce different hashes for different inputs', () => {
        const key1 = generateIdempotencyKey('tenant-1', 'user-1', 'email', 'msg-123');
        const key2 = generateIdempotencyKey('tenant-1', 'user-1', 'email', 'msg-456');
        expect(key1).not.toBe(key2);
    });

    it('should produce a hex string', () => {
        const key = generateIdempotencyKey('a', 'b', 'c');
        expect(key).toMatch(/^[0-9a-f]+$/);
    });
});

// =================== CIRCUIT BREAKER TESTS ===================

describe('Circuit Breaker', () => {
    it('should start in CLOSED state', () => {
        const cb = new CircuitBreaker('test', { failureThreshold: 3, resetTimeoutMs: 1000 });
        expect(cb.getState()).toBe('CLOSED');
    });

    it('should transition to OPEN after threshold failures', async () => {
        const cb = new CircuitBreaker('test-open', { failureThreshold: 3, resetTimeoutMs: 100 });

        for (let i = 0; i < 3; i++) {
            try {
                await cb.execute(() => Promise.reject(new Error('fail')));
            } catch { /* expected */ }
        }

        expect(cb.getState()).toBe('OPEN');
    });

    it('should reject calls immediately when OPEN', async () => {
        const cb = new CircuitBreaker('test-reject', { failureThreshold: 1, resetTimeoutMs: 100 });

        try {
            await cb.execute(() => Promise.reject(new Error('fail')));
        } catch { /* expected */ }

        expect(cb.getState()).toBe('OPEN');

        await expect(cb.execute(() => Promise.resolve('ok'))).rejects.toThrow('Circuit breaker');
    });

    it('should reset after successful call', async () => {
        const cb = new CircuitBreaker('test-reset', { failureThreshold: 3, resetTimeoutMs: 100 });
        const result = await cb.execute(() => Promise.resolve('success'));
        expect(result).toBe('success');
        expect(cb.getState()).toBe('CLOSED');
    });

    it('should transition to HALF_OPEN after reset timeout', async () => {
        const cb = new CircuitBreaker('test-half', { failureThreshold: 1, resetTimeoutMs: 50 });

        try {
            await cb.execute(() => Promise.reject(new Error('fail')));
        } catch { /* expected */ }

        expect(cb.getState()).toBe('OPEN');

        // Wait for reset timeout
        await new Promise((resolve) => setTimeout(resolve, 60));

        // getState doesn't check timeout — the execute method does
        // So we call execute with a successful fn to trigger HALF_OPEN transition
        const result = await cb.execute(() => Promise.resolve('recovered'));
        expect(result).toBe('recovered');
        expect(cb.getState()).toBe('CLOSED');
    });
});

// =================== RETRY TESTS ===================

describe('Retry with Exponential Backoff', () => {
    it('should succeed on first try', async () => {
        const result = await withRetry(() => Promise.resolve('ok'), { maxAttempts: 3 });
        expect(result).toBe('ok');
    });

    it('should retry and succeed on subsequent try', async () => {
        let attempts = 0;
        const result = await withRetry(
            () => {
                attempts++;
                if (attempts < 3) throw new Error('not yet');
                return Promise.resolve('finally');
            },
            { maxAttempts: 5, initialDelayMs: 10 }
        );
        expect(result).toBe('finally');
        expect(attempts).toBe(3);
    });

    it('should throw after max retries exceeded', async () => {
        await expect(
            withRetry(() => Promise.reject(new Error('always-fail')), {
                maxAttempts: 2,
                initialDelayMs: 10,
            })
        ).rejects.toThrow('always-fail');
    });

    it('should not retry non-retryable errors when filter is provided', async () => {
        let attempts = 0;
        await expect(
            withRetry(
                () => {
                    attempts++;
                    throw new Error('permanent');
                },
                {
                    maxAttempts: 5,
                    initialDelayMs: 10,
                    retryableErrors: (err) => !err.message.includes('permanent'),
                }
            )
        ).rejects.toThrow('permanent');
        expect(attempts).toBe(1);
    });
});
