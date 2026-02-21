import { Router } from 'express';
import { syncController } from './sync.controller';
import { requireAdmin } from '../../middleware/auth';

const router = Router();

router.get('/overview', requireAdmin, (req, res, next) => syncController.getOverview(req, res, next));
router.get('/states', requireAdmin, (req, res, next) => syncController.getSyncStates(req, res, next));
router.get('/dead-letter', requireAdmin, (req, res, next) => syncController.getDeadLetterQueue(req, res, next));
router.post('/trigger', requireAdmin, (req, res, next) => syncController.triggerSync(req, res, next));

export default router;
