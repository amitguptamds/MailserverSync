import { logger } from '../../utils/logger';
import { withRetry } from '../../utils/retry';
import { CircuitBreaker } from '../../utils/circuitBreaker';
import {
    ClassificationRequest,
    ClassificationResponse,
    ClassificationConfig,
    ObjectType,
} from './classification.types';

/**
 * Classification API client.
 * Calls the external classification API for a given object type and returns
 * workflow instructions that the sync engine should execute.
 */
export class ClassificationClient {
    private circuitBreakers: Map<string, CircuitBreaker> = new Map();

    /**
     * Classify an object by calling the tenant's configured Classification API.
     */
    async classify(
        config: ClassificationConfig,
        request: ClassificationRequest
    ): Promise<ClassificationResponse> {
        const breakerKey = `${request.tenantId}:${request.objectType}`;

        if (!this.circuitBreakers.has(breakerKey)) {
            this.circuitBreakers.set(
                breakerKey,
                new CircuitBreaker(`classification-${breakerKey}`, {
                    failureThreshold: 5,
                    resetTimeoutMs: 60000,
                })
            );
        }

        const breaker = this.circuitBreakers.get(breakerKey)!;

        try {
            return await breaker.execute(() =>
                withRetry(() => this.callApi(config, request), {
                    maxAttempts: 2,
                    initialDelayMs: 500,
                    retryableErrors: (err) => {
                        const status = err?.status || err?.statusCode;
                        return status === 429 || status === 503 || status >= 500;
                    },
                })
            );
        } catch (error: any) {
            logger.warn(
                `Classification API failed for ${request.objectType}, using fallback: ${config.fallbackAction}`,
                { tenantId: request.tenantId, error: error.message }
            );

            return {
                action: config.fallbackAction,
                reason: `Classification API unavailable: ${error.message}. Using fallback.`,
            };
        }
    }

    private async callApi(
        config: ClassificationConfig,
        request: ClassificationRequest
    ): Promise<ClassificationResponse> {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

        try {
            const response = await fetch(config.apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${config.apiKey}`,
                },
                body: JSON.stringify(request),
                signal: controller.signal,
            });

            if (!response.ok) {
                const errorBody = await response.text();
                const error: any = new Error(`Classification API returned ${response.status}: ${errorBody}`);
                error.status = response.status;
                throw error;
            }

            const result = (await response.json()) as ClassificationResponse;

            logger.debug(`Classification result for ${request.objectType}`, {
                tenantId: request.tenantId,
                action: result.action,
                hasWorkflows: !!result.workflows,
            });

            return result;
        } finally {
            clearTimeout(timeout);
        }
    }
}

export const classificationClient = new ClassificationClient();
