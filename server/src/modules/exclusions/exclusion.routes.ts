import { Router } from 'express';
import { exclusionController } from './exclusion.controller';
import { requireAdmin } from '../../middleware/auth';

const router = Router();

router.get('/', requireAdmin, (req, res, next) => exclusionController.list(req, res, next));
router.get('/:id', requireAdmin, (req, res, next) => exclusionController.getById(req, res, next));
router.post('/', requireAdmin, (req, res, next) => exclusionController.create(req, res, next));
router.put('/:id', requireAdmin, (req, res, next) => exclusionController.update(req, res, next));
router.delete('/:id', requireAdmin, (req, res, next) => exclusionController.delete(req, res, next));
router.post('/evaluate', requireAdmin, (req, res, next) => exclusionController.evaluate(req, res, next));

export default router;
