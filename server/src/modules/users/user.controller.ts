import { Request, Response, NextFunction } from 'express';
import { userService } from './user.service';

export class UserController {
    async list(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const users = await userService.listByTenant(tenantId);
            res.json({ data: users });
        } catch (error) {
            next(error);
        }
    }

    async getById(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const user = await userService.getById(tenantId, req.params.id as string);
            res.json({ data: user });
        } catch (error) {
            next(error);
        }
    }

    async create(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const user = await userService.create(tenantId, req.body);
            res.status(201).json({ data: user });
        } catch (error) {
            next(error);
        }
    }

    async update(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            const user = await userService.update(tenantId, req.params.id as string, req.body);
            res.json({ data: user });
        } catch (error) {
            next(error);
        }
    }

    async delete(req: Request, res: Response, next: NextFunction) {
        try {
            const tenantId = (req as any).tenantId;
            await userService.delete(tenantId, req.params.id as string);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
}

export const userController = new UserController();
