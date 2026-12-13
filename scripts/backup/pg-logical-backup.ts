import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

export interface LogicalTableColumn {
  columnName: string;
  udtName: string;
  dataType: string;
}

export interface LogicalTableSnapshot {
  tableName: string;
  columns: LogicalTableColumn[];
  rowCount: number;
  rows: Array<Record<string, unknown>>;
}

export interface LogicalPostgresBackupFile {
  format: 'clinica-postgres-logical-v1';
  createdAt: string;
  schemaVersion: string | null;
  tableCount: number;
  totalRows: number;
  tables: LogicalTableSnapshot[];
}

function sha256Buffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function sqlLiteral(value: unknown, col: LogicalTableColumn): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (col.dataType === 'json' || col.dataType === 'jsonb') {
    const jsonText = JSON.stringify(value).replace(/'/g, "''");
    return `'${jsonText}'::${col.dataType}`;
  }
  if (col.dataType === 'ARRAY') {
    const arr = Array.isArray(value) ? value : [];
    const serialized = JSON.stringify(arr).replace(/'/g, "''");
    return `ARRAY(SELECT jsonb_array_elements_text('${serialized}'::jsonb))`;
  }
  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE';
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  const str = String(value).replace(/'/g, "''");
  if (col.udtName === 'uuid') return `'${str}'::uuid`;
  if (col.dataType === 'timestamp with time zone') return `'${str}'::timestamptz`;
  if (col.dataType === 'timestamp without time zone') return `'${str}'::timestamp`;
  if (col.dataType === 'date') return `'${str}'::date`;
  if (col.dataType === 'time without time zone') return `'${str}'::time`;
  if (col.dataType === 'USER-DEFINED') return `'${str}'::${quoteIdent(col.udtName)}`;
  if (col.dataType === 'numeric') return `'${str}'::numeric`;
  if (col.dataType === 'bigint' || col.dataType === 'integer' || col.dataType === 'smallint') {
    return `'${str}'::${col.dataType}`;
  }
  return `'${str}'`;
}

/**
 * Computes a consistent MVCC point-in-time logical snapshot over the PostgreSQL wire protocol
 * inside a REPEATABLE READ READ ONLY transaction. Never touches data-directory volume files.
 */
export async function createLogicalPostgresBackup(params: {
  databaseUrl: string;
  outputDir: string;
  fileName?: string;
}): Promise<{
  backupPath: string;
  checksumPath: string;
  sha256: string;
  tableCount: number;
  totalRows: number;
}> {
  mkdirSync(params.outputDir, { recursive: true });
  const fileName = params.fileName ?? 'postgres-logical-backup.json';
  const backupPath = join(params.outputDir, fileName);
  const checksumPath = `${backupPath}.sha256`;

  const prisma = new PrismaClient({ datasources: { db: { url: params.databaseUrl } } });
  try {
    const snapshot = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

        const tableRows = await tx.$queryRawUnsafe<Array<{ table_name: string }>>(
          `SELECT table_name
           FROM information_schema.tables
           WHERE table_schema = 'public'
             AND table_type = 'BASE TABLE'
             AND table_name <> '_prisma_migrations'
           ORDER BY table_name ASC`,
        );

        const tables: LogicalTableSnapshot[] = [];
        let totalRows = 0;

        for (const { table_name: tableName } of tableRows) {
          const colRows = await tx.$queryRawUnsafe<
            Array<{ column_name: string; udt_name: string; data_type: string }>
          >(
            `SELECT column_name, udt_name, data_type
             FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = '${tableName.replace(/'/g, "''")}'
             ORDER BY ordinal_position ASC`,
          );

          const columns: LogicalTableColumn[] = colRows.map((c) => ({
            columnName: c.column_name,
            udtName: c.udt_name,
            dataType: c.data_type,
          }));

          const dataRows = await tx.$queryRawUnsafe<Array<{ row_json: Record<string, unknown> }>>(
            `SELECT row_to_json(t) AS row_json FROM public.${quoteIdent(tableName)} t`,
          );

          const rows = dataRows.map((r) => r.row_json);
          totalRows += rows.length;
          tables.push({
            tableName,
            columns,
            rowCount: rows.length,
            rows,
          });
        }

        const metaTable = tables.find((t) => t.tableName === 'system_metadata');
        const schemaRow = metaTable?.rows.find((r) => r['key'] === 'schema_version');
        const schemaVersion = typeof schemaRow?.['value'] === 'string' ? schemaRow['value'] : null;

        const payload: LogicalPostgresBackupFile = {
          format: 'clinica-postgres-logical-v1',
          createdAt: new Date().toISOString(),
          schemaVersion,
          tableCount: tables.length,
          totalRows,
          tables,
        };
        return payload;
      },
      { timeout: 60_000 },
    );

    const serialized = Buffer.from(JSON.stringify(snapshot, null, 2), 'utf8');
    const sha256 = sha256Buffer(serialized);
    writeFileSync(backupPath, serialized);
    writeFileSync(checksumPath, `${sha256}  ${basename(backupPath)}\n`, 'ascii');

    return {
      backupPath,
      checksumPath,
      sha256,
      tableCount: snapshot.tableCount,
      totalRows: snapshot.totalRows,
    };
  } finally {
    await prisma.$disconnect();
  }
}

export function verifyLogicalPostgresBackup(backupPath: string): {
  sha256: string;
  tableCount: number;
  totalRows: number;
  schemaVersion: string | null;
} {
  if (!existsSync(backupPath)) {
    throw new Error(`No se encontró el archivo de respaldo PostgreSQL: ${backupPath}`);
  }
  const checksumPath = `${backupPath}.sha256`;
  if (!existsSync(checksumPath)) {
    throw new Error(`No se encontró el archivo de verificación SHA-256: ${checksumPath}`);
  }

  const rawBuffer = readFileSync(backupPath);
  const actualSha = sha256Buffer(rawBuffer);
  const expectedSha = readFileSync(checksumPath, 'ascii').trim().split(/\s+/)[0]?.toLowerCase();

  if (!expectedSha || actualSha !== expectedSha) {
    throw new Error(
      `Integridad SHA-256 fallida para ${backupPath}: esperado=${expectedSha ?? 'ninguno'}, actual=${actualSha}`,
    );
  }

  const parsed = JSON.parse(rawBuffer.toString('utf8')) as LogicalPostgresBackupFile;
  if (parsed.format !== 'clinica-postgres-logical-v1' || !Array.isArray(parsed.tables)) {
    throw new Error('Formato de respaldo lógico PostgreSQL inválido.');
  }

  let countedRows = 0;
  for (const t of parsed.tables) {
    if (t.rowCount !== t.rows.length) {
      throw new Error(`Inconsistencia de filas en tabla ${t.tableName}.`);
    }
    countedRows += t.rowCount;
  }
  if (countedRows !== parsed.totalRows) {
    throw new Error('Inconsistencia en totalRows del respaldo.');
  }

  return {
    sha256: actualSha,
    tableCount: parsed.tableCount,
    totalRows: parsed.totalRows,
    schemaVersion: parsed.schemaVersion,
  };
}

export async function restoreLogicalPostgresBackup(params: {
  databaseUrl: string;
  backupPath: string;
}): Promise<{ restoredTables: number; restoredRows: number }> {
  verifyLogicalPostgresBackup(params.backupPath);
  const snapshot = JSON.parse(readFileSync(params.backupPath, 'utf8')) as LogicalPostgresBackupFile;

  const prisma = new PrismaClient({ datasources: { db: { url: params.databaseUrl } } });
  try {
    await prisma.$transaction(
      async (tx) => {
        // Compute FK topological order (parents before children)
        const fkRows = await tx.$queryRawUnsafe<
          Array<{ child_table: string; parent_table: string }>
        >(
          `SELECT DISTINCT
             tc.table_name AS child_table,
             ccu.table_name AS parent_table
           FROM information_schema.table_constraints AS tc
           JOIN information_schema.constraint_column_usage AS ccu
             ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
           WHERE tc.constraint_type = 'FOREIGN KEY'
             AND tc.table_schema = 'public'
             AND tc.table_name <> ccu.table_name`,
        );

        const tableMap = new Map(snapshot.tables.map((t) => [t.tableName, t]));
        const deps = new Map<string, Set<string>>();
        for (const t of snapshot.tables) {
          deps.set(t.tableName, new Set());
        }
        for (const fk of fkRows) {
          if (deps.has(fk.child_table) && tableMap.has(fk.parent_table)) {
            deps.get(fk.child_table)!.add(fk.parent_table);
          }
        }

        const ordered: LogicalTableSnapshot[] = [];
        const visited = new Set<string>();
        const visiting = new Set<string>();

        const visit = (name: string): void => {
          if (visited.has(name) || visiting.has(name)) return;
          visiting.add(name);
          for (const parent of deps.get(name) ?? []) {
            visit(parent);
          }
          visiting.delete(name);
          visited.add(name);
          const tbl = tableMap.get(name);
          if (tbl) ordered.push(tbl);
        };

        for (const t of snapshot.tables) {
          visit(t.tableName);
        }

        // Disable user triggers (e.g., immutability/closed-shift triggers) during clean restore,
        // mirroring `pg_restore --disable-triggers`, and re-enable unconditionally before commit.
        for (const t of ordered) {
          await tx.$executeRawUnsafe(
            `ALTER TABLE public.${quoteIdent(t.tableName)} DISABLE TRIGGER USER`,
          );
        }

        const allTableList = ordered.map((t) => `public.${quoteIdent(t.tableName)}`).join(', ');
        if (allTableList.length > 0) {
          await tx.$executeRawUnsafe(`TRUNCATE TABLE ${allTableList} RESTART IDENTITY CASCADE`);
        }

        // Insert rows in parent-first topological order
        for (const t of ordered) {
          if (t.rows.length === 0) continue;
          const colList = t.columns.map((c) => quoteIdent(c.columnName)).join(', ');
          for (const row of t.rows) {
            const valuesList = t.columns.map((c) => sqlLiteral(row[c.columnName], c)).join(', ');
            await tx.$executeRawUnsafe(
              `INSERT INTO public.${quoteIdent(t.tableName)} (${colList}) VALUES (${valuesList})`,
            );
          }
        }

        // Re-enable all user triggers so PostgreSQL immutability & agenda constraints remain enforced
        for (const t of ordered) {
          await tx.$executeRawUnsafe(
            `ALTER TABLE public.${quoteIdent(t.tableName)} ENABLE TRIGGER USER`,
          );
        }

        // Verify exact post-restore row counts per table
        for (const t of ordered) {
          const countRes = await tx.$queryRawUnsafe<Array<{ cnt: string | number | bigint }>>(
            `SELECT COUNT(*) AS cnt FROM public.${quoteIdent(t.tableName)}`,
          );
          const actualCount = Number(countRes[0]?.cnt ?? 0);
          if (actualCount !== t.rowCount) {
            throw new Error(
              `Verificación post-restauración fallida en ${t.tableName}: esperado=${t.rowCount}, actual=${actualCount}`,
            );
          }
        }
      },
      { timeout: 120_000 },
    );

    return {
      restoredTables: snapshot.tableCount,
      restoredRows: snapshot.totalRows,
    };
  } finally {
    await prisma.$disconnect();
  }
}

async function runCli(): Promise<void> {
  const [, , command, targetPath] = process.argv;
  const databaseUrl = process.env['DATABASE_URL'];

  if (command === 'backup') {
    if (!databaseUrl) throw new Error('DATABASE_URL es obligatorio para backup.');
    const outDir = resolve(targetPath ?? 'infrastructure/backups/postgres');
    const result = await createLogicalPostgresBackup({ databaseUrl, outputDir: outDir });
    verifyLogicalPostgresBackup(result.backupPath);
    console.log(
      `[OK] Respaldo lógico PostgreSQL verificado: ${result.backupPath} (${result.tableCount} tablas, ${result.totalRows} filas, SHA-256: ${result.sha256.slice(0, 16)}...)`,
    );
    return;
  }

  if (command === 'verify') {
    if (!targetPath) throw new Error('Indique la ruta del archivo de respaldo a verificar.');
    const result = verifyLogicalPostgresBackup(resolve(targetPath));
    console.log(
      `[OK] Integridad verificada: ${result.tableCount} tablas, ${result.totalRows} filas, SHA-256: ${result.sha256}`,
    );
    return;
  }

  if (command === 'restore') {
    if (!databaseUrl) throw new Error('DATABASE_URL es obligatorio para restore.');
    if (!targetPath) throw new Error('Indique la ruta del archivo de respaldo a restaurar.');
    if (!process.argv.includes('--confirm')) {
      throw new Error('Operación destructiva bloqueada. Pase --confirm para restaurar.');
    }
    const result = await restoreLogicalPostgresBackup({
      databaseUrl,
      backupPath: resolve(targetPath),
    });
    console.log(
      `[OK] Restauración PostgreSQL verificada: ${result.restoredTables} tablas, ${result.restoredRows} filas.`,
    );
    return;
  }

  console.error(
    'Uso: tsx scripts/backup/pg-logical-backup.ts <backup|verify|restore> <ruta> [--confirm]',
  );
  process.exit(1);
}

if (require.main === module) {
  runCli().catch((err: unknown) => {
    console.error('[ERROR]', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
