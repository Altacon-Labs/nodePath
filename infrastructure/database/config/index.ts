export interface DatabaseConfig {
  connectionString: string;
  maxConnections: number;
  ssl: boolean;
  statementTimeoutMs: number;
}

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbExecutor {
  query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<QueryResult<T>>;
}

export interface DbConnection extends DbExecutor {
  release(): void;
}

export interface DbPool extends DbExecutor {
  connect(): Promise<DbConnection>;
  end(): Promise<void>;
}

export function resolveDatabaseConfig(env: Record<string, string | undefined> = process.env): DatabaseConfig {
  const connectionString = (env.DATABASE_URL || '').trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use postgres:// or postgresql://');
  }

  const maxConnections = Number(env.PGPOOL_MAX || 10);
  if (!Number.isInteger(maxConnections) || maxConnections < 1 || maxConnections > 100) {
    throw new Error('PGPOOL_MAX must be an integer between 1 and 100');
  }

  const statementTimeoutMs = Number(env.PG_STATEMENT_TIMEOUT_MS || 30_000);
  if (!Number.isFinite(statementTimeoutMs) || statementTimeoutMs < 100) {
    throw new Error('PG_STATEMENT_TIMEOUT_MS must be >= 100');
  }

  const ssl = env.PG_SSL === 'true' || env.PG_SSL === '1' || parsed.searchParams.get('sslmode') === 'require';

  return Object.freeze({
    connectionString,
    maxConnections,
    ssl,
    statementTimeoutMs
  });
}

export async function withTransaction<T>(pool: DbPool, fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    throw error;
  } finally {
    client.release();
  }
}

export async function createPgPool(config: DatabaseConfig): Promise<DbPool> {
  let pgMod: typeof import('pg');
  try {
    pgMod = await import(/*turbopackIgnore: true*/ 'pg');
  } catch (error) {
    throw new Error(
      'PostgreSQL driver "pg" is not installed. Run npm install pg in infrastructure/database to connect to a live database.',
      {cause: error}
    );
  }

  const pool = new pgMod.Pool({
    connectionString: config.connectionString,
    max: config.maxConnections,
    ssl: config.ssl ? {rejectUnauthorized: false} : undefined,
    statement_timeout: config.statementTimeoutMs
  });

  return {
    async query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<QueryResult<T>> {
      const res = await pool.query(sql, params);
      return {rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length};
    },
    async connect(): Promise<DbConnection> {
      const client = await pool.connect();
      return {
        async query<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<QueryResult<T>> {
          const res = await client.query(sql, params);
          return {rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length};
        },
        release() {
          client.release();
        }
      };
    },
    async end(): Promise<void> {
      await pool.end();
    }
  };
}
