import { Request, Response, NextFunction } from 'express';
import { tenantService } from './tenant.service';

export class TenantController {
    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const filters = { status: req.query.status as string | undefined };
            const tenants = await tenantService.list(filters);
            res.json({ data: tenants });
        } catch (error) {
            next(error);
        }
    }

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const tenant = await tenantService.getById(req.params.id as string);
            res.json({ data: tenant });
        } catch (error) {
            next(error);
        }
    }

    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const tenant = await tenantService.create(req.body);
            res.status(201).json({ data: tenant });
        } catch (error) {
            next(error);
        }
    }

    async update(req: Request, res: Response, next: NextFunction) {
        try {
            const tenant = await tenantService.update(req.params.id as string, req.body);
            res.json({ data: tenant });
        } catch (error) {
            next(error);
        }
    }

    async delete(req: Request, res: Response, next: NextFunction) {
        try {
            await tenantService.delete(req.params.id as string);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
}

export const tenantController = new TenantController();
