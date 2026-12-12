import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

declare global {
  var __atelierPgPool: Pool | undefined;
}

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Copy .env.local.example to .env.local and set your local PostgreSQL connection string."
    );
  }
  return url;
}

/**
 * Returns a singleton PostgreSQL connection pool (safe across Next.js HMR).
 */
export function getPool(): Pool {
  if (!globalThis.__atelierPgPool) {
    globalThis.__atelierPgPool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalThis.__atelierPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params);
}

/**
 * Executes a callback inside a PostgreSQL transaction, rolling back on error.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
