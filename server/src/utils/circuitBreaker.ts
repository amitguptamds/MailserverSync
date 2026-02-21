import { logger } from './logger';

export enum CircuitState {
    CLOSED = 'CLOSED',
    OPEN = 'OPEN',
    HALF_OPEN = 'HALF_OPEN',
}

interface CircuitBreakerOptions {
    failureThreshold?: number;
    resetTimeoutMs?: number;
    halfOpenMaxAttempts?: number;
}

/**
 * Circuit Breaker implementation for protecting against cascading failures.
 */
export class CircuitBreaker {
    private state: CircuitState = CircuitState.CLOSED;
    private failureCount = 0;
    private lastFailureTime = 0;
    private halfOpenAttempts = 0;

    private readonly failureThreshold: number;
    private readonly resetTimeoutMs: number;
    private readonly halfOpenMaxAttempts: number;
    private readonly name: string;

    constructor(name: string, options?: CircuitBreakerOptions) {
        this.name = name;
        this.failureThreshold = options?.failureThreshold ?? 5;
        this.resetTimeoutMs = options?.resetTimeoutMs ?? 60000;
        this.halfOpenMaxAttempts = options?.halfOpenMaxAttempts ?? 1;
    }

    async execute<T>(fn: () => Promise<T>): Promise<T> {
        if (this.state === CircuitState.OPEN) {
            if (Date.now() - this.lastFailureTime >= this.resetTimeoutMs) {
                this.state = CircuitState.HALF_OPEN;
                this.halfOpenAttempts = 0;
                logger.info(`Circuit breaker [${this.name}] transitioning to HALF_OPEN`);
            } else {
                throw new Error(`Circuit breaker [${this.name}] is OPEN. Request rejected.`);
            }
        }

        try {
            const result = await fn();
            this.onSuccess();
            return result;
        } catch (error) {
            this.onFailure();
            throw error;
        }
    }

    private onSuccess() {
        if (this.state === CircuitState.HALF_OPEN) {
            logger.info(`Circuit breaker [${this.name}] recovered. Transitioning to CLOSED.`);
        }
        this.failureCount = 0;
        this.state = CircuitState.CLOSED;
    }

    private onFailure() {
        this.failureCount++;
        this.lastFailureTime = Date.now();

        if (this.state === CircuitState.HALF_OPEN) {
            this.halfOpenAttempts++;
            if (this.halfOpenAttempts >= this.halfOpenMaxAttempts) {
                this.state = CircuitState.OPEN;
                logger.warn(`Circuit breaker [${this.name}] re-opened after half-open failure.`);
            }
        } else if (this.failureCount >= this.failureThreshold) {
            this.state = CircuitState.OPEN;
            logger.warn(`Circuit breaker [${this.name}] OPENED after ${this.failureCount} failures.`);
        }
    }

    getState(): CircuitState {
        return this.state;
    }
}
