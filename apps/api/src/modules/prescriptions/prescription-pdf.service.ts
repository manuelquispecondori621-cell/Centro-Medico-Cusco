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

const BRAND_NAVY = '#123D67';
const BRAND_NAVY_SEC = '#245B85';
const BRAND_TEAL = '#239E9C';
const BRAND_TEAL_LIGHT = '#66C6C2';
const BRAND_GOLD = '#D9B96C';
const TEXT_PRIMARY = '#172B3A';
const TEXT_SECONDARY = '#647583';
const BORDER_COLOR = '#E2E9ED';
const SURFACE_TINT = '#F5F7F8';

function formatLimaDateTime(date: Date): string {
  const parts = toLimaParts(date);
  const [yyyy, mm, dd] = parts.dateStr.split('-');
  return `${dd}/${mm}/${yyyy} ${parts.timeStr} hrs`;
}

function formatIsoDatePe(dateStr: string): string {
  const [yyyy, mm, dd] = dateStr.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Draws the vector Centro Médico Cusco shield emblem using native PDFKit vector primitives
 * (shield arc, blue medical cross, golden Andean sun, turquoise peaks, Inca stone base, Asclepius rod).
 */
function drawCentroMedicoCuscoEmblem(
  doc: PDFKit.PDFDocument,
  originX: number,
  originY: number,
  size: number,
): void {
  const scale = size / 240;
  doc.save();
  doc.translate(originX, originY);
  doc.scale(scale);

  // 1. Turquoise outer shield arc
  doc
    .path(
      'M 44 58 C 28 84, 24 128, 38 164 C 52 198, 84 218, 120 226 C 156 218, 188 198, 202 164 C 216 128, 212 84, 196 58',
    )
    .lineWidth(14)
    .lineCap('round')
    .strokeColor(BRAND_TEAL)
    .stroke();

  // 2. Blue medical cross
  doc
    .path(
      'M 96 44 L 144 44 L 152 52 L 152 88 L 184 88 L 192 96 L 192 136 L 184 144 L 152 144 L 152 178 L 144 186 L 96 186 L 88 178 L 88 144 L 56 144 L 48 136 L 48 96 L 56 88 L 88 88 L 88 52 Z',
    )
    .fillColor(BRAND_NAVY)
    .fill();

  // 3. Golden sun behind peaks
  doc.circle(120, 87, 22).fillColor(BRAND_GOLD).fill();

  // 4. Andean turquoise mountains
  doc
    .path('M 54 146 L 83 105 L 100 124 L 120 88 L 140 122 L 157 104 L 186 146 Z')
    .fillColor(BRAND_TEAL)
    .fill();
  doc.path('M 120 88 L 132 118 L 120 113 L 109 121 Z').fillColor(BRAND_TEAL_LIGHT).fill();

  // 5. Inca stone masonry base
  doc.rect(64, 147, 112, 4).fillColor(BRAND_GOLD).fill();
  doc.rect(66, 154, 33, 15).fillAndStroke(BRAND_NAVY, '#FFFFFF');
  doc.rect(101, 154, 38, 15).fillAndStroke(BRAND_NAVY_SEC, '#FFFFFF');
  doc.rect(141, 154, 33, 15).fillAndStroke(BRAND_NAVY, '#FFFFFF');
  doc.rect(74, 171, 34, 15).fillAndStroke(BRAND_NAVY_SEC, '#FFFFFF');
  doc.rect(110, 171, 20, 15).fillAndStroke(BRAND_NAVY, '#FFFFFF');
  doc.rect(132, 171, 34, 15).fillAndStroke(BRAND_NAVY_SEC, '#FFFFFF');

  // 6. Central Asclepius staff & serpent
  doc
    .moveTo(120, 74)
    .lineTo(120, 182)
    .lineWidth(6)
    .lineCap('round')
    .strokeColor('#FFFFFF')
    .stroke();
  doc.circle(120, 72, 5).fillColor(BRAND_GOLD).fill();
  doc
    .path(
      'M 111 166 C 102 158, 134 150, 131 138 C 128 126, 105 123, 107 110 C 109 98, 133 96, 131 85',
    )
    .lineWidth(4.5)
    .lineCap('round')
    .strokeColor('#FFFFFF')
    .stroke();

  doc.restore();
}

@Injectable()
export class PrescriptionPdfService {
  async generatePdfBuffer(input: PrescriptionPdfInput): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 42,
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

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const startX = doc.page.margins.left;

      // ===== 1. ENCABEZADO CORPORATIVO — CENTRO MÉDICO CUSCO =====
      doc.rect(startX, 32, pageWidth, 4).fillColor(BRAND_NAVY).fill();
      doc
        .rect(startX, 36, pageWidth * 0.72, 2)
        .fillColor(BRAND_TEAL)
        .fill();
      doc
        .rect(startX + pageWidth * 0.72, 36, pageWidth * 0.28, 2)
        .fillColor(BRAND_GOLD)
        .fill();

      doc.rect(startX, 38, pageWidth, 74).fillAndStroke('#FFFFFF', BORDER_COLOR);

      // Logotipo vectorial en encabezado
      drawCentroMedicoCuscoEmblem(doc, startX + 10, 48, 52);

      const textX = startX + 72;
      const textWidth = pageWidth - 246;
      const isDefaultCusco = input.clinic.name.trim().toLowerCase() === 'centro médico cusco';

      if (isDefaultCusco) {
        doc
          .fillColor(BRAND_NAVY_SEC)
          .font('Helvetica-Bold')
          .fontSize(8)
          .text('C E N T R O   M É D I C O', textX, 45, { width: textWidth });
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(17)
          .text('CUSCO', textX, 55, { width: textWidth });
      } else {
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(13.5)
          .text(input.clinic.name.toUpperCase(), textX, 48, { width: textWidth });
      }

      const secondaryLine =
        input.clinic.taglineVariant === 'health'
          ? 'HEALTH'
          : [input.clinic.subtitle, input.clinic.establishedLabel].filter(Boolean).join('  ·  ');

      if (secondaryLine) {
        doc
          .fillColor(BRAND_TEAL)
          .font('Helvetica-Bold')
          .fontSize(7.2)
          .text(secondaryLine, textX, 75, { width: textWidth });
      }

      const contactParts = [
        input.clinic.ruc ? `RUC: ${input.clinic.ruc}` : null,
        input.clinic.address ? `Dir.: ${input.clinic.address}` : null,
        input.clinic.phone ? `Tel.: ${input.clinic.phone}` : null,
        input.clinic.whatsapp ? `WhatsApp: ${input.clinic.whatsapp}` : null,
        input.clinic.email ? `Correo: ${input.clinic.email}` : null,
      ].filter(Boolean);

      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.2)
        .text(
          contactParts.length > 0
            ? contactParts.join('  ·  ')
            : 'Dirección / Teléfono / WhatsApp / Correo: Configurable en Ajustes Institucionales',
          textX,
          88,
          { width: textWidth },
        );

      // Caja derecha: RECETA MÉDICA y código
      doc.rect(startX + pageWidth - 166, 44, 158, 60).fillAndStroke(SURFACE_TINT, BORDER_COLOR);
      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text('RECETA MÉDICA', startX + pageWidth - 160, 50, { width: 146, align: 'right' });
      doc
        .fillColor(BRAND_TEAL)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(`N° ${input.prescriptionNumber}`, startX + pageWidth - 160, 65, {
          width: 146,
          align: 'right',
        });
      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7.6)
        .text(`Fecha: ${formatLimaDateTime(input.issuedAt)}`, startX + pageWidth - 160, 79, {
          width: 146,
          align: 'right',
        });
      if (input.validUntil) {
        doc.text(`Vigencia: ${formatIsoDatePe(input.validUntil)}`, startX + pageWidth - 160, 90, {
          width: 146,
          align: 'right',
        });
      }

      doc.y = 124;

      // ===== 2. DATOS DEL PACIENTE Y MÉDICO =====
      const boxTop = doc.y;
      const halfWidth = (pageWidth - 10) / 2;

      doc.rect(startX, boxTop, halfWidth, 78).fillAndStroke('#FFFFFF', BORDER_COLOR);
      doc
        .rect(startX + halfWidth + 10, boxTop, halfWidth, 78)
        .fillAndStroke('#FFFFFF', BORDER_COLOR);

      // Paciente
      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('DATOS DEL PACIENTE', startX + 8, boxTop + 7);
      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(input.patient.fullName, startX + 8, boxTop + 20, { width: halfWidth - 16 });
      doc
        .font('Helvetica')
        .fontSize(8.2)
        .fillColor(TEXT_SECONDARY)
        .text(
          `HC: ${input.patient.medicalRecordNumber}   ·   ${input.patient.documentLabel}`,
          startX + 8,
          boxTop + 34,
          { width: halfWidth - 16 },
        )
        .text(
          `Edad: ${input.patient.ageLabel}   ·   Sexo: ${input.patient.biologicalSex}`,
          startX + 8,
          boxTop + 47,
          { width: halfWidth - 16 },
        );
      const allergyLine =
        input.patient.activeAllergies.length > 0
          ? `Alergias: ${input.patient.activeAllergies.join(', ')}`
          : 'Alergias: Sin alergias registradas';
      doc
        .fillColor(input.patient.activeAllergies.length > 0 ? '#B91C1C' : TEXT_SECONDARY)
        .font(input.patient.activeAllergies.length > 0 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8)
        .text(allergyLine, startX + 8, boxTop + 61, { width: halfWidth - 16, ellipsis: true });

      // Médico
      const rightX = startX + halfWidth + 18;
      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('MÉDICO PRESCRIPTOR', rightX, boxTop + 7);
      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .text(`Dr(a). ${input.doctor.fullName}`, rightX, boxTop + 20, { width: halfWidth - 16 });
      doc
        .font('Helvetica')
        .fontSize(8.2)
        .fillColor(TEXT_SECONDARY)
        .text(`Especialidad: ${input.doctor.specialtyName}`, rightX, boxTop + 34, {
          width: halfWidth - 16,
        })
        .text(`${input.doctor.licenseType}: ${input.doctor.cmpNumber}`, rightX, boxTop + 47, {
          width: halfWidth - 16,
        });
      if (input.doctor.rneNumber) {
        doc.text(`RNE: ${input.doctor.rneNumber}`, rightX, boxTop + 61, {
          width: halfWidth - 16,
        });
      }

      doc.y = boxTop + 90;

      // ===== 3. DIAGNÓSTICOS CIE-10 =====
      if (input.diagnoses.length > 0) {
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .text('DIAGNÓSTICOS (CIE-10)', startX, doc.y);
        doc.moveDown(0.25);
        for (const diag of input.diagnoses) {
          doc
            .fillColor(TEXT_PRIMARY)
            .font('Helvetica')
            .fontSize(8.5)
            .text(`• [${diag.code}] ${diag.description} (${diag.typeLabel})`, startX + 6, doc.y, {
              width: pageWidth - 12,
            });
        }
        doc.moveDown(0.6);
      }

      // ===== 4. MEDICAMENTOS PRESCRITOS (Rp.) =====
      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('Rp. — MEDICAMENTOS E INDICACIONES', startX, doc.y);
      doc.moveDown(0.35);

      for (const item of input.items) {
        if (doc.y > doc.page.height - 170) {
          doc.addPage();
        }

        const itemTop = doc.y;
        const titleParts = [
          `${item.sortOrder}. ${item.medicationName}`,
          item.commercialName ? `(${item.commercialName})` : null,
          item.concentration ? `— ${item.concentration}` : null,
        ]
          .filter(Boolean)
          .join(' ');

        const subtitleParts = [
          item.pharmaceuticalForm ? `Forma: ${item.pharmaceuticalForm}` : null,
          item.presentation ? `Presentación: ${item.presentation}` : null,
          `Cantidad: ${item.totalQuantity} ${item.quantityUnit}`,
        ]
          .filter(Boolean)
          .join('  ·  ');

        const posologyLine = `Dosis: ${item.dose}  |  Vía: ${item.administrationRoute}  |  Frecuencia: ${item.frequency}  |  Duración: ${item.duration}`;

        doc
          .fillColor(TEXT_PRIMARY)
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(titleParts, startX + 10, itemTop + 6, { width: pageWidth - 18 });

        doc
          .fillColor(TEXT_SECONDARY)
          .font('Helvetica')
          .fontSize(8)
          .text(subtitleParts, startX + 10, doc.y + 1, { width: pageWidth - 18 });

        doc
          .fillColor(TEXT_PRIMARY)
          .font('Helvetica')
          .fontSize(8.5)
          .text(posologyLine, startX + 10, doc.y + 3, { width: pageWidth - 18 });

        if (item.instructions) {
          doc
            .fillColor(BRAND_NAVY_SEC)
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .text(`Indicaciones: ${item.instructions}`, startX + 10, doc.y + 2, {
              width: pageWidth - 18,
            });
        }

        const itemBottom = doc.y + 6;
        doc.rect(startX, itemTop, pageWidth, itemBottom - itemTop).stroke(BORDER_COLOR);
        doc
          .rect(startX, itemTop, 3, itemBottom - itemTop)
          .fillColor(BRAND_TEAL)
          .fill();
        doc.y = itemBottom + 6;
      }

      // ===== 5. INDICACIONES GENERALES =====
      if (input.generalIndications || input.nextControlDate) {
        if (doc.y > doc.page.height - 150) {
          doc.addPage();
        }
        doc.moveDown(0.3);
        doc
          .fillColor(BRAND_NAVY)
          .font('Helvetica-Bold')
          .fontSize(9)
          .text('INDICACIONES GENERALES', startX, doc.y);
        doc.moveDown(0.2);

        if (input.generalIndications) {
          doc
            .fillColor(TEXT_PRIMARY)
            .font('Helvetica')
            .fontSize(8.5)
            .text(input.generalIndications, startX + 4, doc.y, { width: pageWidth - 8 });
        }
        if (input.nextControlDate) {
          doc
            .moveDown(0.25)
            .fillColor(BRAND_NAVY)
            .font('Helvetica-Bold')
            .fontSize(8.5)
            .text(
              `Próximo control sugerido: ${formatIsoDatePe(input.nextControlDate)}`,
              startX + 4,
              doc.y,
            );
        }
      }

      // ===== 6. MINI CONSENTIMIENTO / CONFORMIDAD DEL PACIENTE Y FIRMAS =====
      const consentDefaultText =
        'Declaro que el médico tratante me explicó de manera clara y comprensible mi diagnóstico, el esquema terapéutico (dosis, horarios, vía y duración), posibles efectos adversos y signos de alarma, habiendo absuelto todas mis dudas. Me comprometo a seguir las indicaciones y acudir a control o emergencia ante signos de alarma.';
      const consentText = input.consent?.text?.trim() || consentDefaultText;
      const cl = input.consent?.checklist ?? {};
      const mark = (v: boolean | undefined) => (v ? '[X]' : '[ ]');
      const checklistSummary =
        `${mark(cl.explainedDiagnosis ?? input.consent?.acknowledged)} Diagnóstico   ` +
        `${mark(cl.explainedMedications ?? input.consent?.acknowledged)} Dosis y horarios   ` +
        `${mark(cl.explainedWarningSigns ?? input.consent?.acknowledged)} Signos de alarma   ` +
        `${mark(cl.answeredQuestions ?? input.consent?.acknowledged)} Dudas absueltas`;

      // Asegurar espacio suficiente para caja de conformidad + bloque de firmas (paciente + médico)
      if (doc.y > doc.page.height - 235) {
        doc.addPage();
      }

      const consentTop = Math.max(doc.y + 12, doc.page.height - 228);
      doc
        .roundedRect(startX, consentTop, pageWidth, 68, 4)
        .fillColor(SURFACE_TINT)
        .fill()
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.75)
        .stroke();

      doc
        .fillColor(BRAND_NAVY)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(
          'CONSTANCIA DE INFORMACIÓN Y CONFORMIDAD DEL PACIENTE',
          startX + 8,
          consentTop + 6,
          { width: pageWidth - 16 },
        );

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica')
        .fontSize(7.2)
        .text(consentText, startX + 8, consentTop + 17, {
          width: pageWidth - 16,
          lineGap: 1.2,
        });

      doc
        .fillColor(BRAND_NAVY_SEC)
        .font('Helvetica-Bold')
        .fontSize(7)
        .text(checklistSummary, startX + 8, consentTop + 55, {
          width: pageWidth - 16,
        });

      const sigY = consentTop + 82;

      // Columna izquierda: Firma del paciente o responsable + recuadro de huella
      const patBoxWidth = 230;
      const patX = startX;
      const thumbSize = 42;
      const patLineEndX = patX + patBoxWidth - thumbSize - 10;

      doc
        .moveTo(patX + 6, sigY + 34)
        .lineTo(patLineEndX, sigY + 34)
        .stroke(TEXT_SECONDARY);

      // Recuadro para huella dactilar
      doc
        .rect(patLineEndX + 8, sigY + 4, thumbSize, thumbSize)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.75)
        .stroke();
      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(6)
        .text('Huella', patLineEndX + 8, sigY + 48, { width: thumbSize, align: 'center' });

      const signerDisplayName =
        input.consent?.signerName?.trim() || input.patient.fullName;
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
        .text(signerDisplayName, patX + 6, sigY + 38, {
          width: patLineEndX - (patX + 6),
          align: 'center',
        });
      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7)
        .text(signerDisplayDoc, patX + 6, sigY + 49, {
          width: patLineEndX - (patX + 6),
          align: 'center',
        })
        .text(signerRoleLabel, patX + 6, sigY + 59, {
          width: patLineEndX - (patX + 6),
          align: 'center',
        });

      // Columna derecha: Firma y sello del médico
      const sigBoxWidth = 240;
      const sigX = startX + pageWidth - sigBoxWidth;

      if (input.doctor.signatureImageBuffer) {
        try {
          doc.image(input.doctor.signatureImageBuffer, sigX + 45, sigY - 12, {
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
          .fontSize(9.5)
          .text(input.doctor.signatureText, sigX, sigY + 10, {
            width: sigBoxWidth,
            align: 'center',
          });
      }

      doc
        .moveTo(sigX + 15, sigY + 34)
        .lineTo(sigX + sigBoxWidth - 15, sigY + 34)
        .stroke(BRAND_NAVY);

      doc
        .fillColor(TEXT_PRIMARY)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(`Dr(a). ${input.doctor.fullName}`, sigX, sigY + 38, {
          width: sigBoxWidth,
          align: 'center',
        });

      const licenseLine = [
        `${input.doctor.licenseType}: ${input.doctor.cmpNumber}`,
        input.doctor.rneNumber ? `RNE: ${input.doctor.rneNumber}` : null,
      ]
        .filter(Boolean)
        .join('  ·  ');

      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(8)
        .text(input.doctor.specialtyName, sigX, sigY + 50, {
          width: sigBoxWidth,
          align: 'center',
        })
        .text(licenseLine, sigX, sigY + 61, {
          width: sigBoxWidth,
          align: 'center',
        })
        .fontSize(7)
        .text('Firma y Sello Médico', sigX, sigY + 72, {
          width: sigBoxWidth,
          align: 'center',
        });

      doc
        .fillColor(TEXT_SECONDARY)
        .font('Helvetica')
        .fontSize(7)
        .text(
          `Documento emitido desde ${input.clinic.name} · ${input.prescriptionNumber}`,
          startX,
          doc.page.height - 32,
          { width: pageWidth, align: 'center' },
        );

      doc.end();
    });
  }
}
