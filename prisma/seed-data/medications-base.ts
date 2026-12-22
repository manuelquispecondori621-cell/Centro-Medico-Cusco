/**
 * Catálogo base de medicamentos esenciales (DCI / PNUME Perú) para consulta ambulatoria.
 * Seed idempotente (upsert por código): cuando la dueña entregue el Excel de su farmacia,
 * sus productos se importan/actualizan sin romper los existentes.
 */

import { PERU_PNUME_MEDICATIONS } from './medications-peru-pnume';

export interface MedicationSeed {
  code: string;
  genericName: string;
  commercialName?: string;
  presentation?: string;
  concentration: string;
  pharmaceuticalForm: string;
  administrationRoute: string;
  therapeuticClass: string;
  requiresPrescription?: boolean;
  isControlled?: boolean;
}

export const BASE_MEDICATIONS: MedicationSeed[] = [
  // Analgésicos, antipiréticos y AINEs
  { code: 'MED-PAR-500-TAB', genericName: 'Paracetamol', commercialName: 'Panadol', presentation: 'Caja x 100 tabletas', concentration: '500 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Analgésico / Antipirético', requiresPrescription: false },
  { code: 'MED-PAR-120-JBE', genericName: 'Paracetamol', commercialName: 'Panadol Niños', presentation: 'Frasco x 60 mL', concentration: '120 mg/5 mL', pharmaceuticalForm: 'Jarabe', administrationRoute: 'Oral', therapeuticClass: 'Analgésico / Antipirético', requiresPrescription: false },
  { code: 'MED-IBU-400-TAB', genericName: 'Ibuprofeno', commercialName: 'Doloral / Advil', presentation: 'Caja x 100 tabletas', concentration: '400 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'AINE / Analgésico', requiresPrescription: false },
  { code: 'MED-IBU-100-SUS', genericName: 'Ibuprofeno', commercialName: 'Doloral', presentation: 'Frasco x 60 mL', concentration: '100 mg/5 mL', pharmaceuticalForm: 'Suspensión', administrationRoute: 'Oral', therapeuticClass: 'AINE / Analgésico', requiresPrescription: false },
  { code: 'MED-NAP-550-TAB', genericName: 'Naproxeno sódico', commercialName: 'Apronax', presentation: 'Caja x 100 tabletas', concentration: '550 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'AINE / Analgésico' },
  { code: 'MED-DIC-1-GEL', genericName: 'Diclofenaco', commercialName: 'Voltaren', presentation: 'Tubo x 50 g', concentration: '1 %', pharmaceuticalForm: 'Gel', administrationRoute: 'Tópica', therapeuticClass: 'AINE tópico', requiresPrescription: false },
  { code: 'MED-DIC-75-AMP', genericName: 'Diclofenaco sódico', presentation: 'Ampolla x 3 mL', concentration: '75 mg/3 mL', pharmaceuticalForm: 'Solución inyectable', administrationRoute: 'Intramuscular', therapeuticClass: 'AINE / Analgésico' },
  { code: 'MED-MET-500-TAB', genericName: 'Metamizol sódico', commercialName: 'Antalgina', presentation: 'Caja x 100 tabletas', concentration: '500 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Analgésico / Antipirético' },
  { code: 'MED-CIC-10-TAB', genericName: 'Ciclobenzaprina', commercialName: 'Tensodox', presentation: 'Caja x 20 tabletas', concentration: '10 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Relajante muscular' },
  { code: 'MED-ORF-100-TAB', genericName: 'Orfenadrina citrato', commercialName: 'Norflex', presentation: 'Caja x 30 tabletas', concentration: '100 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Relajante muscular' },

  // Antibióticos
  { code: 'MED-AMO-500-CAP', genericName: 'Amoxicilina', commercialName: 'Amoxil', presentation: 'Caja x 100 cápsulas', concentration: '500 mg', pharmaceuticalForm: 'Cápsula', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Penicilina)' },
  { code: 'MED-AMO-250-SUS', genericName: 'Amoxicilina', presentation: 'Frasco x 60 mL', concentration: '250 mg/5 mL', pharmaceuticalForm: 'Suspensión', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Penicilina)' },
  { code: 'MED-AMC-875-TAB', genericName: 'Amoxicilina + Ácido clavulánico', commercialName: 'Augmentin / Clavinex', presentation: 'Caja x 14 tabletas', concentration: '875 mg/125 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Betalactámico + IBL)' },
  { code: 'MED-AZI-500-TAB', genericName: 'Azitromicina', commercialName: 'Zitromax', presentation: 'Caja x 3 tabletas', concentration: '500 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Macrólido)' },
  { code: 'MED-CLA-500-TAB', genericName: 'Claritromicina', commercialName: 'Klaricid', presentation: 'Caja x 14 tabletas', concentration: '500 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Macrólido)' },
  { code: 'MED-CIP-500-TAB', genericName: 'Ciprofloxacino', commercialName: 'Ciproxina', presentation: 'Caja x 10 tabletas', concentration: '500 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Fluoroquinolona)' },
  { code: 'MED-CEF-500-CAP', genericName: 'Cefalexina', commercialName: 'Keflex', presentation: 'Caja x 20 cápsulas', concentration: '500 mg', pharmaceuticalForm: 'Cápsula', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Cefalosporina 1.ª gen)' },
  { code: 'MED-NIT-100-CAP', genericName: 'Nitrofurantoína', commercialName: 'Macrodantina', presentation: 'Caja x 20 cápsulas', concentration: '100 mg', pharmaceuticalForm: 'Cápsula', administrationRoute: 'Oral', therapeuticClass: 'Antiséptico urinario' },
  { code: 'MED-MTZ-500-TAB', genericName: 'Metronidazol', commercialName: 'Flagyl', presentation: 'Caja x 20 tabletas', concentration: '500 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico / Antiparasitario' },
  { code: 'MED-DOX-100-TAB', genericName: 'Doxiciclina', presentation: 'Caja x 10 tabletas', concentration: '100 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antibiótico (Tetraciclina)' },

  // Respiratorio y antialérgicos
  { code: 'MED-LOR-10-TAB', genericName: 'Loratadina', commercialName: 'Clarityne', presentation: 'Caja x 10 tabletas', concentration: '10 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antihistamínico', requiresPrescription: false },
  { code: 'MED-CET-10-TAB', genericName: 'Cetirizina', commercialName: 'Zyrtec', presentation: 'Caja x 10 tabletas', concentration: '10 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antihistamínico', requiresPrescription: false },
  { code: 'MED-AMB-30-TAB', genericName: 'Ambroxol', commercialName: 'Mucosolvan', presentation: 'Caja x 20 tabletas', concentration: '30 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Mucolítico', requiresPrescription: false },
  { code: 'MED-SAL-100-INH', genericName: 'Salbutamol', commercialName: 'Ventolin', presentation: 'Inhalador x 200 dosis', concentration: '100 mcg/dosis', pharmaceuticalForm: 'Inhalador', administrationRoute: 'Inhalatoria', therapeuticClass: 'Broncodilatador' },
  { code: 'MED-NAC-09-NAS', genericName: 'Cloruro de sodio', commercialName: 'Suero fisiológico nasal', presentation: 'Frasco x 30 mL', concentration: '0.9 %', pharmaceuticalForm: 'Solución nasal', administrationRoute: 'Nasal', therapeuticClass: 'Descongestionante / Lavado nasal', requiresPrescription: false },
  { code: 'MED-PRE-20-TAB', genericName: 'Prednisona', presentation: 'Caja x 20 tabletas', concentration: '20 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Corticosteroide sistémico' },

  // Digestivo y rehidratación
  { code: 'MED-OME-20-CAP', genericName: 'Omeprazol', commercialName: 'Losec', presentation: 'Caja x 14 cápsulas', concentration: '20 mg', pharmaceuticalForm: 'Cápsula', administrationRoute: 'Oral', therapeuticClass: 'Inhibidor de bomba de protones' },
  { code: 'MED-ALMG-SUS', genericName: 'Hidróxido de aluminio + Hidróxido de magnesio', commercialName: 'Mylanta / Maalox', presentation: 'Frasco x 150 mL', concentration: '—', pharmaceuticalForm: 'Suspensión', administrationRoute: 'Oral', therapeuticClass: 'Antiácido', requiresPrescription: false },
  { code: 'MED-MTC-10-TAB', genericName: 'Metoclopramida', commercialName: 'Primperan', presentation: 'Caja x 20 tabletas', concentration: '10 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antiemético / Procinético' },
  { code: 'MED-SRO-SOB', genericName: 'Sales de rehidratación oral', commercialName: 'Electrolight / SRO OMS', presentation: 'Sobre x 20.5 g', concentration: 'Sobre', pharmaceuticalForm: 'Polvo', administrationRoute: 'Oral', therapeuticClass: 'Rehidratación oral', requiresPrescription: false },
  { code: 'MED-ZIN-20-TAB', genericName: 'Zinc', presentation: 'Caja x 20 tabletas', concentration: '20 mg', pharmaceuticalForm: 'Tableta dispersable', administrationRoute: 'Oral', therapeuticClass: 'Suplemento mineral', requiresPrescription: false },
  { code: 'MED-LAC-JBE', genericName: 'Lactulosa', commercialName: 'Duphalac', presentation: 'Frasco x 180 mL', concentration: '3.35 g/5 mL', pharmaceuticalForm: 'Jarabe', administrationRoute: 'Oral', therapeuticClass: 'Laxante osmótico', requiresPrescription: false },
  { code: 'MED-HIO-10-TAB', genericName: 'Hioscina N-butilbromuro', commercialName: 'Buscapina', presentation: 'Caja x 20 tabletas', concentration: '10 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antiespasmódico' },

  // Urinario / Ginecológico / Antiparasitario / Antifúngico
  { code: 'MED-FEN-200-TAB', genericName: 'Fenazopiridina', commercialName: 'Urovalidin', presentation: 'Caja x 20 tabletas', concentration: '200 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Analgésico urinario' },
  { code: 'MED-ALB-400-TAB', genericName: 'Albendazol', commercialName: 'Zentel', presentation: 'Caja x 2 tabletas', concentration: '400 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antiparasitario' },
  { code: 'MED-FLU-150-CAP', genericName: 'Fluconazol', commercialName: 'Diflucan', presentation: 'Caja x 1 cápsula', concentration: '150 mg', pharmaceuticalForm: 'Cápsula', administrationRoute: 'Oral', therapeuticClass: 'Antifúngico sistémico' },
  { code: 'MED-CLO-1-CRM', genericName: 'Clotrimazol', commercialName: 'Canesten', presentation: 'Tubo x 20 g', concentration: '1 %', pharmaceuticalForm: 'Crema', administrationRoute: 'Tópica', therapeuticClass: 'Antifúngico tópico', requiresPrescription: false },

  // Dermatología y oftalmología
  { code: 'MED-HID-1-CRM', genericName: 'Hidrocortisona', presentation: 'Tubo x 15 g', concentration: '1 %', pharmaceuticalForm: 'Crema', administrationRoute: 'Tópica', therapeuticClass: 'Corticosteroide tópico' },
  { code: 'MED-TOB-03-COL', genericName: 'Tobramicina', commercialName: 'Tobrex', presentation: 'Frasco gotero x 5 mL', concentration: '0.3 %', pharmaceuticalForm: 'Colirio', administrationRoute: 'Oftálmica', therapeuticClass: 'Antibiótico oftálmico' },

  // Cardiovascular, metabólico, altura y suplementos
  { code: 'MED-LOS-50-TAB', genericName: 'Losartán', commercialName: 'Cozaar', presentation: 'Caja x 30 tabletas', concentration: '50 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antihipertensivo (ARA-II)' },
  { code: 'MED-AML-5-TAB', genericName: 'Amlodipino', commercialName: 'Norvasc', presentation: 'Caja x 30 tabletas', concentration: '5 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antihipertensivo (Calcioantagonista)' },
  { code: 'MED-ENA-10-TAB', genericName: 'Enalapril', presentation: 'Caja x 30 tabletas', concentration: '10 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antihipertensivo (IECA)' },
  { code: 'MED-MTF-850-TAB', genericName: 'Metformina', commercialName: 'Glucophage', presentation: 'Caja x 30 tabletas', concentration: '850 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antidiabético oral' },
  { code: 'MED-ATO-20-TAB', genericName: 'Atorvastatina', commercialName: 'Lipitor', presentation: 'Caja x 30 tabletas', concentration: '20 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Hipolipemiante (Estatina)' },
  { code: 'MED-LEV-50-TAB', genericName: 'Levotiroxina sódica', commercialName: 'Eutirox', presentation: 'Caja x 50 tabletas', concentration: '50 mcg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Hormona tiroidea' },
  { code: 'MED-ACE-250-TAB', genericName: 'Acetazolamida', commercialName: 'Diamox', presentation: 'Caja x 10 tabletas', concentration: '250 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Inhibidor anhidrasa carbónica (Mal de altura)' },
  { code: 'MED-FER-300-TAB', genericName: 'Sulfato ferroso', presentation: 'Caja x 100 tabletas', concentration: '300 mg (60 mg hierro elemental)', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Antianémico / Suplemento hierro', requiresPrescription: false },
  { code: 'MED-ACF-5-TAB', genericName: 'Ácido fólico', presentation: 'Caja x 30 tabletas', concentration: '5 mg', pharmaceuticalForm: 'Tableta', administrationRoute: 'Oral', therapeuticClass: 'Vitamina / Antianémico', requiresPrescription: false },
  ...PERU_PNUME_MEDICATIONS,
];
