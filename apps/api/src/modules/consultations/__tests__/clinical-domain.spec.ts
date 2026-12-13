import { DiagnosisType } from '@prisma/client';
import ExcelJS from 'exceljs';
import {
  buildCie10TemplateWorkbook,
  buildMedicationsTemplateWorkbook,
  parseCie10WorkbookOrCsv,
  parseMedicationsWorkbook,
} from '../../clinical-catalogs/excel-catalog.util';
import { PrescriptionPdfService } from '../../prescriptions/prescription-pdf.service';
import {
  calculateBmi,
  parseDiagnosisTypeInput,
  toDiagnosisTypeLabel,
} from '../clinical-calculations.util';

describe('Clinical domain calculations, Excel parsers & PDF generator', () => {
  it('calculates mathematical BMI accurately without emitting clinical diagnoses', () => {
    expect(calculateBmi(78, 172)).toBe(26.37);
    expect(calculateBmi(60, 165)).toBe(22.04);
    expect(calculateBmi(null, 170)).toBeNull();
    expect(calculateBmi(70, 0)).toBeNull();
  });

  it('maps Spanish and Prisma diagnosis types accurately', () => {
    expect(parseDiagnosisTypeInput('PRESUNTIVO')).toBe(DiagnosisType.PRESUMPTIVE);
    expect(parseDiagnosisTypeInput('DEFINITIVO')).toBe(DiagnosisType.DEFINITIVE);
    expect(parseDiagnosisTypeInput('REPETITIVO')).toBe(DiagnosisType.REPEATED);
    expect(toDiagnosisTypeLabel(DiagnosisType.PRESUMPTIVE)).toBe('Presuntivo');
    expect(toDiagnosisTypeLabel(DiagnosisType.DEFINITIVE)).toBe('Definitivo');
    expect(toDiagnosisTypeLabel(DiagnosisType.REPEATED)).toBe('Repetitivo');
  });

  it('parses CIE-10 and Medications Excel workbooks built with exceljs', async () => {
    const cie10Tpl = await buildCie10TemplateWorkbook();
    expect(cie10Tpl.length).toBeGreaterThan(500);

    const medTpl = await buildMedicationsTemplateWorkbook();
    expect(medTpl.length).toBeGreaterThan(500);

    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Medicamentos');
    sheet.addRow([
      'CODIGO',
      'MEDICAMENTO',
      'NOMBRE_COMERCIAL',
      'PRESENTACION',
      'CONCENTRACION',
      'FORMA_FARMACEUTICA',
      'VIA',
      'CONTROLADO',
    ]);
    sheet.addRow([
      'MED-LOS50',
      'Losartán Potásico',
      'Cozaar',
      'Caja x 30 tabletas',
      '50 mg',
      'Tableta recubierta',
      'Oral',
      'NO',
    ]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const parsedMeds = await parseMedicationsWorkbook(buf);
    expect(parsedMeds.errors).toEqual([]);
    expect(parsedMeds.rows).toHaveLength(1);
    expect(parsedMeds.rows[0]?.code).toBe('MED-LOS50');
    expect(parsedMeds.rows[0]?.presentation).toBe('Caja x 30 tabletas');

    const cieCsv = Buffer.from(
      'CODIGO;DESCRIPCION;CAPITULO\nI10;Hipertensión esencial (primaria);IX\nJ00;Rinofaringitis aguda;X\n',
      'utf8',
    );
    const parsedCie = await parseCie10WorkbookOrCsv(cieCsv, 'cie10.csv');
    expect(parsedCie.errors).toEqual([]);
    expect(parsedCie.rows).toHaveLength(2);
    expect(parsedCie.rows[0]?.code).toBe('I10');
  });

  it('generates a valid professional prescription PDF buffer', async () => {
    const pdfService = new PrescriptionPdfService();
    const pdfBuffer = await pdfService.generatePdfBuffer({
      clinic: {
        name: 'Clínica Ambulatoria Lima',
        subtitle: 'Atención Médica Especializada',
        ruc: '20601234567',
        address: 'Av. Javier Prado 1234, San Isidro, Lima',
        phone: '(01) 444-5555',
      },
      prescriptionNumber: 'REC-20261221-TEST01',
      issuedAt: new Date('2026-12-21T10:15:00-05:00'),
      validUntil: '2027-01-20',
      generalIndications: 'Control de presión arterial matutino. Acudir a control en 30 días.',
      nextControlDate: '2027-01-20',
      patient: {
        fullName: 'María Rojas Díaz',
        medicalRecordNumber: 'HC-2026-100001',
        documentLabel: 'DNI: 45678901',
        ageLabel: '36 años',
        biologicalSex: 'FEMALE',
        activeAllergies: ['Penicilina'],
      },
      doctor: {
        fullName: 'Carlos Quispe Ramos',
        specialtyName: 'Cardiología',
        licenseType: 'CMP',
        cmpNumber: '54321',
        rneNumber: '21980',
        signatureText: 'Dr. Carlos Quispe Ramos — CMP 54321 · RNE 21980',
      },
      diagnoses: [
        { code: 'I10', description: 'Hipertensión esencial (primaria)', typeLabel: 'Definitivo' },
      ],
      items: [
        {
          sortOrder: 1,
          medicationName: 'Losartán Potásico',
          commercialName: 'Cozaar',
          presentation: 'Caja x 30 tabletas',
          concentration: '50 mg',
          pharmaceuticalForm: 'Tableta recubierta',
          dose: '1 tableta',
          frequency: 'Cada 24 horas',
          duration: '30 días',
          administrationRoute: 'Oral',
          totalQuantity: 30,
          quantityUnit: 'Tabletas',
          instructions: 'Tomar en la mañana después del desayuno',
        },
      ],
    });

    expect(pdfBuffer.length).toBeGreaterThan(1500);
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});
