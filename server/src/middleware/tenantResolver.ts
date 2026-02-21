import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

/**
 * Middleware to resolve tenant_id from the authenticated user's token.
 * Attaches tenantId to the request for downstream scoping.
 */
export function tenantResolver(req: Request, res: Response, next: NextFunction): void {
    const user = (req as any).user;

    if (!user) {
        res.status(401).json({ error: 'Authentication required for tenant resolution' });
        return;
    }

    // Super admins can specify a tenant via query param or header for cross-tenant ops
    if (user.role === 'superadmin') {
        const overrideTenantId = req.headers['x-tenant-id'] as string || req.query.tenantId as string;
        if (overrideTenantId) {
            (req as any).tenantId = overrideTenantId;
            logger.debug(`Super admin tenant override: ${overrideTenantId}`);
            next();
            return;
        }
    }

    if (!user.tenantId) {
        res.status(400).json({ error: 'No tenant associated with this user' });
        return;
    }

    (req as any).tenantId = user.tenantId;
    next();
}
