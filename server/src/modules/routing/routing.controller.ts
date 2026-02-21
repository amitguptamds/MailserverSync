import { Request, Response, NextFunction } from 'express';
import { routingService } from './routing.service';

export class RoutingController {
    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const rules = await routingService.list((req as any).tenantId);
            res.json({ data: rules });
        } catch (error) { next(error); }
    }

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const rule = await routingService.getById((req as any).tenantId, req.params.id as string);
            res.json({ data: rule });
        } catch (error) { next(error); }
    }

    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const rule = await routingService.create((req as any).tenantId, req.body);
            res.status(201).json({ data: rule });
        } catch (error) { next(error); }
    }

    async update(req: Request, res: Response, next: NextFunction) {
        try {
            const rule = await routingService.update((req as any).tenantId, req.params.id as string, req.body);
            res.json({ data: rule });
        } catch (error) { next(error); }
    }

    async delete(req: Request, res: Response, next: NextFunction) {
        try {
            await routingService.delete((req as any).tenantId, req.params.id as string);
            res.status(204).send();
        } catch (error) { next(error); }
    }

    async evaluate(req: Request, res: Response, next: NextFunction) {
        try {
            const { from, to, cc } = req.body;
            const match = await routingService.evaluate((req as any).tenantId, { from, to: to || [], cc: cc || [] });
            res.json({ data: match });
        } catch (error) { next(error); }
    }
}

export const routingController = new RoutingController();
