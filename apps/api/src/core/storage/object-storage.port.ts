import type { DependencyCheckResult } from '@clinica/shared';

export interface PutStorageObjectParams {
  objectKey: string;
  buffer: Buffer;
  mimeType: string;
  bucket?: string;
}

export interface GetStorageObjectParams {
  objectKey: string;
  bucket?: string;
}

/**
 * Abstracción del servicio de almacenamiento privado de objetos (compatible S3 / MinIO).
 * Permite desacoplar los módulos clínicos del proveedor concreto y facilita pruebas verificables.
 */
export abstract class ObjectStoragePort {
  abstract getDocumentsBucket(): string;
  abstract getAttachmentsBucket(): string;
  abstract putDocument(
    params: PutStorageObjectParams,
  ): Promise<{ bucket: string; objectKey: string }>;
  abstract getDocumentBuffer(params: GetStorageObjectParams): Promise<Buffer>;
  abstract checkHealth(): Promise<DependencyCheckResult>;
}
