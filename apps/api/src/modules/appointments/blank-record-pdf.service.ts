import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';

export interface BlankRecordPdfInput {
  clinicName: string;
  patientFullName: string;
  specialtyName: string;
  documentLabel: string;
  biologicalSex: string;
}

const BRAND_NAVY = '#163F73';
const BRAND_TEAL = '#138092';
const BRAND_GOLD = '#E7AE39';
const BRAND_STONE = '#C59B6D';
const TEXT_PRIMARY = '#142638';
const TEXT_MUTED = '#536778';
const BORDER_COLOR = '#CBD5E1';

const SUN_ANGLES = [-75, -55, -35, -15, 5, 25, 45, 65, 85, 105, 125] as const;

function formatSexLabel(sex: string): string {
  const norm = sex.trim().toUpperCase();
  if (norm === 'FEMALE' || norm === 'F' || norm === 'FEMENINO') return 'Femenino';
  if (norm === 'MALE' || norm === 'M' || norm === 'MASCULINO') return 'Masculino';
  if (norm === 'INTERSEX') return 'Intersexual';
  return 'No determinado';
}

function drawClinicEmblem(
  doc: PDFKit.PDFDocument,
  originX: number,
  originY: number,
  size: number,
): void {
  const viewMinX = 76;
  const viewMinY = 54;
  const viewWidth = 442;
  const scale = size / viewWidth;

  doc.save();
  doc.translate(originX - viewMinX * scale, originY - viewMinY * scale);
  doc.scale(scale);

  doc.roundedRect(176, 72, 96, 200, 22).fillColor(BRAND_NAVY).fill();
  doc.roundedRect(92, 148, 208, 96, 22).fillColor(BRAND_NAVY).fill();

  doc.circle(362, 138, 38).fillColor(BRAND_GOLD).fill();
  for (const deg of SUN_ANGLES) {
    doc.save();
    doc.rotate(deg, { origin: [362, 138] });
    doc.ellipse(362, 81, 4, 13).fillColor(BRAND_GOLD).fill();
    doc.restore();
  }

  doc
    .path(
      'M 176 312 L 176 254 L 246 168 L 274 192 L 334 114 L 392 192 L 424 162 L 486 244 L 486 312 Z',
    )
    .lineWidth(18)
    .lineJoin('round')
    .fillAndStroke('#FFFFFF', '#FFFFFF');

  doc
    .path(
      'M 180 314 L 180 256 L 248 172 L 274 196 L 334 118 L 392 196 L 424 166 L 482 244 L 482 314 Z',
    )
    .lineWidth(6)
    .lineJoin('round')
    .fillAndStroke(BRAND_TEAL, BRAND_TEAL);

  doc
    .path(
      'M 205 246 L 248 192 L 272 214 L 334 142 L 352 178 L 330 164 L 284 218 L 254 206 L 222 242 Z',
    )
    .fillColor('#FFFFFF')
    .fill();

  doc
    .path('M 402 204 L 424 182 L 456 220 L 424 202 L 414 222 Z')
    .fillColor('#FFFFFF')
    .fill();

  doc.save();
  doc.circle(300, 240, 176).clip();
  doc.rect(120, 310, 360, 120).fillColor('#FFFFFF').fill();
  const stones: Array<[number, number, number, number]> = [
    [135, 315, 76, 30],
    [217, 313, 60, 32],
    [283, 315, 54, 30],
    [343, 313, 68, 32],
    [417, 315, 60, 30],
    [155, 351, 52, 32],
    [213, 351, 74, 32],
    [293, 351, 64, 32],
    [363, 351, 76, 32],
    [445, 351, 40, 32],
    [195, 389, 70, 32],
    [271, 389, 62, 32],
    [339, 389, 72, 32],
  ];
  for (const [x, y, w, h] of stones) {
    doc.roundedRect(x, y, w, h, 5).fillColor(BRAND_STONE).fill();
  }
  doc.restore();

  doc
    .path('M 116 258 A 186 186 0 0 0 468 158')
    .lineWidth(20)
    .lineCap('round')
    .strokeColor(BRAND_TEAL)
    .stroke();

  doc.circle(305, 212, 14).fillColor(BRAND_TEAL).fill();
  doc
    .moveTo(305, 222)
    .lineTo(305, 412)
    .lineWidth(13)
    .lineCap('round')
    .strokeColor(BRAND_TEAL)
    .stroke();
  doc
    .path(
      'M 305 402 C 326 392, 328 370, 305 360 C 280 350, 278 326, 305 316 C 334 304, 336 276, 305 264 C 272 252, 274 228, 305 232 C 322 234, 334 234, 344 242',
    )
    .lineWidth(11)
    .lineCap('round')
    .lineJoin('round')
    .strokeColor(BRAND_TEAL)
    .stroke();
  doc.save();
  doc.rotate(14, { origin: [342, 242] });
  doc.ellipse(342, 242, 13, 8.5).fillColor(BRAND_TEAL).fill();
  doc.restore();

  doc.circle(305, 212, 9.5).fillColor('#FFFFFF').fill();
  doc
    .polygon([301, 220], [309, 220], [307, 406], [305, 418], [303, 406])
    .fillColor('#FFFFFF')
    .fill();
  doc
    .path(
      'M 305 402 C 326 392, 328 370, 305 360 C 280 350, 278 326, 305 316 C 334 304, 336 276, 305 264 C 272 252, 274 228, 305 232 C 322 234, 334 234, 344 242',
    )
    .lineWidth(5.5)
    .lineCap('round')
    .lineJoin('round')
    .strokeColor('#FFFFFF')
    .stroke();
  doc.save();
  doc.rotate(14, { origin: [342, 242] });
  doc.ellipse(342, 242, 10, 5.5).fillColor('#FFFFFF').fill();
  doc.restore();
  doc.circle(344, 240.5, 1.8).fillColor(BRAND_TEAL).fill();

  doc.restore();
}

/**
 * Genera la Hoja de Historia Clínica en blanco (A4) para flujo híbrido recepción -> triaje -> consulta:
 * - Logo de la clínica a un costado.
 * - Cabecera mínima con exactamente 4 datos: Nombre del paciente, Especialidad, DNI y Sexo.
 * - Resto de la hoja completamente en blanco para anotaciones manuales.
 */
@Injectable()
export class BlankRecordPdfService {
  async generatePdfBuffer(input: BlankRecordPdfInput): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 32, bottom: 32, left: 36, right: 36 },
        info: {
          Title: `Historia Clínica - ${input.patientFullName}`,
          Creator: input.clinicName,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('error', reject);
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      const startX = doc.page.margins.left;
      const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const topY = 28;

      // Logo de la clínica al costado izquierdo
      const logoSize = 54;
      drawClinicEmblem(doc, startX, topY + 2, logoSize);

      // Bloque de cabecera mínima con los 4 datos pedidos
      const fieldsX = startX + logoSize + 18;
      const fieldsWidth = contentWidth - logoSize - 18;
      const col1Width = Math.round(fieldsWidth * 0.62);
      const col2Width = fieldsWidth - col1Width - 12;
      const col2X = fieldsX + col1Width + 12;

      // Fila 1: Nombre del paciente | Especialidad
      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text('PACIENTE', fieldsX, topY + 2, { width: col1Width });
      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(input.patientFullName, fieldsX, topY + 12, { width: col1Width });

      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text('ESPECIALIDAD', col2X, topY + 2, { width: col2Width });
      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(input.specialtyName, col2X, topY + 12, { width: col2Width });

      // Fila 2: DNI | Sexo
      const row2Y = topY + 34;
      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text('DNI / DOCUMENTO', fieldsX, row2Y, { width: col1Width });
      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(input.documentLabel, fieldsX, row2Y + 10, { width: col1Width });

      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text('SEXO', col2X, row2Y, { width: col2Width });
      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(formatSexLabel(input.biologicalSex), col2X, row2Y + 10, { width: col2Width });

      // Línea divisoria limpia — resto de la hoja completamente en blanco
      const dividerY = topY + 66;
      doc
        .moveTo(startX, dividerY)
        .lineTo(startX + contentWidth, dividerY)
        .lineWidth(1)
        .strokeColor(BORDER_COLOR)
        .stroke();

      doc.end();
    });
  }
}
