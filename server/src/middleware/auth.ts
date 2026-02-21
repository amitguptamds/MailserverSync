import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

/**
 * Middleware to validate Bearer token and extract user info.
 * In production, this would validate against WorkOS SSO or a JWT issuer.
 * For now, it extracts the token and decodes a simple JWT payload.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing or invalid Authorization header' });
        return;
    }

    const token = authHeader.substring(7);

    try {
        // TODO: Replace with actual JWT verification (WorkOS / custom issuer)
        // For development, we decode a base64-encoded JSON payload
        const payload = JSON.parse(Buffer.from(token.split('.')[1] || token, 'base64').toString());

        (req as any).user = {
            id: payload.sub || payload.userId,
            email: payload.email,
            tenantId: payload.tenantId,
            role: payload.role || 'user',
        };

        next();
    } catch (error: any) {
        logger.error('Auth token validation failed', { error: error.message });
        res.status(401).json({ error: 'Invalid token' });
    }
}

/**
 * Middleware to require super-admin role.
 */
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction): void {
    const user = (req as any).user;
    if (!user || user.role !== 'superadmin') {
        res.status(403).json({ error: 'Super admin access required' });
        return;
    }
    next();
}

/**
 * Middleware to require tenant-admin or super-admin role.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    const user = (req as any).user;
    if (!user || !['admin', 'superadmin'].includes(user.role)) {
        res.status(403).json({ error: 'Admin access required' });
        return;
    }
    next();
}
