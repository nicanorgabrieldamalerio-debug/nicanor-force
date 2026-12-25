import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { scoresController } from '../controllers/scoresController.js';

export function scoresRouter(pool) {
  const router = Router();
  const controller = scoresController(pool);

  const saveLimit = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many scores submitted. Wait a minute and try again.' },
  });

  router.get('/leaderboard', controller.leaderboard);
  router.post('/scores', saveLimit, controller.save);
  return router;
}
