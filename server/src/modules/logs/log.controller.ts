import { Request, Response, NextFunction } from 'express';
import { logService } from './log.service';

export class LogController {
    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const result = await logService.listByTenant(tenantId, {
                limit: parseInt(req.query.limit as string) || 50,
                offset: parseInt(req.query.offset as string) || 0,
                status: req.query.status as string,
                objectType: req.query.objectType as string,
                userId: req.query.userId as string,
            });
            res.json(result);
        } catch (error) {
            next(error);
        }
    }

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const log = await logService.getById(tenantId, req.params.id as string);
            res.json({ data: log });
        } catch (error) {
            next(error);
        }
    }

    async getStats(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const daysBack = parseInt(req.query.daysBack as string) || 7;
            const stats = await logService.getStats(tenantId, daysBack);
            res.json({ data: stats });
        } catch (error) {
            next(error);
        }
    }
}

export const logController = new LogController();
