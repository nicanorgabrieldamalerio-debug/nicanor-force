import dotenv from 'dotenv';
import { createApp } from './app.js';
import { createPool } from './db.js';

dotenv.config({ quiet: true });

const port = Number(process.env.PORT) || 4000;
const pool = createPool();

// HOST=0.0.0.0 lets other devices connect, such as your phone or a hosting service's network
const host = process.env.HOST || '127.0.0.1';

createApp(pool).listen(port, host, async (error) => {
  if (error) {
    console.error(`API could not start: ${error.message}`);
    process.exit(1);
  }
  console.log(`NICANOR FORCE API: http://localhost:${port}`);
  try {
    await pool.query('SELECT mode FROM match_scores LIMIT 1');
    console.log('Database: connected');
  } catch (dbError) {
    console.warn(`Database: NOT connected (${dbError.message || dbError.code}).`);
    console.warn('The game still runs. To enable the leaderboard, check .env and run: npm run db:setup');
  }
});
