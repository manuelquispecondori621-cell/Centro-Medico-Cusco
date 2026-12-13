import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { BadRequestException } from '@nestjs/common';

export type AllowedDocumentMime = 'application/pdf' | 'image/jpeg' | 'image/png';
export type AllowedCanonicalExtension = 'pdf' | 'jpg' | 'png';

const EXTENSION_TO_MIME: Record<
  string,
  { mime: AllowedDocumentMime; canonicalExt: AllowedCanonicalExtension }
> = {
  '.pdf': { mime: 'application/pdf', canonicalExt: 'pdf' },
  '.jpg': { mime: 'image/jpeg', canonicalExt: 'jpg' },
  '.jpeg': { mime: 'image/jpeg', canonicalExt: 'jpg' },
  '.png': { mime: 'image/png', canonicalExt: 'png' },
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PDF_SIGNATURE = Buffer.from('%PDF-', 'ascii');

export interface InspectedUploadFile {
  canonicalMimeType: AllowedDocumentMime;
  canonicalExtension: AllowedCanonicalExtension;
  sanitizedFilename: string;
  sizeBytes: number;
  checksumSha256: string;
}

export function sanitizeOriginalFilename(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? 'archivo';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').trim();
  if (!cleaned) {
    return 'documento';
  }
  return cleaned.slice(0, 200);
}

/**
 * Inspecciona los bytes reales (magic bytes) del archivo para determinar su formato
 * independientemente de la extensión o cabecera Content-Type declarada por el cliente.
 */
export function detectMimeFromMagicBytes(buffer: Buffer): AllowedDocumentMime | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).equals(PDF_SIGNATURE)) {
    return 'application/pdf';
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

function normalizeDeclaredMime(raw: string | undefined): string | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase().split(';')[0]?.trim() ?? '';
  if (!lower || lower === 'application/octet-stream') return null;
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  return lower;
}

export function inspectAndValidateUploadedFile(params: {
  buffer: Buffer;
  originalFilename: string;
  declaredMimeType?: string;
  maxSizeBytes: number;
}): InspectedUploadFile {
  if (!params.buffer || params.buffer.length === 0) {
    throw new BadRequestException({
      error: 'EMPTY_FILE',
      message: 'El archivo cargado está vacío (0 bytes)',
    });
  }

  if (params.buffer.length > params.maxSizeBytes) {
    const maxMb = (params.maxSizeBytes / (1024 * 1024)).toFixed(1);
    throw new BadRequestException({
      error: 'FILE_SIZE_LIMIT_EXCEEDED',
      message: `El archivo supera el límite máximo permitido de ${maxMb} MB`,
    });
  }

  const sanitizedFilename = sanitizeOriginalFilename(params.originalFilename);
  const ext = extname(sanitizedFilename).toLowerCase();
  const extSpec = EXTENSION_TO_MIME[ext];
  if (!extSpec) {
    throw new BadRequestException({
      error: 'UNSUPPORTED_FILE_EXTENSION',
      message: `Extensión de archivo no permitida ('${ext || 'sin extensión'}'). Formatos permitidos: PDF, JPG, JPEG, PNG`,
    });
  }

  const detectedMime = detectMimeFromMagicBytes(params.buffer);
  if (!detectedMime) {
    throw new BadRequestException({
      error: 'UNSUPPORTED_FILE_SIGNATURE',
      message: 'El contenido binario del archivo no corresponde a un PDF, JPG/JPEG o PNG válido',
    });
  }

  if (detectedMime !== extSpec.mime) {
    throw new BadRequestException({
      error: 'EXTENSION_MIME_MISMATCH',
      message: `La extensión '${ext}' no coincide con el formato real del archivo (${detectedMime})`,
    });
  }

  const normalizedDeclared = normalizeDeclaredMime(params.declaredMimeType);
  if (normalizedDeclared && normalizedDeclared !== detectedMime) {
    throw new BadRequestException({
      error: 'DECLARED_MIME_MISMATCH',
      message: `El tipo MIME declarado (${normalizedDeclared}) no coincide con el contenido real (${detectedMime})`,
    });
  }

  const checksumSha256 = createHash('sha256').update(params.buffer).digest('hex');

  return {
    canonicalMimeType: detectedMime,
    canonicalExtension: extSpec.canonicalExt,
    sanitizedFilename,
    sizeBytes: params.buffer.length,
    checksumSha256,
  };
}

export function buildUniqueInternalObjectKey(params: {
  categoryFolder: string;
  fileId: string;
  versionNumber: number;
  canonicalExtension: AllowedCanonicalExtension;
  date?: Date;
}): string {
  const now = params.date ?? new Date();
  const lima = new Date(now.getTime() - 5 * 60 * 60_000);
  const yyyy = lima.getUTCFullYear();
  const mm = String(lima.getUTCMonth() + 1).padStart(2, '0');
  const safeFolder = params.categoryFolder.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'general';
  return `private/${safeFolder}/${yyyy}/${mm}/${params.fileId}/v${params.versionNumber}.${params.canonicalExtension}`;
}
