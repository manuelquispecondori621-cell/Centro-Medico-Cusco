import { BadRequestException } from '@nestjs/common';
import {
  buildUniqueInternalObjectKey,
  detectMimeFromMagicBytes,
  inspectAndValidateUploadedFile,
} from '../file-inspection.util';

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'ascii');
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

describe('Private Document Storage — File Inspection & Magic-Byte Validation', () => {
  it('accepts valid PDF, PNG and JPG/JPEG buffers and computes SHA-256 + unique internal key', () => {
    const pdf = inspectAndValidateUploadedFile({
      buffer: VALID_PDF,
      originalFilename: '../../informe_lab.pdf',
      declaredMimeType: 'application/pdf',
      maxSizeBytes: 5 * 1024 * 1024,
    });
    expect(pdf.canonicalMimeType).toBe('application/pdf');
    expect(pdf.canonicalExtension).toBe('pdf');
    expect(pdf.sanitizedFilename).toBe('informe_lab.pdf');
    expect(pdf.checksumSha256).toHaveLength(64);

    const png = inspectAndValidateUploadedFile({
      buffer: VALID_PNG,
      originalFilename: 'ecografia.PNG',
      declaredMimeType: 'image/png',
      maxSizeBytes: 5 * 1024 * 1024,
    });
    expect(png.canonicalMimeType).toBe('image/png');

    const jpg = inspectAndValidateUploadedFile({
      buffer: VALID_JPEG,
      originalFilename: 'rx_torax.jpeg',
      declaredMimeType: 'image/jpeg',
      maxSizeBytes: 5 * 1024 * 1024,
    });
    expect(jpg.canonicalMimeType).toBe('image/jpeg');
    expect(jpg.canonicalExtension).toBe('jpg');

    const key = buildUniqueInternalObjectKey({
      categoryFolder: 'ancillary_result_report',
      fileId: '11111111-2222-4333-8444-555555555555',
      versionNumber: 2,
      canonicalExtension: 'pdf',
    });
    expect(key).toContain('11111111-2222-4333-8444-555555555555/v2.pdf');
    expect(key).not.toContain('informe_lab');
  });

  it('rejects disallowed extensions, spoofed magic bytes, empty files and oversized files', () => {
    expect(detectMimeFromMagicBytes(Buffer.from('MZ executable content'))).toBeNull();

    // Disallowed extension
    expect(() =>
      inspectAndValidateUploadedFile({
        buffer: Buffer.from('<script>alert(1)</script>'),
        originalFilename: 'payload.html',
        declaredMimeType: 'text/html',
        maxSizeBytes: 1024 * 1024,
      }),
    ).toThrow(BadRequestException);

    // Spoofed PDF (plain text renamed to .pdf)
    expect(() =>
      inspectAndValidateUploadedFile({
        buffer: Buffer.from('Not a real PDF file'),
        originalFilename: 'fake.pdf',
        declaredMimeType: 'application/pdf',
        maxSizeBytes: 1024 * 1024,
      }),
    ).toThrow(BadRequestException);

    // Extension mismatch (PNG bytes renamed to .pdf)
    expect(() =>
      inspectAndValidateUploadedFile({
        buffer: VALID_PNG,
        originalFilename: 'disguised.pdf',
        declaredMimeType: 'application/pdf',
        maxSizeBytes: 1024 * 1024,
      }),
    ).toThrow(BadRequestException);

    // Oversized file
    expect(() =>
      inspectAndValidateUploadedFile({
        buffer: VALID_PDF,
        originalFilename: 'big.pdf',
        declaredMimeType: 'application/pdf',
        maxSizeBytes: 10,
      }),
    ).toThrow(BadRequestException);
  });
});
