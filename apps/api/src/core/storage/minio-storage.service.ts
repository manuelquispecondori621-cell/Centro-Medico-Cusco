import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as MinioClient } from 'minio';
import type { DependencyCheckResult } from '@clinica/shared';
import type { ApiEnv } from '@clinica/validations';
import {
  type GetStorageObjectParams,
  ObjectStoragePort,
  type PutStorageObjectParams,
} from './object-storage.port';

@Injectable()
export class MinioStorageService extends ObjectStoragePort {
  private readonly logger = new Logger(MinioStorageService.name);
  private readonly client: MinioClient;
  private readonly documentsBucket: string;
  private readonly attachmentsBucket: string;

  constructor(private readonly configService: ConfigService<ApiEnv, true>) {
    super();
    this.client = new MinioClient({
      endPoint: this.configService.get('MINIO_ENDPOINT', { infer: true }),
      port: this.configService.get('MINIO_API_PORT', { infer: true }),
      useSSL: this.configService.get('MINIO_USE_SSL', { infer: true }),
      accessKey: this.configService.get('MINIO_ROOT_USER', { infer: true }),
      secretKey: this.configService.get('MINIO_ROOT_PASSWORD', { infer: true }),
    });

    this.documentsBucket = this.configService.get('MINIO_BUCKET_DOCUMENTS', { infer: true });
    this.attachmentsBucket = this.configService.get('MINIO_BUCKET_ATTACHMENTS', { infer: true });
  }

  getDocumentsBucket(): string {
    return this.documentsBucket;
  }

  getAttachmentsBucket(): string {
    return this.attachmentsBucket;
  }

  async putDocument(
    params: PutStorageObjectParams,
  ): Promise<{ bucket: string; objectKey: string }> {
    const targetBucket = params.bucket ?? this.documentsBucket;
    const exists = await this.client.bucketExists(targetBucket);
    if (!exists) {
      await this.client.makeBucket(targetBucket);
    }
    await this.client.putObject(
      targetBucket,
      params.objectKey,
      params.buffer,
      params.buffer.length,
      {
        'Content-Type': params.mimeType,
      },
    );
    return { bucket: targetBucket, objectKey: params.objectKey };
  }

  async getDocumentBuffer(params: GetStorageObjectParams): Promise<Buffer> {
    const targetBucket = params.bucket ?? this.documentsBucket;
    const stream = await this.client.getObject(targetBucket, params.objectKey);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
    }
    return Buffer.concat(chunks);
  }

  async checkHealth(): Promise<DependencyCheckResult> {
    const startedAt = Date.now();
    try {
      const exists = await this.client.bucketExists(this.documentsBucket);
      if (!exists) {
        return {
          status: 'degraded',
          latencyMs: Date.now() - startedAt,
          message: `Bucket privado '${this.documentsBucket}' aún no inicializado`,
        };
      }

      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'MinIO no disponible';
      this.logger.warn(`MinIO health check failed: ${message}`);
      return {
        status: 'down',
        latencyMs: Date.now() - startedAt,
        message: 'Almacenamiento privado MinIO no disponible',
      };
    }
  }
}
