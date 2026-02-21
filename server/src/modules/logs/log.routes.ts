import { Router } from 'express';
import { logController } from './log.controller';
import { requireAdmin } from '../../middleware/auth';

const router = Router();

router.get('/', requireAdmin, (req, res, next) => logController.list(req, res, next));
router.get('/stats', requireAdmin, (req, res, next) => logController.getStats(req, res, next));
router.get('/:id', requireAdmin, (req, res, next) => logController.getById(req, res, next));

export default router;
