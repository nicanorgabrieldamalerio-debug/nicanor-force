import pg from 'pg';

// Online databases give one link: DATABASE_URL. Without it, pg reads PGHOST, PGPORT, PGUSER,
// PGPASSWORD and PGDATABASE from the environment.
export function createPool() {
  const { DATABASE_URL } = process.env;
  const pool = new pg.Pool({
    ...(DATABASE_URL && { connectionString: DATABASE_URL }),
    max: 10,
    connectionTimeoutMillis: 10_000, // a sleeping online database needs a moment to wake
  });
  // Without this handler, a PostgreSQL restart would crash the API.
  pool.on('error', (error) => console.error('Idle database connection lost:', error.message));
  return pool;
}
