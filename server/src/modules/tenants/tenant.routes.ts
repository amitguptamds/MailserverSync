import { Router } from 'express';
import { tenantController } from './tenant.controller';
import { requireSuperAdmin, requireAdmin } from '../../middleware/auth';

const router = Router();

// Super admin: list all tenants
router.get('/', requireSuperAdmin, (req, res, next) => tenantController.list(req, res, next));

// Admin: get own tenant, Super admin: get any tenant
router.get('/:id', requireAdmin, (req, res, next) => tenantController.getById(req, res, next));

// Super admin: create tenant
router.post('/', requireSuperAdmin, (req, res, next) => tenantController.create(req, res, next));

// Admin: update own tenant, Super admin: update any tenant
router.put('/:id', requireAdmin, (req, res, next) => tenantController.update(req, res, next));

// Super admin: delete tenant
router.delete('/:id', requireSuperAdmin, (req, res, next) => tenantController.delete(req, res, next));

export default router;
