import { Router } from 'express';
import { routingController } from './routing.controller';
import { requireAdmin } from '../../middleware/auth';

const router = Router();

router.get('/', requireAdmin, (req, res, next) => routingController.list(req, res, next));
router.get('/:id', requireAdmin, (req, res, next) => routingController.getById(req, res, next));
router.post('/', requireAdmin, (req, res, next) => routingController.create(req, res, next));
router.put('/:id', requireAdmin, (req, res, next) => routingController.update(req, res, next));
router.delete('/:id', requireAdmin, (req, res, next) => routingController.delete(req, res, next));
router.post('/evaluate', requireAdmin, (req, res, next) => routingController.evaluate(req, res, next));

export default router;
