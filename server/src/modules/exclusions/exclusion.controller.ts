import { Request, Response, NextFunction } from 'express';
import { exclusionService } from './exclusion.service';

export class ExclusionController {
    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const rules = await exclusionService.list((req as any).tenantId, req.query.userId as string);
            res.json({ data: rules });
        } catch (error) { next(error); }
    }

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const rule = await exclusionService.getById((req as any).tenantId, req.params.id as string);
            res.json({ data: rule });
        } catch (error) { next(error); }
    }

    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const rule = await exclusionService.create((req as any).tenantId, req.body);
            res.status(201).json({ data: rule });
        } catch (error) { next(error); }
    }

    async update(req: Request, res: Response, next: NextFunction) {
        try {
            const rule = await exclusionService.update((req as any).tenantId, req.params.id as string, req.body);
            res.json({ data: rule });
        } catch (error) { next(error); }
    }

    async delete(req: Request, res: Response, next: NextFunction) {
        try {
            await exclusionService.delete((req as any).tenantId, req.params.id as string);
            res.status(204).send();
        } catch (error) { next(error); }
    }

    async evaluate(req: Request, res: Response, next: NextFunction) {
        try {
            const { userId, objectType, from, to, subject, categories, labels, emailAddresses } = req.body;
            const result = await exclusionService.shouldExclude(
                (req as any).tenantId,
                userId,
                objectType,
                { from, to, subject, categories, labels, emailAddresses }
            );
            res.json({ data: result });
        } catch (error) { next(error); }
    }
}

export const exclusionController = new ExclusionController();
