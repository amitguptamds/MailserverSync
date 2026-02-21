import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { logger } from './utils/logger';
import { authMiddleware } from './middleware/auth';
import { tenantResolver } from './middleware/tenantResolver';
import { rateLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';

// Route imports
import tenantRoutes from './modules/tenants/tenant.routes';
import userRoutes from './modules/users/user.routes';
import syncRoutes from './modules/sync/sync.routes';
import logRoutes from './modules/logs/log.routes';
import routingRoutes from './modules/routing/routing.routes';
import exclusionRoutes from './modules/exclusions/exclusion.routes';
import authRoutes from './modules/auth/auth.routes';

const app = express();

// === Global Middleware ===
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check (no auth required)
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// === OAuth Callback Routes (unprotected — receives external provider redirects) ===
app.use('/auth', authRoutes);

// === Protected API Routes ===
const apiRouter = express.Router();

// Auth & tenant resolution for all API routes
apiRouter.use(authMiddleware);
apiRouter.use(tenantResolver);
apiRouter.use(rateLimiter());

// Mount module routes
apiRouter.use('/tenants', tenantRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/sync', syncRoutes);
apiRouter.use('/logs', logRoutes);
apiRouter.use('/routing-rules', routingRoutes);
apiRouter.use('/exclusion-rules', exclusionRoutes);

app.use('/api/v1', apiRouter);

// === Error Handler ===
app.use(errorHandler);

// === Start Server ===
app.listen(env.PORT, () => {
    logger.info(`MailserverSync API server running on port ${env.PORT}`, {
        environment: env.NODE_ENV,
    });
});

export default app;
