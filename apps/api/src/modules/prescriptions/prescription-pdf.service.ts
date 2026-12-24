import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { toLimaParts } from '../appointments/lima-date.util';

export interface PrescriptionPdfInput {
  clinic: {
    name: string;
    subtitle: string;
    taglineVariant?: string;
    establishedLabel?: string;
    ruc?: string | null;
    address?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    email?: string | null;
  };
  prescriptionNumber: string;
  isPaidInPharmacy?: boolean;
  issuedAt: Date;
  validUntil: string | null;
  generalIndications: string | null;
  nextControlDate: string | null;
  patient: {
    fullName: string;
    medicalRecordNumber: string;
    documentLabel: string;
    ageLabel: string;
    biologicalSex: string;
    activeAllergies: string[];
  };
  doctor: {
    fullName: string;
    specialtyName: string;
    licenseType: string;
    cmpNumber: string;
    rneNumber: string | null;
    signatureText: string | null;
    signatureImageBuffer?: Buffer | null;
  };
  vitalSigns?: {
    weightKg: number | null;
    heightCm: number | null;
    bmi: number | null;
    systolicBpMmhg: number | null;
    diastolicBpMmhg: number | null;
    heartRateBpm: number | null;
    respiratoryRateRpm: number | null;
    temperatureCelsius: number | null;
    oxygenSaturationPct: number | null;
  } | null;
  diagnoses: Array<{ code: string; description: string; typeLabel: string }>;
  items: Array<{
    sortOrder: number;
    medicationName: string;
    commercialName: string | null;
    presentation: string | null;
    concentration: string | null;
    pharmaceuticalForm: string | null;
    dose: string;
    frequency: string;
    duration: string;
    administrationRoute: string;
    totalQuantity: number;
    quantityUnit: string;
    instructions: string | null;
  }>;
  consent?: {
    acknowledged: boolean;
    acknowledgedAt?: Date | null;
    text?: string | null;
    checklist?: Record<string, boolean> | null;
    givenBy?: string | null;
    signerName?: string | null;
    signerDocument?: string | null;
    signerRelation?: string | null;
    notes?: string | null;
  };
}

// Paleta oficial Centro Médico Cusco
const BRAND_NAVY = '#163F73';
const BRAND_NAVY_DEEP = '#0E2C52';
const BRAND_NAVY_SEC = '#245B85';
const BRAND_TEAL = '#138092';
const BRAND_TEAL_SOFT = '#EDF7F8';
const BRAND_GOLD = '#E7AE39';
const BRAND_GOLD_SOFT = '#FDF8EB';
const BRAND_STONE = '#C59B6D';

const TEXT_PRIMARY = '#142638';
const TEXT_SECONDARY = '#536778';
const TEXT_MUTED = '#7A8D9C';
const BORDER_COLOR = '#D6E1E8';
const BORDER_SUBTLE = '#E7EEF3';
const SURFACE_TINT = '#F7FAFC';
const ALERT_BG = '#FEF2F2';
const ALERT_BORDER = '#FECACA';
const ALERT_TEXT = '#991B1B';
const SAFE_BG = '#F0FDF4';
const SAFE_TEXT = '#166534';

const SUN_ANGLES = [-75, -55, -35, -15, 5, 25, 45, 65, 85, 105, 125] as const;

function formatLimaDateTime(date: Date): string {
  const parts = toLimaParts(date);
  const [yyyy, mm, dd] = parts.dateStr.split('-');
  return `${dd}/${mm}/${yyyy} ${parts.timeStr} hrs`;
}

function formatIsoDatePe(dateStr: string): string {
  const [yyyy, mm, dd] = dateStr.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

function formatBiologicalSexPe(sex: string): string {
  const normalized = sex.trim().toUpperCase();
  if (normalized === 'FEMALE' || normalized === 'F' || normalized === 'FEMENINO') {
    return 'Femenino';
  }
  if (normalized === 'MALE' || normalized === 'M' || normalized === 'MASCULINO') {
    return 'Masculino';
  }
  if (normalized === 'OTHER' || normalized === 'OTRO') {
    return 'Otro';
  }
  return sex;
}

function splitClinicName(rawName: string): { prefix: string; main: string } {
  const cleaned = rawName.trim();
  if (cleaned.toLowerCase() === 'centro médico cusco') {
    return { prefix: 'CENTRO MÉDICO', main: 'CUSCO' };
  }
  const tokens = cleaned.split(/\s+/);
  if (tokens.length >= 2) {
    return {
      prefix: tokens.slice(0, -1).join(' ').toUpperCase(),
      main: tokens[tokens.length - 1]!.toUpperCase(),
    };
  }
  return { prefix: 'CLÍNICA MÉDICA', main: cleaned.toUpperCase() };
}

/**
 * Emblema vectorial oficial de Centro Médico Cusco en PDFKit.
 * Geometría fiel al BrandSymbol oficial: cruz médica azul marino (#163F73),
 * sol andino dorado (#E7AE39) con 11 rayos, montañas andinas con nieve (#138092),
 * muro de piedra inca (#C59B6D) recortado en arco, arco envolvente y vara de Asclepio.
 */
function drawCentroMedicoCuscoEmblem(
  doc: PDFKit.PDFDocument,
  originX: number,
  originY: number,
  size: number,
  options?: { opacity?: number },
): void {
  const viewMinX = 76;
  const viewMinY = 54;
  const viewWidth = 442;
  const scale = size / viewWidth;

  doc.save();
  if (options?.opacity !== undefined) {
    doc.opacity(options.opacity);
  }
  doc.translate(originX - viewMinX * scale, originY - viewMinY * scale);
  doc.scale(scale);

  // 1. Cruz médica azul marino (esquinas redondeadas)
  doc.roundedRect(176, 72, 96, 200, 22).fillColor(BRAND_NAVY).fill();
  doc.roundedRect(92, 148, 208, 96, 22).fillColor(BRAND_NAVY).fill();

  // 2. Sol dorado con 11 rayos radiales
  doc.circle(362, 138, 38).fillColor(BRAND_GOLD).fill();
  for (const deg of SUN_ANGLES) {
    doc.save();
    doc.rotate(deg, { origin: [362, 138] });
    doc.ellipse(362, 81, 4, 13).fillColor(BRAND_GOLD).fill();
    doc.restore();
  }

  // 3. Montañas andinas con espacio negativo y nieve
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

  // 4. Muro de piedra inca recortado dentro del círculo inferior
  doc.save();
  doc.circle(300, 240, 176).clip();
  doc.rect(120, 310, 360, 120).fillColor('#FFFFFF').fill();
  const stones: Array<[number, number, number, number]> = [
    // Fila 1
    [135, 315, 76, 30],
    [217, 313, 60, 32],
    [283, 315, 54, 30],
    [343, 313, 68, 32],
    [417, 315, 60, 30],
    // Fila 2
    [155, 351, 52, 32],
    [213, 351, 74, 32],
    [293, 351, 64, 32],
    [363, 351, 76, 32],
    [445, 351, 40, 32],
    // Fila 3
    [195, 389, 70, 32],
    [271, 389, 62, 32],
    [339, 389, 72, 32],
  ];
  for (const [x, y, w, h] of stones) {
    doc.roundedRect(x, y, w, h, 5).fillColor(BRAND_STONE).fill();
  }
  doc.restore();

  // 5. Arco envolvente verde azulado
  doc
    .path('M 116 258 A 186 186 0 0 0 468 158')
    .lineWidth(20)
    .lineCap('round')
    .strokeColor(BRAND_TEAL)
    .stroke();

  // 6. Vara de Asclepio (contorno teal + interior blanco)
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

  // Interior blanco de la vara y serpiente
  doc.circle(305, 212, 9.5).fillColor('#FFFFFF').fill();
  doc.polygon([301, 220], [309, 220], [307, 406], [305, 418], [303, 406]).fillColor('#FFFFFF').fill();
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

function drawCheckbox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  checked: boolean,
): void {
  const boxSize = 8;
  doc.save();
  if (checked) {
    doc.roundedRect(x, y, boxSize, boxSize, 1.5).fillColor(BRAND_TEAL).fill();
    doc
      .moveTo(x + 1.8, y + 4.1)
      .lineTo(x + 3.4, y + 5.9)
      .lineTo(x + 6.4, y + 2.2)
      .lineWidth(1.2)
      .lineCap('round')
      .lineJoin('round')
      .strokeColor('#FFFFFF')
      .stroke();
  } else {
    doc
      .roundedRect(x, y, boxSize, boxSize, 1.5)
      .lineWidth(0.8)
      .fillAndStroke('#FFFFFF', BORDER_COLOR);
  }
  doc.restore();
}

function drawSectionHeader(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  title: string,
  badge?: string,
): number {
  doc.rect(x, y + 1, 3, 12).fillColor(BRAND_TEAL).fill();
  let cursorX = x + 9;
  if (badge) {
    doc.font('Helvetica-Bold').fontSize(9.5);
    const badgeW = doc.widthOfString(badge) + 10;
    doc.roundedRect(cursorX, y, badgeW, 14, 3).fillColor(BRAND_NAVY).fill();
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(badge, cursorX + 5, y + 2.5, { lineBreak: false });
    cursorX += badgeW + 7;
  }
  doc
    .fillColor(BRAND_NAVY)
    .font('Helvetica-Bold')
    .fontSize(9)
    .text(title, cursorX, y + 2.2, { lineBreak: false });

  doc
    .moveTo(x, y + 17)
    .lineTo(x + width, y + 17)
    .lineWidth(0.6)
    .strokeColor(BORDER_COLOR)
    .stroke();

  return y + 20;
}

@Injectable()
export class PrescriptionPdfService {
  async generatePdfBuffer(input: PrescriptionPdfInput): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 36, bottom: 48, left: 40, right: 40 },
        bufferPages: true,
        info: {
          Title: `Receta Médica ${input.prescriptionNumber}`,
          Author: `Dr(a). ${input.doctor.fullName}`,
          Subject: `Receta médica ambulatoria - ${input.patient.fullName}`,
          Creator: input.clinic.name,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('error', reject);
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      const startX = doc.page.margins.left;
      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const footerReserveY = doc.page.height - 46;

      const drawWatermark = () => {
        const wmSize = 230;
        const wmX = (doc.page.width - wmSize) / 2;
        const wmY = (doc.page.height - wmSize * 0.9) / 2 + 15;
        drawCentroMedicoCuscoEmblem(doc, wmX, wmY, wmSize, { opacity: 0.045 });
      };

      const drawContinuationHeader = () => {
        // Banda superior tricolor
        doc.rect(0, 0, doc.page.width * 0.62, 5).fillColor(BRAND_NAVY).fill();
        doc.rect(doc.page.width * 0.62, 0, doc.page.width * 0.26, 5).fillColor(BRAND_TEAL).fill();
        doc.rect(doc.page.width * 0.88, 0, doc.page.width * 0.12, 5).fillColor(BRAND_GOLD).fill();

        drawWatermark();

        drawCentroMedicoCuscoEmblem(doc, startX, 18, 28);
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(input.clinic.name.toUpperCase(), startX + 36, 20, { lineBreak: false });
        doc
          .fillColor(TEXT_SECONDARY)
          .font('Helvetica')
          .fontSize(7.5)
          .text(
            `Paciente: ${input.patient.fullName} · HC: ${input.patient.medicalRecordNumber}`,
            startX + 36,
            32,
            { width: pageWidth - 190, ellipsis: true },
          );
        doc
          .fillColor(BRAND_TEAL)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text(`RECETA N° ${input.prescriptionNumber}`, startX + pageWidth - 155, 24, {
            width: 155,
            align: 'right',
          });
        doc
          .moveTo(startX, 49)
          .lineTo(startX + pageWidth, 49)
          .lineWidth(0.75)
          .strokeColor(BORDER_COLOR)
          .stroke();

        doc.y = 60;
      };

      const ensureSpace = (neededHeight: number) => {
        if (doc.y + neededHeight > footerReserveY) {
          doc.addPage();
          drawContinuationHeader();
        }
      };

      // ===== 0. BANDA SUPERIOR INSTITUCIONAL Y MARCA DE AGUA =====
      doc.rect(0, 0, doc.page.width * 0.62, 6).fillColor(BRAND_NAVY).fill();
      doc.rect(doc.page.width * 0.62, 0, doc.page.width * 0.26, 6).fillColor(BRAND_TEAL).fill();
      doc.rect(doc.page.width * 0.88, 0, doc.page.width * 0.12, 6).fillColor(BRAND_GOLD).fill();

      drawWatermark();

      // ===== 1. MEMBRETE CLÍNICO INSTITUCIONAL =====
      const headerTop = 22;
      const rightCardWidth = 172;
      const rightCardX = startX + pageWidth - rightCardWidth;

      // Emblema oficial
      drawCentroMedicoCuscoEmblem(doc, startX, headerTop + 2, 58);

      const brandTextX = startX + 68;
      const brandTextWidth = rightCardX - brandTextX - 14;
      const { prefix, main } = splitClinicName(input.clinic.name);

      doc
        .fillColor(BRAND_NAVY_SEC)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(prefix, brandTextX, headerTop + 2, {
          width: brandTextWidth,
          characterSpacing: 1.8,
        });
      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(19)
        .text(main, brandTextX, headerTop + 12, {
          width: brandTextWidth,
          characterSpacing: 1.2,
        });

      // Barra acento teal + gold debajo del nombre
      const barY = headerTop + 34;
      doc.rect(brandTextX, barY, 92, 2.2).fillColor(BRAND_TEAL).fill();
      doc.rect(brandTextX + 95, barY, 26, 2.2).fillColor(BRAND_GOLD).fill();

      const secondaryLine =
        input.clinic.taglineVariant === 'health'
          ? 'HEALTH'
          : [input.clinic.subtitle, input.clinic.establishedLabel].filter(Boolean).join('  ·  ');

      let contactStartY = barY + 6;
      if (secondaryLine) {
        doc
          .fillColor(BRAND_TEAL)
          .font('Helvetica-Bold')
          .fontSize(6.8)
          .text(secondaryLine.toUpperCase(), brandTextX, contactStartY, {
            width: brandTextWidth,
          });
        contactStartY = doc.y + 3;
      }

      const contactLine1 = [
        input.clinic.ruc ? `RUC ${input.clinic.ruc}` : null,
        input.clinic.address ? input.clinic.address : null,
      ]
        .filter(Boolean)
        .join('  ·  ');
      const contactLine2 = [
        input.clinic.phone ? `Tel.: ${input.clinic.phone}` : null,
        input.clinic.whatsapp ? `WhatsApp: ${input.clinic.whatsapp}` : null,
        input.clinic.email ? input.clinic.email : null,
      ]
        .filter(Boolean)
        .join('  ·  ');

      doc.fillColor(TEXT_SECONDARY).font('Helvetica').fontSize(7.2);
      if (contactLine1) {
        doc.text(contactLine1, brandTextX, contactStartY, { width: brandTextWidth });
        contactStartY = doc.y + 1.5;
      }
      if (contactLine2) {
        doc.text(contactLine2, brandTextX, contactStartY, { width: brandTextWidth });
        contactStartY = doc.y + 1.5;
      }
      if (!contactLine1 && !contactLine2) {
        doc.text('Establecimiento de Salud Privado · Atención Ambulatoria Especializada', brandTextX, contactStartY, {
          width: brandTextWidth,
        });
        contactStartY = doc.y + 1.5;
      }

      // Cartela derecha: RECETA MÉDICA
      const cardHeight = 68;
      doc
        .roundedRect(rightCardX, headerTop, rightCardWidth, cardHeight, 5)
        .fillColor(SURFACE_TINT)
        .fill();
      doc
        .roundedRect(rightCardX, headerTop, rightCardWidth, cardHeight, 5)
        .lineWidth(0.75)
        .strokeColor(BORDER_COLOR)
        .stroke();

      // Franja superior de la cartela
      doc
        .roundedRect(rightCardX, headerTop, rightCardWidth, 20, 5)
        .fillColor(BRAND_NAVY)
        .fill();
      doc.rect(rightCardX, headerTop + 13, rightCardWidth, 7).fillColor(BRAND_NAVY).fill();
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .text('RECETA MÉDICA', rightCardX, headerTop + 5.5, {
          width: rightCardWidth,
          align: 'center',
          characterSpacing: 1,
        });

      doc
        .fillColor(BRAND_TEAL)
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(`N° ${input.prescriptionNumber}`, rightCardX + 8, headerTop + 26, {
          width: rightCardWidth - 16,
          align: 'center',
        });

      if (input.isPaidInPharmacy) {
        doc
          .roundedRect(rightCardX, headerTop + cardHeight + 4, rightCardWidth, 15, 3)
          .fillColor('#047857')
          .fill();
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(7.2)
          .text('PAGADO EN CAJA · RECOGER EN FARMACIA', rightCardX, headerTop + cardHeight + 8, {
            width: rightCardWidth,
            align: 'center',
          });
      }

      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.3)
        .text(`Emisión: ${formatLimaDateTime(input.issuedAt)}`, rightCardX + 8, headerTop + 41, {
          width: rightCardWidth - 16,
          align: 'center',
        });

      if (input.validUntil) {
        doc
          .fillColor(TEXT_PRIMARY)
          .font('Helvetica-Bold')
          .fontSize(7.3)
          .text(`Válida hasta: ${formatIsoDatePe(input.validUntil)}`, rightCardX + 8, headerTop + 53, {
            width: rightCardWidth - 16,
            align: 'center',
          });
      }

      const headerBottom = Math.max(contactStartY + 5, headerTop + cardHeight + 6);
      doc
        .moveTo(startX, headerBottom)
        .lineTo(startX + pageWidth, headerBottom)
        .lineWidth(1.2)
        .strokeColor(BRAND_NAVY)
        .stroke();
      doc
        .moveTo(startX, headerBottom + 2.2)
        .lineTo(startX + pageWidth, headerBottom + 2.2)
        .lineWidth(0.5)
        .strokeColor(BRAND_TEAL)
        .stroke();

      doc.y = headerBottom + 9;

      // ===== 2. FICHA DEL PACIENTE Y MÉDICO PRESCRIPTOR =====
      const infoTop = doc.y;
      const gap = 10;
      const leftW = Math.round(pageWidth * 0.56);
      const rightW = pageWidth - leftW - gap;
      const rightX = startX + leftW + gap;

      // Medir altura necesaria para ambos paneles
      const patientNameH = doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .heightOfString(input.patient.fullName, { width: leftW - 20 });
      const doctorNameText = `Dr(a). ${input.doctor.fullName}`;
      const doctorNameH = doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .heightOfString(doctorNameText, { width: rightW - 20 });

      const hasAllergies = input.patient.activeAllergies.length > 0;
      const allergyText = hasAllergies
        ? `ALERGIAS: ${input.patient.activeAllergies.join(', ')}`
        : 'Alergias: Sin alergias medicamentosas registradas';
      const allergyH = doc
        .font(hasAllergies ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(7.5)
        .heightOfString(allergyText, { width: leftW - 30 });

      const leftContentH = 16 + patientNameH + 25 + allergyH + 12;
      const rightContentH = 16 + doctorNameH + 38 + (input.doctor.rneNumber ? 11 : 0);
      const panelH = Math.max(leftContentH, rightContentH, 78);

      // Panel Izquierdo: Paciente
      doc.roundedRect(startX, infoTop, leftW, panelH, 5).fillColor('#FFFFFF').fill();
      doc
        .roundedRect(startX, infoTop, leftW, panelH, 5)
        .lineWidth(0.75)
        .strokeColor(BORDER_COLOR)
        .stroke();
      doc.rect(startX, infoTop + 6, 3, panelH - 12).fillColor(BRAND_NAVY).fill();

      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text('DATOS DEL PACIENTE', startX + 11, infoTop + 7, { characterSpacing: 0.8 });

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(input.patient.fullName, startX + 11, infoTop + 17, { width: leftW - 20 });

      const metaY = infoTop + 17 + patientNameH + 4;
      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.8)
        .text(`HC: `, startX + 11, metaY, { continued: true })
        .font('Helvetica-Bold')
        .fillColor(BRAND_NAVY)
        .text(input.patient.medicalRecordNumber, { continued: true })
        .font('Helvetica')
        .fillColor(TEXT_SECONDARY)
        .text(`   ·   ${input.patient.documentLabel}`, { width: leftW - 20 });

      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.8)
        .text(
          `Edad: ${input.patient.ageLabel}   ·   Sexo: ${formatBiologicalSexPe(input.patient.biologicalSex)}`,
          startX + 11,
          metaY + 12,
          { width: leftW - 20 },
        );

      // Banda de alergias
      const allergyBoxY = infoTop + panelH - allergyH - 12;
      doc
        .roundedRect(startX + 10, allergyBoxY, leftW - 18, allergyH + 7, 3)
        .fillColor(hasAllergies ? ALERT_BG : SAFE_BG)
        .fill();
      if (hasAllergies) {
        doc
          .roundedRect(startX + 10, allergyBoxY, leftW - 18, allergyH + 7, 3)
          .lineWidth(0.6)
          .strokeColor(ALERT_BORDER)
          .stroke();
      }
      doc
        .fillColor(hasAllergies ? ALERT_TEXT : SAFE_TEXT)
        .font(hasAllergies ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(7.4)
        .text(allergyText, startX + 15, allergyBoxY + 3.5, { width: leftW - 28 });

      // Panel Derecho: Médico Prescriptor
      doc.roundedRect(rightX, infoTop, rightW, panelH, 5).fillColor(SURFACE_TINT).fill();
      doc
        .roundedRect(rightX, infoTop, rightW, panelH, 5)
        .lineWidth(0.75)
        .strokeColor(BORDER_COLOR)
        .stroke();
      doc.rect(rightX, infoTop + 6, 3, panelH - 12).fillColor(BRAND_TEAL).fill();

      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text('MÉDICO TRATANTE', rightX + 11, infoTop + 7, { characterSpacing: 0.8 });

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(doctorNameText, rightX + 11, infoTop + 17, { width: rightW - 20 });

      const docMetaY = infoTop + 17 + doctorNameH + 4;
      doc
        .fillColor(BRAND_TEAL)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(input.doctor.specialtyName, rightX + 11, docMetaY, { width: rightW - 20 });

      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.8)
        .text(`${input.doctor.licenseType}: `, rightX + 11, docMetaY + 13, { continued: true })
        .font('Helvetica-Bold')
        .fillColor(TEXT_PRIMARY)
        .text(input.doctor.cmpNumber);

      if (input.doctor.rneNumber) {
        doc
          .fillColor(TEXT_SECONDARY)
          .font('Helvetica')
          .fontSize(7.8)
          .text(`RNE: `, rightX + 11, docMetaY + 24, { continued: true })
          .font('Helvetica-Bold')
          .fillColor(TEXT_PRIMARY)
          .text(input.doctor.rneNumber);
      }

      doc.y = infoTop + panelH + 10;

      // ===== 2.5. SIGNOS VITALES Y ANTROPOMETRÍA (PESO Y TALLA DESTACADOS) =====
      {
        const vs = input.vitalSigns;
        const weightStr = vs?.weightKg != null ? `${vs.weightKg} kg` : '___ kg';
        const heightStr = vs?.heightCm != null ? `${vs.heightCm} cm` : '___ cm';
        const bpStr =
          vs?.systolicBpMmhg != null && vs?.diastolicBpMmhg != null
            ? `${vs.systolicBpMmhg}/${vs.diastolicBpMmhg} mmHg`
            : '—';
        const hrStr = vs?.heartRateBpm != null ? `${vs.heartRateBpm} lpm` : '—';
        const rrStr = vs?.respiratoryRateRpm != null ? `${vs.respiratoryRateRpm} rpm` : '—';
        const tempStr = vs?.temperatureCelsius != null ? `${vs.temperatureCelsius} °C` : '—';
        const spo2Str = vs?.oxygenSaturationPct != null ? `${vs.oxygenSaturationPct} %` : '—';
        const bmiStr = vs?.bmi != null ? `${vs.bmi}` : '—';

        ensureSpace(56);
        doc.y = drawSectionHeader(
          doc,
          startX,
          doc.y,
          pageWidth,
          'SIGNOS VITALES Y ANTROPOMETRÍA',
        );

        const vsTop = doc.y;
        const boxH = 28;
        const cols: Array<{ label: string; value: string; highlight?: boolean }> = [
          { label: 'PESO', value: weightStr, highlight: true },
          { label: 'TALLA', value: heightStr, highlight: true },
          { label: 'IMC', value: bmiStr },
          { label: 'PA', value: bpStr },
          { label: 'FC', value: hrStr },
          { label: 'FR', value: rrStr },
          { label: 'TEMP', value: tempStr },
          { label: 'SpO₂', value: spo2Str },
        ];
        const colGap = 4;
        const colW = (pageWidth - colGap * (cols.length - 1)) / cols.length;

        cols.forEach((col, idx) => {
          const cx = startX + idx * (colW + colGap);
          doc
            .roundedRect(cx, vsTop, colW, boxH, 3.5)
            .fillColor(col.highlight ? BRAND_TEAL_SOFT : SURFACE_TINT)
            .fill();
          doc
            .roundedRect(cx, vsTop, colW, boxH, 3.5)
            .lineWidth(col.highlight ? 0.9 : 0.6)
            .strokeColor(col.highlight ? BRAND_TEAL : BORDER_COLOR)
            .stroke();

          doc
            .fillColor(col.highlight ? BRAND_TEAL : TEXT_MUTED)
            .font('Helvetica-Bold')
            .fontSize(6.2)
            .text(col.label, cx + 2, vsTop + 4, { width: colW - 4, align: 'center' });

          doc
            .fillColor(col.highlight ? BRAND_NAVY : TEXT_PRIMARY)
            .font('Helvetica-Bold')
            .fontSize(col.highlight ? 8.2 : 7.4)
            .text(col.value, cx + 2, vsTop + 14, { width: colW - 4, align: 'center' });
        });

        doc.y = vsTop + boxH + 10;
      }

      // ===== 3. DIAGNÓSTICOS (CIE-10) =====
      if (input.diagnoses.length > 0) {
        ensureSpace(40);
        doc.y = drawSectionHeader(doc, startX, doc.y, pageWidth, 'DIAGNÓSTICOS CLÍNICOS (CIE-10)');

        for (const diag of input.diagnoses) {
          const descWidth = pageWidth - 132;
          const descH = doc
            .font('Helvetica')
            .fontSize(8.2)
            .heightOfString(diag.description, { width: descWidth });
          const rowH = Math.max(descH + 4, 16);
          ensureSpace(rowH + 3);

          const rowY = doc.y;
          // Badge de código CIE-10
          doc.roundedRect(startX, rowY, 46, 14, 3).fillColor(BRAND_TEAL_SOFT).fill();
          doc
            .roundedRect(startX, rowY, 46, 14, 3)
            .lineWidth(0.5)
            .strokeColor('#B8DFE4')
            .stroke();
          doc
            .fillColor(BRAND_NAVY)
            .font('Helvetica-Bold')
            .fontSize(7.6)
            .text(diag.code, startX, rowY + 3, { width: 46, align: 'center' });

          // Descripción
          doc
            .fillColor(TEXT_PRIMARY)
            .font('Helvetica')
            .fontSize(8.2)
            .text(diag.description, startX + 54, rowY + 2.5, { width: descWidth });

          // Tipo de diagnóstico a la derecha
          const typeBadgeW = 72;
          const typeX = startX + pageWidth - typeBadgeW;
          doc
            .roundedRect(typeX, rowY + 0.5, typeBadgeW, 13, 3)
            .fillColor(SURFACE_TINT)
            .fill();
          doc
            .fillColor(TEXT_SECONDARY)
            .font('Helvetica-Bold')
            .fontSize(6.6)
            .text(diag.typeLabel.toUpperCase(), typeX, rowY + 3.5, {
              width: typeBadgeW,
              align: 'center',
            });

          doc.y = rowY + rowH + 2;
        }
        doc.y += 6;
      }

      // ===== 4. PRESCRIPCIÓN FARMACOLÓGICA (Rp.) =====
      ensureSpace(64);
      doc.y = drawSectionHeader(
        doc,
        startX,
        doc.y,
        pageWidth,
        'PRESCRIPCIÓN FARMACOLÓGICA E INDICACIONES',
        'Rp.',
      );

      for (const item of input.items) {
        const titleParts = [
          item.medicationName,
          item.commercialName ? `(${item.commercialName})` : null,
          item.concentration ? `— ${item.concentration}` : null,
        ]
          .filter(Boolean)
          .join(' ');

        const subtitleParts = [
          item.pharmaceuticalForm ? item.pharmaceuticalForm : null,
          item.presentation ? item.presentation : null,
        ]
          .filter(Boolean)
          .join('  ·  ');

        const qtyBadgeText = `Cant.: ${item.totalQuantity} ${item.quantityUnit}`;
        const qtyBadgeW = Math.max(
          doc.font('Helvetica-Bold').fontSize(7.8).widthOfString(qtyBadgeText) + 16,
          82,
        );
        const titleMaxW = pageWidth - 36 - qtyBadgeW - 10;

        const titleH = doc
          .font('Helvetica-Bold')
          .fontSize(9.6)
          .heightOfString(titleParts, { width: titleMaxW });
        const subtitleH = subtitleParts
          ? doc.font('Helvetica').fontSize(7.6).heightOfString(subtitleParts, { width: titleMaxW })
          : 0;

        // Medir altura de la fila de posología (4 columnas)
        const innerW = pageWidth - 22;
        const colW = innerW / 4;
        const posoValues = [item.dose, item.administrationRoute, item.frequency, item.duration];
        const maxValH = Math.max(
          ...posoValues.map((val) =>
            doc.font('Helvetica-Bold').fontSize(8).heightOfString(val || '—', { width: colW - 8 }),
          ),
        );
        const posoBoxH = 12 + maxValH + 5;

        const instrH = item.instructions
          ? doc
              .font('Helvetica-Oblique')
              .fontSize(7.8)
              .heightOfString(`Indicaciones: ${item.instructions}`, { width: innerW - 8 }) + 4
          : 0;

        const cardH = 6 + titleH + (subtitleH ? subtitleH + 1.5 : 0) + 4 + posoBoxH + instrH + 5;
        ensureSpace(cardH + 6);

        const cardTop = doc.y;

        // Contenedor tarjeta farmacológica
        doc.roundedRect(startX, cardTop, pageWidth, cardH, 5).fillColor('#FFFFFF').fill();
        doc
          .roundedRect(startX, cardTop, pageWidth, cardH, 5)
          .lineWidth(0.75)
          .strokeColor(BORDER_COLOR)
          .stroke();

        // Banda izquierda clínica
        doc.rect(startX, cardTop + 5, 3.5, cardH - 10).fillColor(BRAND_TEAL).fill();

        // Círculo numerador
        doc.circle(startX + 18, cardTop + 14, 8).fillColor(BRAND_NAVY).fill();
        doc
          .fillColor('#FFFFFF')
          .font('Helvetica-Bold')
          .fontSize(8)
          .text(String(item.sortOrder), startX + 10, cardTop + 10.5, {
            width: 16,
            align: 'center',
          });

        // Nombre del medicamento
        doc
          .fillColor(TEXT_PRIMARY)
          .font('Helvetica-Bold')
          .fontSize(9.6)
          .text(titleParts, startX + 32, cardTop + 8, { width: titleMaxW });

        // Pill de cantidad a la derecha
        const qtyX = startX + pageWidth - qtyBadgeW - 8;
        doc.roundedRect(qtyX, cardTop + 7, qtyBadgeW, 17, 4).fillColor(BRAND_TEAL_SOFT).fill();
        doc
          .roundedRect(qtyX, cardTop + 7, qtyBadgeW, 17, 4)
          .lineWidth(0.6)
          .strokeColor('#B8DFE4')
          .stroke();
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(7.8)
          .text(qtyBadgeText, qtyX, cardTop + 11.2, { width: qtyBadgeW, align: 'center' });

        let cursorY = cardTop + 6 + titleH + 1;
        if (subtitleParts) {
          doc
            .fillColor(TEXT_SECONDARY)
            .font('Helvetica')
            .fontSize(7.5)
            .text(subtitleParts, startX + 32, cursorY, { width: titleMaxW });
          cursorY += subtitleH + 3;
        } else {
          cursorY += 3;
        }

        // Grilla de 4 columnas de Posología
        const posoX = startX + 11;
        doc.roundedRect(posoX, cursorY, innerW, posoBoxH, 3.5).fillColor(SURFACE_TINT).fill();
        doc
          .roundedRect(posoX, cursorY, innerW, posoBoxH, 3.5)
          .lineWidth(0.5)
          .strokeColor(BORDER_SUBTLE)
          .stroke();

        const labels = ['DOSIS', 'VÍA', 'FRECUENCIA', 'DURACIÓN'];
        for (let i = 0; i < 4; i++) {
          const cx = posoX + i * colW;
          if (i > 0) {
            doc
              .moveTo(cx, cursorY + 3)
              .lineTo(cx, cursorY + posoBoxH - 3)
              .lineWidth(0.5)
              .strokeColor(BORDER_COLOR)
              .stroke();
          }
          doc
            .fillColor(TEXT_MUTED)
            .font('Helvetica-Bold')
            .fontSize(6.2)
            .text(labels[i]!, cx + 6, cursorY + 3, {
              width: colW - 10,
              characterSpacing: 0.6,
            });
          doc
            .fillColor(TEXT_PRIMARY)
            .font('Helvetica-Bold')
            .fontSize(7.9)
            .text(posoValues[i] || '—', cx + 6, cursorY + 11.5, { width: colW - 10 });
        }

        cursorY += posoBoxH + 3;

        if (item.instructions) {
          doc
            .fillColor(BRAND_NAVY_SEC)
            .font('Helvetica-Oblique')
            .fontSize(7.8)
            .text(`Indicaciones: ${item.instructions}`, posoX + 4, cursorY, {
              width: innerW - 8,
            });
        }

        doc.y = cardTop + cardH + 5;
      }

      // ===== 5. INDICACIONES GENERALES Y PRÓXIMO CONTROL =====
      if (input.generalIndications || input.nextControlDate) {
        const indText = input.generalIndications?.trim() || '';
        const indH = indText
          ? doc.font('Helvetica').fontSize(8).heightOfString(indText, { width: pageWidth - 24, lineGap: 1.2 })
          : 0;
        const controlH = input.nextControlDate ? 13 : 0;
        const boxH = 19 + indH + (indH && controlH ? 5 : 0) + controlH + 6;

        ensureSpace(boxH + 6);

        const boxTop = doc.y + 1;
        doc.roundedRect(startX, boxTop, pageWidth, boxH, 5).fillColor(BRAND_GOLD_SOFT).fill();
        doc
          .roundedRect(startX, boxTop, pageWidth, boxH, 5)
          .lineWidth(0.75)
          .strokeColor('#EED9A4')
          .stroke();
        doc.rect(startX, boxTop + 5, 3.5, boxH - 10).fillColor(BRAND_GOLD).fill();

        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(7.6)
          .text('INDICACIONES GENERALES Y RECOMENDACIONES', startX + 12, boxTop + 6, {
            characterSpacing: 0.6,
          });

        let indY = boxTop + 17;
        if (indText) {
          doc
            .fillColor(TEXT_PRIMARY)
            .font('Helvetica')
            .fontSize(8)
            .text(indText, startX + 12, indY, { width: pageWidth - 24, lineGap: 1.2 });
          indY = doc.y + 4;
        }
        if (input.nextControlDate) {
          doc
            .fillColor(BRAND_NAVY)
            .font('Helvetica-Bold')
            .fontSize(8)
            .text(
              `Próximo control médico sugerido: ${formatIsoDatePe(input.nextControlDate)}`,
              startX + 12,
              indY,
            );
        }

        doc.y = boxTop + boxH + 6;
      }

      // ===== 6. CONSTANCIA DE INFORMACIÓN Y CONFORMIDAD + FIRMAS =====
      const consentDefaultText =
        'Declaro que el médico tratante me explicó de manera clara y comprensible mi diagnóstico, el esquema terapéutico (dosis, horarios, vía y duración), posibles efectos adversos y signos de alarma, habiendo absuelto todas mis dudas. Me comprometo a seguir las indicaciones y acudir a control o emergencia ante signos de alarma.';
      const consentText = input.consent?.text?.trim() || consentDefaultText;
      const cl = input.consent?.checklist ?? {};

      const consentTextH = doc
        .font('Helvetica')
        .fontSize(7)
        .heightOfString(consentText, { width: pageWidth - 20, lineGap: 1.2 });
      const consentBoxH = 18 + consentTextH + 18;
      const signaturesH = 84;
      const totalBottomBlockH = consentBoxH + 10 + signaturesH;

      ensureSpace(totalBottomBlockH + 4);

      // Empujar bloque de conformidad y firmas hacia la zona inferior si queda espacio cómodo
      const idealBottomStart = footerReserveY - totalBottomBlockH - 4;
      const consentTop = Math.max(doc.y + 4, idealBottomStart);

      // Caja de conformidad (altura dinámica, nunca se solapa)
      doc.roundedRect(startX, consentTop, pageWidth, consentBoxH, 5).fillColor(SURFACE_TINT).fill();
      doc
        .roundedRect(startX, consentTop, pageWidth, consentBoxH, 5)
        .lineWidth(0.75)
        .strokeColor(BORDER_COLOR)
        .stroke();

      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .text(
          'CONSTANCIA DE INFORMACIÓN Y CONFORMIDAD DEL PACIENTE',
          startX + 10,
          consentTop + 6,
          { width: pageWidth - 20, characterSpacing: 0.5 },
        );

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica')
        .fontSize(7)
        .text(consentText, startX + 10, consentTop + 16, {
          width: pageWidth - 20,
          lineGap: 1.2,
        });

      // Checklist con checkboxes vectoriales
      const checkRowY = consentTop + 16 + consentTextH + 5;
      const checkItems = [
        { label: 'Diagnóstico', checked: Boolean(cl.explainedDiagnosis ?? input.consent?.acknowledged) },
        { label: 'Dosis y horarios', checked: Boolean(cl.explainedMedications ?? input.consent?.acknowledged) },
        { label: 'Signos de alarma', checked: Boolean(cl.explainedWarningSigns ?? input.consent?.acknowledged) },
        { label: 'Dudas absueltas', checked: Boolean(cl.answeredQuestions ?? input.consent?.acknowledged) },
      ];
      const checkStep = (pageWidth - 20) / checkItems.length;
      checkItems.forEach((ci, idx) => {
        const cx = startX + 10 + idx * checkStep;
        drawCheckbox(doc, cx, checkRowY, ci.checked);
        doc
          .fillColor(BRAND_NAVY_SEC)
          .font('Helvetica-Bold')
          .fontSize(7)
          .text(ci.label, cx + 12, checkRowY + 0.8, { width: checkStep - 14, lineBreak: false });
      });

      // Bloque de firmas (Paciente + Huella | Médico Prescriptor)
      const sigY = consentTop + consentBoxH + 10;

      // Columna izquierda: Firma del paciente / responsable + recuadro de huella
      const patBoxW = 242;
      const thumbSize = 44;
      const patLineEndX = startX + patBoxW - thumbSize - 12;

      doc
        .moveTo(startX + 4, sigY + 42)
        .lineTo(patLineEndX, sigY + 42)
        .lineWidth(0.75)
        .strokeColor(TEXT_SECONDARY)
        .stroke();

      // Recuadro para huella dactilar
      doc
        .roundedRect(patLineEndX + 10, sigY + 6, thumbSize, thumbSize + 4, 3)
        .lineWidth(0.75)
        .dash(2, { space: 2 })
        .strokeColor(BORDER_COLOR)
        .stroke()
        .undash();
      doc
        .fillColor(TEXT_MUTED)
        .font('Helvetica')
        .fontSize(6)
        .text('Huella dactilar', patLineEndX + 8, sigY + 54, {
          width: thumbSize + 4,
          align: 'center',
        });

      const signerDisplayName = input.consent?.signerName?.trim() || input.patient.fullName;
      const signerDisplayDoc = input.consent?.signerDocument?.trim()
        ? `Doc: ${input.consent.signerDocument.trim()}`
        : input.patient.documentLabel;
      const signerRoleLabel =
        input.consent?.givenBy === 'REPRESENTATIVE'
          ? `Firma Responsable${input.consent.signerRelation ? ` (${input.consent.signerRelation})` : ''}`
          : 'Firma del Paciente';

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(signerDisplayName, startX + 4, sigY + 46, {
          width: patLineEndX - (startX + 4),
          align: 'center',
        });
      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7)
        .text(signerDisplayDoc, startX + 4, sigY + 57, {
          width: patLineEndX - (startX + 4),
          align: 'center',
        })
        .text(signerRoleLabel, startX + 4, sigY + 67, {
          width: patLineEndX - (startX + 4),
          align: 'center',
        });

      // Columna derecha: Firma y sello médico
      const sigBoxW = 240;
      const sigX = startX + pageWidth - sigBoxW;

      if (input.doctor.signatureImageBuffer) {
        try {
          doc.image(input.doctor.signatureImageBuffer, sigX + 45, sigY - 4, {
            fit: [150, 42],
            align: 'center',
          });
        } catch {
          // Continuar con línea de firma si la imagen no es decodificable
        }
      } else if (input.doctor.signatureText) {
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Oblique')
          .fontSize(9)
          .text(input.doctor.signatureText, sigX + 8, sigY + 18, {
            width: sigBoxW - 16,
            align: 'center',
          });
      }

      doc
        .moveTo(sigX + 12, sigY + 42)
        .lineTo(sigX + sigBoxW - 12, sigY + 42)
        .lineWidth(0.9)
        .strokeColor(BRAND_NAVY)
        .stroke();

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(8.8)
        .text(`Dr(a). ${input.doctor.fullName}`, sigX, sigY + 46, {
          width: sigBoxW,
          align: 'center',
        });

      const licenseLine = [
        `${input.doctor.licenseType}: ${input.doctor.cmpNumber}`,
        input.doctor.rneNumber ? `RNE: ${input.doctor.rneNumber}` : null,
      ]
        .filter(Boolean)
        .join('  ·  ');

      doc
        .fillColor(BRAND_TEAL)
        .font('Helvetica-Bold')
        .fontSize(7.6)
        .text(input.doctor.specialtyName, sigX, sigY + 57, {
          width: sigBoxW,
          align: 'center',
        });
      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.5)
        .text(licenseLine, sigX, sigY + 67, {
          width: sigBoxW,
          align: 'center',
        })
        .fillColor(TEXT_MUTED)
        .fontSize(6.6)
        .text('FIRMA Y SELLO MÉDICO', sigX, sigY + 78, {
          width: sigBoxW,
          align: 'center',
          characterSpacing: 0.8,
        });

      // ===== 7. PIE DE PÁGINA INSTITUCIONAL EN TODAS LAS PÁGINAS =====
      const range = doc.bufferedPageRange();
      const totalPages = range.count;
      for (let i = range.start; i < range.start + totalPages; i++) {
        doc.switchToPage(i);
        const prevBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        const fY = doc.page.height - 30;

        doc
          .moveTo(startX, fY - 5)
          .lineTo(startX + pageWidth, fY - 5)
          .lineWidth(0.6)
          .strokeColor(BORDER_COLOR)
          .stroke();

        doc
          .fillColor(TEXT_MUTED)
          .font('Helvetica')
          .fontSize(6.8)
          .text(
            `${input.clinic.name} · Documento clínico confidencial (Ley N° 26842) · Receta ${input.prescriptionNumber}`,
            startX,
            fY,
            { width: pageWidth - 75, align: 'left', lineBreak: false },
          );

        doc
          .fillColor(BRAND_NAVY_DEEP)
          .font('Helvetica-Bold')
          .fontSize(6.8)
          .text(`Página ${i - range.start + 1} de ${totalPages}`, startX + pageWidth - 70, fY, {
            width: 70,
            align: 'right',
            lineBreak: false,
          });

        doc.page.margins.bottom = prevBottomMargin;
      }

      doc.end();
    });
  }
}
