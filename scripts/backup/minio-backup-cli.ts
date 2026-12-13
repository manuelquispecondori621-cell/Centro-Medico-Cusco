import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Client as MinioClient } from 'minio';

export interface MinioConnectionConfig {
  endPoint: string;
  port: number;
  useSSL: boolean;
  accessKey: string;
  secretKey: string;
}

export interface MinioBackupObjectEntry {
  bucket: string;
  objectKey: string;
  relativeFilePath: string;
  sizeBytes: number;
  sha256: string;
  contentType: string;
}

export interface MinioBackupManifest {
  format: 'clinica-minio-backup-v1';
  createdAt: string;
  buckets: string[];
  objectCount: number;
  totalBytes: number;
  objects: MinioBackupObjectEntry[];
}

function sha256Buffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function createMinioClient(cfg: MinioConnectionConfig): MinioClient {
  return new MinioClient({
    endPoint: cfg.endPoint,
    port: cfg.port,
    useSSL: cfg.useSSL,
    accessKey: cfg.accessKey,
    secretKey: cfg.secretKey,
  });
}

async function listBucketObjects(client: MinioClient, bucket: string): Promise<string[]> {
  const exists = await client.bucketExists(bucket);
  if (!exists) return [];

  const keys: string[] = [];
  await new Promise<void>((res, rej) => {
    const stream = client.listObjectsV2(bucket, '', true);
    stream.on('data', (obj) => {
      if (obj.name) keys.push(obj.name);
    });
    stream.on('error', rej);
    stream.on('end', () => res());
  });
  return keys.sort();
}

async function readObjectBuffer(
  client: MinioClient,
  bucket: string,
  objectKey: string,
): Promise<Buffer> {
  const stream = await client.getObject(bucket, objectKey);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
  }
  return Buffer.concat(chunks);
}

/**
 * Backs up all specified private MinIO buckets over S3 HTTP/HTTPS into outputDir,
 * writing manifest.sha256.json and immediately verifying every copied file on disk.
 */
export async function backupMinioBuckets(params: {
  connection: MinioConnectionConfig;
  buckets: string[];
  outputDir: string;
}): Promise<MinioBackupManifest> {
  mkdirSync(params.outputDir, { recursive: true });
  const client = createMinioClient(params.connection);

  const objects: MinioBackupObjectEntry[] = [];
  let totalBytes = 0;

  for (const bucket of params.buckets) {
    const keys = await listBucketObjects(client, bucket);
    for (const objectKey of keys) {
      const buffer = await readObjectBuffer(client, bucket, objectKey);
      let contentType = 'application/octet-stream';
      try {
        const stat = await client.statObject(bucket, objectKey);
        const rawCt = stat.metaData?.['content-type'];
        if (typeof rawCt === 'string' && rawCt.trim().length > 0) {
          contentType = rawCt;
        }
      } catch {
        // Keep default content-type if stat metadata is omitted
      }

      const relPath = join('objects', bucket, ...objectKey.split('/'));
      const absPath = join(params.outputDir, relPath);
      mkdirSync(dirname(absPath), { recursive: true });
      writeFileSync(absPath, buffer);

      const sha256 = sha256Buffer(buffer);
      totalBytes += buffer.length;
      objects.push({
        bucket,
        objectKey,
        relativeFilePath: relPath.replace(/\\/g, '/'),
        sizeBytes: buffer.length,
        sha256,
        contentType,
      });
    }
  }

  const manifest: MinioBackupManifest = {
    format: 'clinica-minio-backup-v1',
    createdAt: new Date().toISOString(),
    buckets: [...params.buckets],
    objectCount: objects.length,
    totalBytes,
    objects,
  };

  const manifestPath = join(params.outputDir, 'manifest.sha256.json');
  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
  writeFileSync(manifestPath, manifestBuf);
  writeFileSync(
    `${manifestPath}.sha256`,
    `${sha256Buffer(manifestBuf)}  manifest.sha256.json\n`,
    'ascii',
  );

  // Immediately verify every backed-up object on disk
  verifyMinioBackup(params.outputDir);
  return manifest;
}

/**
 * Verifies manifest.sha256.json checksum and every backed-up object's byte size & SHA-256 on disk.
 */
export function verifyMinioBackup(backupDir: string): {
  objectCount: number;
  totalBytes: number;
  manifestSha256: string;
} {
  const manifestPath = join(backupDir, 'manifest.sha256.json');
  const checksumPath = `${manifestPath}.sha256`;
  if (!existsSync(manifestPath) || !existsSync(checksumPath)) {
    throw new Error(`Falta manifest.sha256.json o su checksum en ${backupDir}`);
  }

  const manifestBuf = readFileSync(manifestPath);
  const actualManifestSha = sha256Buffer(manifestBuf);
  const expectedManifestSha = readFileSync(checksumPath, 'ascii')
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase();
  if (!expectedManifestSha || actualManifestSha !== expectedManifestSha) {
    throw new Error('Integridad SHA-256 del manifiesto MinIO comprometida.');
  }

  const manifest = JSON.parse(manifestBuf.toString('utf8')) as MinioBackupManifest;
  if (manifest.format !== 'clinica-minio-backup-v1' || !Array.isArray(manifest.objects)) {
    throw new Error('Formato de manifiesto MinIO inválido.');
  }

  for (const entry of manifest.objects) {
    const absPath = join(backupDir, ...entry.relativeFilePath.split('/'));
    if (!existsSync(absPath)) {
      throw new Error(`Archivo respaldado faltante: ${entry.relativeFilePath}`);
    }
    const buf = readFileSync(absPath);
    if (buf.length !== entry.sizeBytes) {
      throw new Error(
        `Tamaño inválido en ${entry.relativeFilePath}: esperado=${entry.sizeBytes}, actual=${buf.length}`,
      );
    }
    const actualSha = sha256Buffer(buf);
    if (actualSha !== entry.sha256) {
      throw new Error(
        `Hash SHA-256 corrupto en ${entry.relativeFilePath}: esperado=${entry.sha256}, actual=${actualSha}`,
      );
    }
  }

  return {
    objectCount: manifest.objectCount,
    totalBytes: manifest.totalBytes,
    manifestSha256: actualManifestSha,
  };
}

/**
 * Restores all verified objects into target MinIO S3 buckets and re-downloads each object
 * to prove live post-restore SHA-256 integrity.
 */
export async function restoreMinioBuckets(params: {
  connection: MinioConnectionConfig;
  inputDir: string;
}): Promise<{ restoredObjects: number; verifiedObjects: number }> {
  verifyMinioBackup(params.inputDir);
  const manifest = JSON.parse(
    readFileSync(join(params.inputDir, 'manifest.sha256.json'), 'utf8'),
  ) as MinioBackupManifest;

  const client = createMinioClient(params.connection);

  // Ensure all target private buckets exist
  for (const bucket of manifest.buckets) {
    const exists = await client.bucketExists(bucket);
    if (!exists) {
      await client.makeBucket(bucket);
    }
  }

  let restoredObjects = 0;
  let verifiedObjects = 0;

  for (const entry of manifest.objects) {
    const absPath = join(params.inputDir, ...entry.relativeFilePath.split('/'));
    const buf = readFileSync(absPath);
    await client.putObject(entry.bucket, entry.objectKey, buf, buf.length, {
      'Content-Type': entry.contentType,
    });
    restoredObjects += 1;

    // Live post-restore verification: re-read from target MinIO and check SHA-256
    const remoteBuf = await readObjectBuffer(client, entry.bucket, entry.objectKey);
    const remoteSha = sha256Buffer(remoteBuf);
    if (remoteSha !== entry.sha256) {
      throw new Error(
        `Error de integridad post-restauración en MinIO para ${entry.bucket}/${entry.objectKey}`,
      );
    }
    verifiedObjects += 1;
  }

  return { restoredObjects, verifiedObjects };
}

function connectionFromEnv(): MinioConnectionConfig {
  return {
    endPoint: process.env['MINIO_ENDPOINT'] ?? '127.0.0.1',
    port: Number(process.env['MINIO_API_PORT'] ?? 9000),
    useSSL: (process.env['MINIO_USE_SSL'] ?? 'false').toLowerCase() === 'true',
    accessKey: process.env['MINIO_ROOT_USER'] ?? 'clinica_minio_admin',
    secretKey: process.env['MINIO_ROOT_PASSWORD'] ?? '',
  };
}

async function runCli(): Promise<void> {
  const [, , command, dirArg] = process.argv;

  if (command === 'backup') {
    const outputDir = resolve(dirArg ?? `infrastructure/backups/minio/snapshot_${Date.now()}`);
    const buckets = [
      process.env['MINIO_BUCKET_DOCUMENTS'] ?? 'clinica-documents-private',
      process.env['MINIO_BUCKET_ATTACHMENTS'] ?? 'clinica-attachments-private',
    ];
    const manifest = await backupMinioBuckets({
      connection: connectionFromEnv(),
      buckets,
      outputDir,
    });
    console.log(
      `[OK] Respaldo MinIO verificado: ${manifest.objectCount} objetos (${manifest.totalBytes} bytes) en ${outputDir}`,
    );
    return;
  }

  if (command === 'verify') {
    if (!dirArg) throw new Error('Indique el directorio del respaldo MinIO a verificar.');
    const result = verifyMinioBackup(resolve(dirArg));
    console.log(
      `[OK] Integridad MinIO verificada: ${result.objectCount} objetos (${result.totalBytes} bytes), manifest SHA-256=${result.manifestSha256}`,
    );
    return;
  }

  if (command === 'restore') {
    if (!dirArg) throw new Error('Indique el directorio del respaldo MinIO a restaurar.');
    if (!process.argv.includes('--confirm')) {
      throw new Error('Operación destructiva bloqueada. Pase --confirm para restaurar.');
    }
    const result = await restoreMinioBuckets({
      connection: connectionFromEnv(),
      inputDir: resolve(dirArg),
    });
    console.log(
      `[OK] Restauración MinIO verificada: ${result.restoredObjects} objetos restaurados, ${result.verifiedObjects} verificados por SHA-256.`,
    );
    return;
  }

  console.error(
    'Uso: tsx scripts/backup/minio-backup-cli.ts <backup|verify|restore> <directorio> [--confirm]',
  );
  process.exit(1);
}

if (require.main === module) {
  runCli().catch((err: unknown) => {
    console.error('[ERROR]', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
