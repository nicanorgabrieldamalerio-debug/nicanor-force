import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { scoresRouter } from './routes/scores.js';
import { errorHandler, notFound } from './middleware/errors.js';

const gameFolder = path.join(import.meta.dirname, '..', 'dist');

// The pool is passed in, so tests can use a different database.
export function createApp(pool) {
  const app = express();
  // A hosting service passes visitors on through its own server. This makes the limit on
  // saved scores count each visitor, not the hosting service.
  const proxies = process.env.TRUST_PROXY || (process.env.VERCEL ? 1 : 0);
  if (proxies) app.set('trust proxy', Number(proxies));
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        // Textures pass through blob: addresses on their way to the graphics card
        'img-src': ["'self'", 'data:', 'blob:'],
        'connect-src': ["'self'", 'blob:', 'data:'],
        // Lets phones open the game at http://192.168.x.x on your own network
        'upgrade-insecure-requests': null,
      },
    },
  }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api', scoresRouter(pool));

  // After "npm run build", this one server delivers the game as well as the API
  if (existsSync(gameFolder)) app.use(express.static(gameFolder));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
