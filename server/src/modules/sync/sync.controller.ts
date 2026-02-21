import { Request, Response, NextFunction } from 'express';
import { syncService } from './sync.service';
import { triggerManualSync } from './sync.worker';

export class SyncController {
    async getOverview(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const overview = await syncService.getSyncOverview(tenantId);
            res.json({ data: overview });
        } catch (error) {
            next(error);
        }
    }

    async getSyncStates(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const { db } = require('../../config/database');
            const states = await db('sync_state')
                .where({ tenant_id: tenantId })
                .orderBy('updated_at', 'desc');
            res.json({ data: states });
        } catch (error) {
            next(error);
        }
    }

    async getDeadLetterQueue(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const { db } = require('../../config/database');
            const status = req.query.status || 'pending';
            const items = await db('dead_letter_queue')
                .where({ tenant_id: tenantId, status })
                .orderBy('created_at', 'desc')
                .limit(parseInt(req.query.limit as string) || 50);
            res.json({ data: items });
        } catch (error) {
            next(error);
        }
    }

    async triggerSync(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const platform = req.body.platform as 'exchange' | 'google';
            if (!platform || !['exchange', 'google'].includes(platform)) {
                res.status(400).json({ error: 'platform must be "exchange" or "google"' });
                return;
            }
            const jobId = await triggerManualSync(tenantId, platform);
            res.json({ data: { jobId, message: `${platform} sync triggered` } });
        } catch (error) {
            next(error);
        }
    }
}

export const syncController = new SyncController();
