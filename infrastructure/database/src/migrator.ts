import {createHash} from 'node:crypto';
import {readdir, readFile} from 'node:fs/promises';
import {withTransaction, type DbPool} from '../config/index.ts';

export interface MigrationRecord {
  version: string;
  checksum: string;
  applied_at?: string;
}

export interface MigrationPair {
  version: string;
  upSql: string;
  downSql: string;
  checksum: string;
}

const DEFAULT_MIGRATIONS_DIR = new URL('../migrations/', import.meta.url);

export function checksumSql(sql: string): string {
  return createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
}

export async function loadMigrations(migrationsDir: string | URL = DEFAULT_MIGRATIONS_DIR): Promise<MigrationPair[]> {
  const entries = await readdir(migrationsDir);
  const upFiles = entries.filter(name => name.endsWith('.up.sql')).sort();
  const pairs: MigrationPair[] = [];

  for (const upFile of upFiles) {
    const version = upFile.slice(0, -'.up.sql'.length);
    const downFile = `${version}.down.sql`;
    if (!entries.includes(downFile)) {
      throw new Error(`Missing down migration for ${version}: expected ${downFile}`);
    }
    const base = typeof migrationsDir === 'string' ? new URL(`file:///${migrationsDir.replace(/\\/g, '/').replace(/\/?$/, '/')}`) : migrationsDir;
    const upSql = await readFile(new URL(upFile, base), 'utf8');
    const downSql = await readFile(new URL(downFile, base), 'utf8');
    pairs.push({
      version,
      upSql,
      downSql,
      checksum: checksumSql(upSql)
    });
  }
  return pairs;
}

async function ensureMigrationsTable(pool: DbPool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function getAppliedMigrations(pool: DbPool): Promise<MigrationRecord[]> {
  await ensureMigrationsTable(pool);
  const res = await pool.query<MigrationRecord>(
    'SELECT version, checksum, applied_at FROM schema_migrations ORDER BY version ASC;'
  );
  return res.rows;
}

export async function migrateUp(
  pool: DbPool,
  migrationsDir: string | URL = DEFAULT_MIGRATIONS_DIR
): Promise<string[]> {
  await ensureMigrationsTable(pool);
  const migrations = await loadMigrations(migrationsDir);
  const applied = await getAppliedMigrations(pool);
  const appliedMap = new Map(applied.map(row => [row.version, row.checksum]));
  const executed: string[] = [];

  for (const migration of migrations) {
    const existingChecksum = appliedMap.get(migration.version);
    if (existingChecksum !== undefined) {
      if (existingChecksum !== migration.checksum) {
        throw new Error(`Checksum mismatch for already-applied migration ${migration.version}`);
      }
      continue;
    }

    await withTransaction(pool, async tx => {
      await tx.query(migration.upSql);
      await tx.query(
        'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2);',
        [migration.version, migration.checksum]
      );
    });
    executed.push(migration.version);
  }

  return executed;
}

export async function migrateDown(
  pool: DbPool,
  steps = 1,
  migrationsDir: string | URL = DEFAULT_MIGRATIONS_DIR
): Promise<string[]> {
  if (!Number.isInteger(steps) || steps < 1) {
    throw new Error('migrateDown steps must be a positive integer');
  }
  await ensureMigrationsTable(pool);
  const migrations = await loadMigrations(migrationsDir);
  const byVersion = new Map(migrations.map(m => [m.version, m]));
  const applied = await getAppliedMigrations(pool);
  const targets = applied.slice(-steps).reverse();
  const rolledBack: string[] = [];

  for (const record of targets) {
    const migration = byVersion.get(record.version);
    if (!migration) {
      throw new Error(`Cannot roll back unknown migration ${record.version}`);
    }
    await withTransaction(pool, async tx => {
      await tx.query(migration.downSql);
      await tx.query('DELETE FROM schema_migrations WHERE version = $1;', [record.version]);
    });
    rolledBack.push(record.version);
  }

  return rolledBack;
}
