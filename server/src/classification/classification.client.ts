/**
 * Classification HTTP Client — calls external classification APIs.
 * Includes circuit breaker and retry logic.
 */

import { IClassificationClient, ClassificationApiRequest, ClassificationApiResponse } from '../core/interfaces/classification.interface';
import { CircuitBreaker } from '../utils/circuitBreaker';
import { withRetry } from '../utils/retry';
import { logger } from '../utils/logger';

export class ClassificationClient implements IClassificationClient {
    private circuitBreakers: Map<string, CircuitBreaker> = new Map();

    async classify(
        apiUrl: string,
        apiAuth: string,
        request: ClassificationApiRequest
    ): Promise<ClassificationApiResponse> {
        // Get or create circuit breaker per API URL
        let cb = this.circuitBreakers.get(apiUrl);
        if (!cb) {
            cb = new CircuitBreaker(`classification:${apiUrl}`, {
                failureThreshold: 5,
                resetTimeoutMs: 60000,
            });
            this.circuitBreakers.set(apiUrl, cb);
        }

        return cb.execute(() =>
            withRetry(
                () => this.callApi(apiUrl, apiAuth, request),
                { maxAttempts: 3, initialDelayMs: 500 }
            )
        );
    }

    private async callApi(
        apiUrl: string,
        apiAuth: string,
        request: ClassificationApiRequest
    ): Promise<ClassificationApiResponse> {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);

        try {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(apiAuth ? { Authorization: apiAuth } : {}),
                },
                body: JSON.stringify(request),
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`Classification API returned ${response.status}`);
            }

            return await response.json() as ClassificationApiResponse;
        } catch (err: any) {
            if (err.name === 'AbortError') {
                throw new Error('Classification API timed out after 10s');
            }
            throw err;
        } finally {
            clearTimeout(timeout);
        }
    }
}
