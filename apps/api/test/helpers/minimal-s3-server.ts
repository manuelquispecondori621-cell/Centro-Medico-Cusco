import { createHash } from 'node:crypto';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';

interface StoredObject {
  data: Buffer;
  contentType: string;
  etag: string;
  lastModified: Date;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Minimal S3-compatible HTTP server for integration & disaster-recovery testing
 * with the real `minio` SDK (`MinioStorageService` and `minio-backup-cli.ts`).
 */
export class MinimalS3Server {
  private readonly buckets = new Map<string, Map<string, StoredObject>>();
  private server: http.Server | null = null;
  private boundPort = 0;

  get port(): number {
    return this.boundPort;
  }

  getObjectCount(): number {
    let total = 0;
    for (const bucket of this.buckets.values()) {
      total += bucket.size;
    }
    return total;
  }

  async start(): Promise<number> {
    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res).catch((err: unknown) => {
        res.statusCode = 500;
        res.end(err instanceof Error ? err.message : 'Internal S3 error');
      });
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '127.0.0.1', () => resolve());
    });

    const addr = this.server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to resolve MinimalS3Server port');
    }
    this.boundPort = addr.port;
    return this.boundPort;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve, reject) => {
      this.server!.close((err) => (err ? reject(err) : resolve()));
    });
    this.server = null;
    this.buckets.clear();
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const method = req.method ?? 'GET';
    const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const rawPath = parsedUrl.pathname.replace(/^\/+/, '');
    const slashIdx = rawPath.indexOf('/');
    const bucketName = decodeURIComponent(slashIdx === -1 ? rawPath : rawPath.slice(0, slashIdx));
    const objectKey =
      slashIdx === -1
        ? ''
        : rawPath
            .slice(slashIdx + 1)
            .split('/')
            .map((segment) => decodeURIComponent(segment))
            .join('/');

    if (!bucketName) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/xml');
      res.end('<?xml version="1.0" encoding="UTF-8"?><ListAllMyBucketsResult/>');
      return;
    }

    // Bucket-level operations
    if (!objectKey) {
      if (method === 'HEAD') {
        res.statusCode = this.buckets.has(bucketName) ? 200 : 404;
        res.end();
        return;
      }

      if (method === 'PUT') {
        await readBody(req);
        if (!this.buckets.has(bucketName)) {
          this.buckets.set(bucketName, new Map<string, StoredObject>());
        }
        res.statusCode = 200;
        res.end();
        return;
      }

      if (method === 'GET') {
        if (parsedUrl.searchParams.has('location')) {
          if (!this.buckets.has(bucketName)) {
            res.statusCode = 404;
            res.end();
            return;
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/xml');
          res.end(
            '<?xml version="1.0" encoding="UTF-8"?><LocationConstraint>us-east-1</LocationConstraint>',
          );
          return;
        }

        const bucket = this.buckets.get(bucketName);
        if (!bucket) {
          res.statusCode = 404;
          res.end();
          return;
        }

        const prefix = parsedUrl.searchParams.get('prefix') ?? '';
        const items = [...bucket.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .sort(([a], [b]) => a.localeCompare(b));

        const contentsXml = items
          .map(
            ([key, obj]) =>
              `<Contents><Key>${xmlEscape(key)}</Key><LastModified>${obj.lastModified.toISOString()}</LastModified><ETag>&quot;${obj.etag}&quot;</ETag><Size>${obj.data.length}</Size><StorageClass>STANDARD</StorageClass></Contents>`,
          )
          .join('');

        const xml =
          '<?xml version="1.0" encoding="UTF-8"?>' +
          `<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">` +
          `<Name>${xmlEscape(bucketName)}</Name>` +
          `<Prefix>${xmlEscape(prefix)}</Prefix>` +
          `<KeyCount>${items.length}</KeyCount>` +
          `<MaxKeys>1000</MaxKeys>` +
          `<IsTruncated>false</IsTruncated>` +
          contentsXml +
          `</ListBucketResult>`;

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/xml');
        res.end(xml);
        return;
      }
    }

    // Object-level operations
    const bucket = this.buckets.get(bucketName);
    if (!bucket) {
      res.statusCode = 404;
      res.end();
      return;
    }

    if (method === 'PUT') {
      const data = await readBody(req);
      const etag = createHash('md5').update(data).digest('hex');
      const contentTypeHeader = req.headers['content-type'];
      const contentType =
        typeof contentTypeHeader === 'string' && contentTypeHeader.length > 0
          ? contentTypeHeader
          : 'application/octet-stream';

      bucket.set(objectKey, {
        data,
        contentType,
        etag,
        lastModified: new Date(),
      });
      res.statusCode = 200;
      res.setHeader('ETag', `"${etag}"`);
      res.end();
      return;
    }

    const stored = bucket.get(objectKey);
    if (!stored) {
      res.statusCode = 404;
      res.end();
      return;
    }

    if (method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Content-Type', stored.contentType);
      res.setHeader('Content-Length', String(stored.data.length));
      res.setHeader('ETag', `"${stored.etag}"`);
      res.setHeader('Last-Modified', stored.lastModified.toUTCString());
      res.end();
      return;
    }

    if (method === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Type', stored.contentType);
      res.setHeader('Content-Length', String(stored.data.length));
      res.setHeader('ETag', `"${stored.etag}"`);
      res.setHeader('Last-Modified', stored.lastModified.toUTCString());
      res.end(stored.data);
      return;
    }

    res.statusCode = 405;
    res.end();
  }
}
