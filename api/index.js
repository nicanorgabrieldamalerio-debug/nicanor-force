// Used only on Vercel, which runs the API as a function instead of a server that stays on.
// vercel.json sends every /api/... address here. Vercel delivers the game's own files itself.
import { createApp } from '../server/app.js';
import { createPool } from '../server/db.js';

export default createApp(createPool());
