import { Router } from 'express';
import { userController } from './user.controller';
import { requireAdmin } from '../../middleware/auth';

const router = Router();

// All user operations require admin role and are tenant-scoped
router.get('/', requireAdmin, (req, res, next) => userController.list(req, res, next));
router.get('/:id', requireAdmin, (req, res, next) => userController.getById(req, res, next));
router.post('/', requireAdmin, (req, res, next) => userController.create(req, res, next));
router.put('/:id', requireAdmin, (req, res, next) => userController.update(req, res, next));
router.delete('/:id', requireAdmin, (req, res, next) => userController.delete(req, res, next));

export default router;
