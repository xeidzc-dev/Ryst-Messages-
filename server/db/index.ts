import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required to run the Ryst API.');
}

const globalForDb = globalThis as typeof globalThis & { rystPool?: Pool };

export const pool =
  globalForDb.rystPool ??
  new Pool({
    connectionString,
    max: 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });

globalForDb.rystPool = pool;

export const db = drizzle(pool, { schema });
