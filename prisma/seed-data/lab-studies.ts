/**
 * Catálogo de exámenes de laboratorio e imágenes estilo hoja hospitalaria (MINSA / EsSalud / clínicas Perú)
 * organizado por secciones para marcar con casillas (check), más perfiles/paneles rápidos.
 */

export type StudyType =
  | 'LABORATORIO'
  | 'ECOGRAFIA'
  | 'RADIOGRAFIA'
  | 'TOMOGRAFIA'
  | 'RESONANCIA'
  | 'CARDIOLOGIA'
  | 'ENDOSCOPIA'
  | 'ANATOMIA_PATOLOGICA'
  | 'PROCEDIMIENTOS'
  | 'OTROS';

export interface StudySeed {
  code: string;
  name: string;
  ancillaryType: StudyType;
  section: string;
  sectionLabel: string;
  specimen?: string;
  preparation?: string;
  requiresFasting?: boolean;
  isCommon?: boolean;
  keywords?: string[];
  sortOrder?: number;
}

export interface PanelSeed {
  code: string;
  name: string;
  description?: string;
  ancillaryType: StudyType;
  keywords?: string[];
  studyCodes: string[];
}

const SANGRE = 'Sangre venosa';
const ORINA = 'Orina';
const HECES = 'Heces';
const AYUNO = 'Ayuno de 8 a 12 horas';
const ORINA_PREP = 'Primera orina de la mañana, chorro medio';

export const STUDY_SEEDS: StudySeed[] = [
  // ==================== HEMATOLOGÍA ====================
  { code: 'HEMOGRAMA_COMPLETO', name: 'Hemograma completo (automatizado)', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, isCommon: true, keywords: ['hemograma', 'biometria hematica', 'cbc', 'globulos'], sortOrder: 1 },
  { code: 'HEMOGLOBINA_HEMATOCRITO', name: 'Hemoglobina y Hematocrito', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, isCommon: true, keywords: ['hb', 'hto', 'anemia', 'hemoglobina'], sortOrder: 2 },
  { code: 'RECUENTO_PLAQUETAS', name: 'Recuento de plaquetas', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, keywords: ['plaquetas', 'dengue'], sortOrder: 3 },
  { code: 'RETICULOCITOS', name: 'Recuento de reticulocitos', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, keywords: ['reticulocitos', 'anemia'], sortOrder: 4 },
  { code: 'VSG', name: 'Velocidad de sedimentación globular (VSG)', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, isCommon: true, keywords: ['vsg', 'eritrosedimentacion', 'inflamacion'], sortOrder: 5 },
  { code: 'GRUPO_FACTOR_RH', name: 'Grupo sanguíneo y Factor Rh', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, isCommon: true, keywords: ['grupo', 'rh', 'tipo de sangre'], sortOrder: 6 },
  { code: 'FROTIS_SANGRE_PERIFERICA', name: 'Lámina / frotis de sangre periférica', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, keywords: ['frotis', 'lamina periferica'], sortOrder: 7 },
  { code: 'GOTA_GRUESA', name: 'Gota gruesa y frotis (Malaria)', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, keywords: ['malaria', 'paludismo', 'gota gruesa'], sortOrder: 8 },
  { code: 'TEST_COOMBS_DIRECTO', name: 'Prueba de Coombs directo', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, keywords: ['coombs'], sortOrder: 9 },

  // ==================== COAGULACIÓN ====================
  { code: 'TP_INR', name: 'Tiempo de protrombina (TP / INR)', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, isCommon: true, keywords: ['tp', 'inr', 'protrombina', 'coagulacion', 'preoperatorio'], sortOrder: 1 },
  { code: 'TTPA', name: 'Tiempo de tromboplastina parcial activada (TTPa)', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, isCommon: true, keywords: ['ttpa', 'tpt', 'coagulacion', 'preoperatorio'], sortOrder: 2 },
  { code: 'TIEMPO_COAGULACION_SANGRIA', name: 'Tiempo de coagulación y sangría', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, keywords: ['tc', 'ts', 'sangria'], sortOrder: 3 },
  { code: 'FIBRINOGENO', name: 'Fibrinógeno', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, keywords: ['fibrinogeno'], sortOrder: 4 },
  { code: 'DIMERO_D', name: 'Dímero D', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, keywords: ['dimero d', 'trombosis', 'tvp', 'tep'], sortOrder: 5 },

  // ==================== BIOQUÍMICA ====================
  { code: 'GLUCOSA_BASAL', name: 'Glucosa basal', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['glucosa', 'glicemia', 'azucar', 'diabetes'], sortOrder: 1 },
  { code: 'GLUCOSA_POSTPRANDIAL', name: 'Glucosa postprandial (2 h)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: '2 horas después de desayuno habitual', keywords: ['postprandial', 'glucosa'], sortOrder: 2 },
  { code: 'TOLERANCIA_GLUCOSA', name: 'Prueba de tolerancia oral a la glucosa (75 g)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['ptog', 'curva glucosa'], sortOrder: 3 },
  { code: 'HBA1C', name: 'Hemoglobina glicosilada (HbA1c)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, isCommon: true, keywords: ['hba1c', 'glicosilada', 'diabetes'], sortOrder: 4 },
  { code: 'UREA', name: 'Urea sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['urea', 'renal', 'rinon'], sortOrder: 5 },
  { code: 'CREATININA', name: 'Creatinina sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, isCommon: true, keywords: ['creatinina', 'renal', 'rinon'], sortOrder: 6 },
  { code: 'ACIDO_URICO', name: 'Ácido úrico', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['acido urico', 'gota'], sortOrder: 7 },
  { code: 'PROTEINAS_TOTALES_FRACC', name: 'Proteínas totales y fraccionadas (Albúmina / Globulina)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['proteinas', 'albumina', 'hepatico'], sortOrder: 8 },
  { code: 'BILIRRUBINAS_TF', name: 'Bilirrubinas totales y fraccionadas (Directa / Indirecta)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['bilirrubina', 'ictericia', 'hepatico'], sortOrder: 9 },
  { code: 'TGO_AST', name: 'Transaminasa TGO (AST)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['tgo', 'ast', 'transaminasas', 'hepatico'], sortOrder: 10 },
  { code: 'TGP_ALT', name: 'Transaminasa TGP (ALT)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['tgp', 'alt', 'transaminasas', 'hepatico'], sortOrder: 11 },
  { code: 'FOSFATASA_ALCALINA', name: 'Fosfatasa alcalina (FA)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['fosfatasa alcalina', 'hepatico', 'colestasis'], sortOrder: 12 },
  { code: 'GGT', name: 'Gamma glutamil transferasa (GGT)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['ggt', 'hepatico'], sortOrder: 13 },
  { code: 'AMILASA', name: 'Amilasa sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, keywords: ['amilasa', 'pancreas', 'pancreatitis'], sortOrder: 14 },
  { code: 'LIPASA', name: 'Lipasa sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, keywords: ['lipasa', 'pancreas', 'pancreatitis'], sortOrder: 15 },
  { code: 'LDH', name: 'Deshidrogenasa láctica (LDH)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, keywords: ['ldh'], sortOrder: 16 },
  { code: 'CPK_TOTAL', name: 'Creatina fosfoquinasa (CPK total)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, keywords: ['cpk', 'ck', 'musculo'], sortOrder: 17 },
  { code: 'CK_MB', name: 'CK-MB', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, keywords: ['ck-mb', 'infarto', 'cardiaco'], sortOrder: 18 },
  { code: 'TROPONINA_I', name: 'Troponina I / T', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, keywords: ['troponina', 'infarto', 'dolor toracico'], sortOrder: 19 },
  { code: 'PCR_CUANTITATIVA', name: 'Proteína C Reactiva (PCR) cuantitativa', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, isCommon: true, keywords: ['pcr', 'inflamacion', 'infeccion'], sortOrder: 20 },

  // ==================== PERFIL LIPÍDICO ====================
  { code: 'COLESTEROL_TOTAL', name: 'Colesterol total', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['colesterol', 'lipidos'], sortOrder: 1 },
  { code: 'COLESTEROL_HDL', name: 'Colesterol HDL', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['hdl', 'colesterol', 'lipidos'], sortOrder: 2 },
  { code: 'COLESTEROL_LDL', name: 'Colesterol LDL', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['ldl', 'colesterol', 'lipidos'], sortOrder: 3 },
  { code: 'COLESTEROL_VLDL', name: 'Colesterol VLDL', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['vldl', 'lipidos'], sortOrder: 4 },
  { code: 'TRIGLICERIDOS', name: 'Triglicéridos', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, isCommon: true, keywords: ['trigliceridos', 'lipidos'], sortOrder: 5 },

  // ==================== ELECTROLITOS ====================
  { code: 'SODIO_SERICO', name: 'Sodio sérico (Na+)', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, keywords: ['sodio', 'na', 'electrolitos'], sortOrder: 1 },
  { code: 'POTASIO_SERICO', name: 'Potasio sérico (K+)', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, keywords: ['potasio', 'k', 'electrolitos'], sortOrder: 2 },
  { code: 'CLORO_SERICO', name: 'Cloro sérico (Cl-)', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, keywords: ['cloro', 'cl', 'electrolitos'], sortOrder: 3 },
  { code: 'CALCIO_SERICO', name: 'Calcio sérico total', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, keywords: ['calcio', 'ca'], sortOrder: 4 },
  { code: 'FOSFORO_SERICO', name: 'Fósforo sérico', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, keywords: ['fosforo'], sortOrder: 5 },
  { code: 'MAGNESIO_SERICO', name: 'Magnesio sérico', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, keywords: ['magnesio'], sortOrder: 6 },

  // ==================== ORINA ====================
  { code: 'EXAMEN_COMPLETO_ORINA', name: 'Examen completo de orina (EGO / sedimento)', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: ORINA_PREP, isCommon: true, keywords: ['ego', 'orina', 'itu', 'sedimento'], sortOrder: 1 },
  { code: 'UROCULTIVO_ANTIBIOGRAMA', name: 'Urocultivo + antibiograma', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: 'Frasco estéril, chorro medio, previo a antibiótico', isCommon: true, keywords: ['urocultivo', 'itu', 'orina'], sortOrder: 2 },
  { code: 'MICROALBUMINURIA', name: 'Microalbuminuria (relación albúmina/creatinina)', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, keywords: ['microalbuminuria', 'diabetes', 'renal'], sortOrder: 3 },
  { code: 'PROTEINURIA_24H', name: 'Proteinuria en orina de 24 horas', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: 'Orina 24 h', keywords: ['proteinuria', 'renal'], sortOrder: 4 },
  { code: 'DEPURACION_CREATININA', name: 'Depuración de creatinina en 24 horas', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: 'Orina 24 h + sangre', keywords: ['depuracion', 'clearance', 'renal'], sortOrder: 5 },
  { code: 'TEST_EMBARAZO_ORINA', name: 'Test de embarazo en orina (Beta-HCG cualitativa)', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, isCommon: true, keywords: ['embarazo', 'hcg', 'gestacion'], sortOrder: 6 },

  // ==================== PARASITOLOGÍA Y HECES ====================
  { code: 'PARASITOLOGICO_SERIADO', name: 'Examen parasitológico seriado en heces (x 3)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, isCommon: true, keywords: ['parasitologico', 'heces', 'parasitos', 'eda'], sortOrder: 1 },
  { code: 'PARASITOLOGICO_SIMPLE', name: 'Examen parasitológico simple en heces', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, keywords: ['parasitologico', 'heces'], sortOrder: 2 },
  { code: 'TEST_GRAHAM', name: 'Test de Graham (oxiuros)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: 'Cinta adhesiva perianal', preparation: 'Tomar en la mañana antes de asearse', keywords: ['graham', 'oxiuros', 'picazon anal'], sortOrder: 3 },
  { code: 'REACCION_INFLAMATORIA_HECES', name: 'Reacción inflamatoria en heces (leucocitos fecales)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, isCommon: true, keywords: ['reaccion inflamatoria', 'heces', 'diarrea', 'eda'], sortOrder: 4 },
  { code: 'THEVENON_SANGRE_OCULTA', name: 'Sangre oculta en heces (Thevenon)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, keywords: ['thevenon', 'sangre oculta', 'heces'], sortOrder: 5 },
  { code: 'COPROCULTIVO', name: 'Coprocultivo + antibiograma', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, keywords: ['coprocultivo', 'diarrea'], sortOrder: 6 },
  { code: 'HPYLORI_ANTIGENO_HECES', name: 'Helicobacter pylori (antígeno en heces)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'Suspender IBP/antibióticos 14 días antes si es posible', isCommon: true, keywords: ['helicobacter', 'pylori', 'gastritis'], sortOrder: 7 },
  { code: 'ROTAVIRUS_ADENOVIRUS_HECES', name: 'Rotavirus / Adenovirus en heces', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, keywords: ['rotavirus', 'diarrea'], sortOrder: 8 },

  // ==================== SEROLOGÍA E INMUNOLOGÍA ====================
  { code: 'RPR_VDRL', name: 'RPR / VDRL (Sífilis)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, isCommon: true, keywords: ['vdrl', 'rpr', 'sifilis', 'ets', 'prenatal'], sortOrder: 1 },
  { code: 'VIH_PRUEBA_RAPIDA', name: 'VIH 1/2 (Prueba rápida / ELISA)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, isCommon: true, keywords: ['vih', 'hiv', 'ets', 'prenatal'], sortOrder: 2 },
  { code: 'HBSAG', name: 'Hepatitis B — Antígeno de superficie (HBsAg)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, isCommon: true, keywords: ['hepatitis b', 'hbsag', 'ets', 'prenatal'], sortOrder: 3 },
  { code: 'ANTI_HCV', name: 'Hepatitis C — Anticuerpos (Anti-HCV)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['hepatitis c', 'hcv'], sortOrder: 4 },
  { code: 'HEPATITIS_A_IGM', name: 'Hepatitis A — IgM', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['hepatitis a'], sortOrder: 5 },
  { code: 'FACTOR_REUMATOIDEO', name: 'Factor reumatoideo (FR)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['factor reumatoideo', 'artritis'], sortOrder: 6 },
  { code: 'ANTI_CCP', name: 'Anticuerpos anti-CCP', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['ccp', 'artritis reumatoide'], sortOrder: 7 },
  { code: 'ASO', name: 'Antiestreptolisina O (ASO)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['aso', 'estreptococo'], sortOrder: 8 },
  { code: 'ANA', name: 'Anticuerpos antinucleares (ANA)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['ana', 'lupus', 'autoinmune'], sortOrder: 9 },
  { code: 'AGLUTINACIONES_WIDAL', name: 'Aglutinaciones febriles (Tifoidea / Brucella)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['widal', 'aglutinaciones', 'tifoidea', 'brucella'], sortOrder: 10 },
  { code: 'DENGUE_NS1_IGM_IGG', name: 'Dengue (Antígeno NS1 / IgM / IgG)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['dengue', 'ns1', 'fiebre'], sortOrder: 11 },
  { code: 'COVID_ANTIGENO', name: 'COVID-19 (Prueba antigénica hisopado nasofaríngeo)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: 'Hisopado nasofaríngeo', keywords: ['covid', 'sars', 'antigeno'], sortOrder: 12 },
  { code: 'INFLUENZA_ANTIGENO', name: 'Influenza A / B (Prueba rápida)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: 'Hisopado nasofaríngeo', keywords: ['influenza', 'gripe'], sortOrder: 13 },
  { code: 'HPYLORI_ANTICUERPOS', name: 'Helicobacter pylori (Anticuerpos IgG / IgM)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['helicobacter', 'pylori'], sortOrder: 14 },
  { code: 'TORCH_PERFIL', name: 'Perfil TORCH (Toxoplasma, Rubéola, CMV, Herpes)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, keywords: ['torch', 'toxoplasma', 'prenatal'], sortOrder: 15 },

  // ==================== HORMONAS ====================
  { code: 'TSH', name: 'TSH (Hormona estimulante de tiroides)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, isCommon: true, keywords: ['tsh', 'tiroides', 'hipotiroidismo'], sortOrder: 1 },
  { code: 'T4_LIBRE', name: 'T4 libre (Tiroxina libre)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, isCommon: true, keywords: ['t4', 'tiroides'], sortOrder: 2 },
  { code: 'T3_TOTAL', name: 'T3 total / libre', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['t3', 'tiroides'], sortOrder: 3 },
  { code: 'ANTI_TPO', name: 'Anticuerpos anti-TPO (tiroperoxidasa)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['tpo', 'hashimoto', 'tiroides'], sortOrder: 4 },
  { code: 'BETA_HCG_CUANTITATIVA', name: 'Beta-HCG cuantitativa en sangre', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['hcg', 'embarazo', 'beta'], sortOrder: 5 },
  { code: 'PROLACTINA', name: 'Prolactina', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'Reposo 30 min, en ayunas', keywords: ['prolactina'], sortOrder: 6 },
  { code: 'FSH', name: 'FSH (Hormona folículo estimulante)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['fsh', 'ovario', 'menopausia'], sortOrder: 7 },
  { code: 'LH', name: 'LH (Hormona luteinizante)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['lh', 'sop'], sortOrder: 8 },
  { code: 'ESTRADIOL', name: 'Estradiol (E2)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['estradiol'], sortOrder: 9 },
  { code: 'PROGESTERONA', name: 'Progesterona', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, keywords: ['progesterona'], sortOrder: 10 },
  { code: 'TESTOSTERONA_TOTAL', name: 'Testosterona total', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'Tomar antes de las 9:00 a. m.', keywords: ['testosterona'], sortOrder: 11 },
  { code: 'CORTISOL_AM', name: 'Cortisol basal (8:00 a. m.)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'Tomar a las 8:00 a. m.', keywords: ['cortisol'], sortOrder: 12 },
  { code: 'INSULINA_BASAL', name: 'Insulina basal (HOMA-IR)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['insulina', 'homa', 'resistencia'], sortOrder: 13 },

  // ==================== VITAMINAS Y HIERRO ====================
  { code: 'FERRITINA', name: 'Ferritina sérica', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, isCommon: true, keywords: ['ferritina', 'anemia', 'hierro'], sortOrder: 1 },
  { code: 'HIERRO_SERICO', name: 'Hierro sérico', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: AYUNO, requiresFasting: true, keywords: ['hierro', 'anemia'], sortOrder: 2 },
  { code: 'TIBC_TRANSFERRINA', name: 'Transferrina / TIBC', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, keywords: ['transferrina', 'tibc', 'anemia'], sortOrder: 3 },
  { code: 'VITAMINA_B12', name: 'Vitamina B12', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, keywords: ['b12', 'vitamina', 'anemia'], sortOrder: 4 },
  { code: 'ACIDO_FOLICO', name: 'Ácido fólico (Folato sérico)', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, keywords: ['folico', 'folato', 'anemia'], sortOrder: 5 },
  { code: 'VITAMINA_D', name: 'Vitamina D (25-OH)', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, keywords: ['vitamina d', 'osteoporosis'], sortOrder: 6 },

  // ==================== MARCADORES TUMORALES ====================
  { code: 'PSA_TOTAL', name: 'PSA total (Antígeno prostático específico)', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: 'Evitar eyaculación/ciclismo 48 h antes', keywords: ['psa', 'prostata'], sortOrder: 1 },
  { code: 'PSA_LIBRE', name: 'PSA libre', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, keywords: ['psa', 'prostata'], sortOrder: 2 },
  { code: 'CA_125', name: 'CA 125', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, keywords: ['ca 125', 'ovario'], sortOrder: 3 },
  { code: 'CA_19_9', name: 'CA 19-9', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, keywords: ['ca 19-9', 'pancreas'], sortOrder: 4 },
  { code: 'CEA', name: 'Antígeno carcinoembrionario (CEA)', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, keywords: ['cea', 'colon'], sortOrder: 5 },
  { code: 'AFP', name: 'Alfa-fetoproteína (AFP)', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, keywords: ['afp', 'higado'], sortOrder: 6 },

  // ==================== MICROBIOLOGÍA Y CITOLOGÍA ====================
  { code: 'BK_ESPUTO', name: 'Baciloscopía de esputo (BK x 2)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Esputo', preparation: 'Muestra matutina en frasco estéril', isCommon: true, keywords: ['bk', 'tuberculosis', 'tbc', 'esputo'], sortOrder: 1 },
  { code: 'CULTIVO_FARINGEO', name: 'Cultivo faríngeo + antibiograma', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Hisopado faríngeo', keywords: ['faringeo', 'garganta'], sortOrder: 2 },
  { code: 'CULTIVO_SECRECION', name: 'Cultivo de secreción + antibiograma (especificar sitio)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Secreción / herida', keywords: ['cultivo', 'secrecion', 'herida'], sortOrder: 3 },
  { code: 'SECRECION_VAGINAL_DIRECTO', name: 'Examen directo y cultivo de secreción vaginal', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Secreción vaginal', preparation: 'No aplicar óvulos ni duchas 48 h antes', keywords: ['vaginal', 'flujo', 'vaginitis'], sortOrder: 4 },
  { code: 'KOH_MICOLOGICO', name: 'Examen micológico directo (KOH)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Escamas piel / uñas', preparation: 'Sin antimicóticos tópicos 7 días antes', keywords: ['koh', 'hongos', 'micosis'], sortOrder: 5 },
  { code: 'PAPANICOLAOU', name: 'Citología cervicovaginal (Papanicolaou / PAP)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Extendidos cervicales', preparation: 'Sin menstruación, relaciones ni óvulos 48 h antes', keywords: ['pap', 'papanicolaou', 'cuello uterino'], sortOrder: 6 },

  // ==================== RADIOGRAFÍAS ====================
  { code: 'RX_TORAX_PA_LAT', name: 'Radiografía de tórax PA y lateral', ancillaryType: 'RADIOGRAFIA', section: 'TORAX', sectionLabel: 'Tórax', isCommon: true, keywords: ['rx torax', 'placa torax', 'pulmones', 'neumonia'], sortOrder: 1 },
  { code: 'RX_TORAX_PA', name: 'Radiografía de tórax PA (frontal)', ancillaryType: 'RADIOGRAFIA', section: 'TORAX', sectionLabel: 'Tórax', isCommon: true, keywords: ['rx torax', 'preoperatorio'], sortOrder: 2 },
  { code: 'RX_SENOS_PARANASALES', name: 'Radiografía de senos paranasales (Waters / Caldwell)', ancillaryType: 'RADIOGRAFIA', section: 'CRANEO_CARA', sectionLabel: 'Cráneo y Cara', keywords: ['senos paranasales', 'sinusitis'], sortOrder: 1 },
  { code: 'RX_COLUMNA_CERVICAL', name: 'Radiografía de columna cervical AP y lateral', ancillaryType: 'RADIOGRAFIA', section: 'COLUMNA', sectionLabel: 'Columna', keywords: ['columna cervical', 'cuello'], sortOrder: 1 },
  { code: 'RX_COLUMNA_LUMBAR', name: 'Radiografía de columna lumbosacra AP y lateral', ancillaryType: 'RADIOGRAFIA', section: 'COLUMNA', sectionLabel: 'Columna', isCommon: true, keywords: ['columna lumbar', 'lumbalgia', 'espalda'], sortOrder: 2 },
  { code: 'RX_ABDOMEN_SIMPLE', name: 'Radiografía simple de abdomen (de pie y decúbito)', ancillaryType: 'RADIOGRAFIA', section: 'ABDOMEN', sectionLabel: 'Abdomen', keywords: ['abdomen', 'obstruccion'], sortOrder: 1 },
  { code: 'RX_HOMBRO', name: 'Radiografía de hombro (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', keywords: ['hombro'], sortOrder: 1 },
  { code: 'RX_MANO_MUNECA', name: 'Radiografía de mano / muñeca (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', keywords: ['mano', 'muneca'], sortOrder: 2 },
  { code: 'RX_PELVIS_CADERA', name: 'Radiografía de pelvis / cadera', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', keywords: ['pelvis', 'cadera'], sortOrder: 3 },
  { code: 'RX_RODILLA', name: 'Radiografía de rodilla AP y lateral (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', isCommon: true, keywords: ['rodilla', 'gonartrosis'], sortOrder: 4 },
  { code: 'RX_TOBILLO_PIE', name: 'Radiografía de tobillo / pie (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', isCommon: true, keywords: ['tobillo', 'pie', 'esguince'], sortOrder: 5 },

  // ==================== ECOGRAFÍAS ====================
  { code: 'ECO_ABDOMINAL_COMPLETA', name: 'Ecografía abdominal completa (hígado, vesícula, páncreas, bazo, riñones)', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Ayuno de 6 a 8 horas', requiresFasting: true, isCommon: true, keywords: ['ecografia abdominal', 'vesicula', 'higado', 'calculos'], sortOrder: 1 },
  { code: 'ECO_RENAL_VIAS_URINARIAS', name: 'Ecografía renal y de vías urinarias', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Vejiga llena (tomar 4 vasos de agua 1 h antes)', isCommon: true, keywords: ['renal', 'rinon', 'calculo', 'vejiga'], sortOrder: 2 },
  { code: 'ECO_PELVICA', name: 'Ecografía pélvica suprapúbica', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Vejiga llena', isCommon: true, keywords: ['pelvica', 'utero', 'ovarios'], sortOrder: 3 },
  { code: 'ECO_TRANSVAGINAL', name: 'Ecografía transvaginal', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Vejiga vacía', keywords: ['transvaginal', 'ginecologica'], sortOrder: 4 },
  { code: 'ECO_PROSTATICA', name: 'Ecografía prostática (con residuo postmiccional)', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Vejiga llena', keywords: ['prostata'], sortOrder: 5 },
  { code: 'ECO_OBSTETRICA', name: 'Ecografía obstétrica', ancillaryType: 'ECOGRAFIA', section: 'OBSTETRICIA', sectionLabel: 'Obstetricia', isCommon: true, keywords: ['obstetrica', 'embarazo', 'feto'], sortOrder: 1 },
  { code: 'ECO_TIROIDEA', name: 'Ecografía tiroidea / cuello', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', keywords: ['tiroides', 'cuello', 'nodulo'], sortOrder: 1 },
  { code: 'ECO_MAMARIA', name: 'Ecografía mamaria bilateral', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', keywords: ['mama', 'senos'], sortOrder: 2 },
  { code: 'ECO_PARTES_BLANDAS', name: 'Ecografía de partes blandas / musculoesquelética', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', keywords: ['partes blandas', 'hombro', 'bulto'], sortOrder: 3 },
  { code: 'ECO_DOPPLER_MMII', name: 'Ecografía Doppler venoso de miembros inferiores', ancillaryType: 'ECOGRAFIA', section: 'VASCULAR', sectionLabel: 'Vascular', keywords: ['doppler', 'varices', 'tvp'], sortOrder: 1 },

  // ==================== OTROS AUXILIARES ====================
  { code: 'ECG_REPOSO', name: 'Electrocardiograma de reposo (12 derivaciones)', ancillaryType: 'OTROS', section: 'CARDIOLOGIA', sectionLabel: 'Cardiología y Otros', isCommon: true, keywords: ['ecg', 'ekg', 'electrocardiograma', 'corazon', 'preoperatorio'], sortOrder: 1 },
  { code: 'ESPIROMETRIA', name: 'Espirometría simple y con broncodilatador', ancillaryType: 'OTROS', section: 'NEUMOLOGIA', sectionLabel: 'Neumología', keywords: ['espirometria', 'asma', 'epoc'], sortOrder: 1 },
  // ==================== ECOGRAFÍAS ADICIONALES ====================
  { code: 'ECO_TIROIDES', name: 'Ecografía de tiroides y cuello', ancillaryType: 'ECOGRAFIA', section: 'ECO_PARTES_BLANDAS', sectionLabel: 'Ecografía partes blandas y cuello', isCommon: true, keywords: ['tiroides', 'cuello', 'nodulo', 'bocio'], sortOrder: 20 },
  { code: 'ECO_MAMARIA', name: 'Ecografía mamaria bilateral', ancillaryType: 'ECOGRAFIA', section: 'ECO_GINECO', sectionLabel: 'Ecografía ginecológica y mamaria', isCommon: true, keywords: ['mama', 'senos', 'nodulo mamario'], sortOrder: 21 },
  { code: 'ECO_DOPPLER_VENOSO_MMII', name: 'Ecografía Doppler venoso de miembros inferiores', ancillaryType: 'ECOGRAFIA', section: 'ECO_DOPPLER', sectionLabel: 'Ecografía Doppler vascular', isCommon: true, keywords: ['doppler', 'varices', 'tvp', 'piernas'], sortOrder: 22 },
  { code: 'ECO_DOPPLER_ARTERIAL_MMII', name: 'Ecografía Doppler arterial de miembros inferiores', ancillaryType: 'ECOGRAFIA', section: 'ECO_DOPPLER', sectionLabel: 'Ecografía Doppler vascular', keywords: ['doppler', 'arterial', 'pie diabetico'], sortOrder: 23 },
  { code: 'ECO_DOPPLER_CAROTIDEO', name: 'Ecografía Doppler de vasos carotídeos', ancillaryType: 'ECOGRAFIA', section: 'ECO_DOPPLER', sectionLabel: 'Ecografía Doppler vascular', keywords: ['carotida', 'doppler', 'acv'], sortOrder: 24 },
  { code: 'ECO_TESTICULAR', name: 'Ecografía testicular / escrotal Doppler', ancillaryType: 'ECOGRAFIA', section: 'ECO_UROLOGIA', sectionLabel: 'Ecografía urológica', keywords: ['testicular', 'escrotal', 'varicocele'], sortOrder: 25 },
  { code: 'ECO_PARTES_BLANDAS', name: 'Ecografía de partes blandas (pared abdominal / región específica)', ancillaryType: 'ECOGRAFIA', section: 'ECO_PARTES_BLANDAS', sectionLabel: 'Ecografía partes blandas y cuello', isCommon: true, keywords: ['partes blandas', 'hernia', 'lipoma', 'quiste'], sortOrder: 26 },
  { code: 'ECO_MUSCULOESQUELETICA', name: 'Ecografía musculoesquelética (hombro / rodilla / tobillo)', ancillaryType: 'ECOGRAFIA', section: 'ECO_MSK', sectionLabel: 'Ecografía musculoesquelética', isCommon: true, keywords: ['hombro', 'manguito rotador', 'tendon', 'rodilla'], sortOrder: 27 },

  // ==================== RADIOGRAFÍAS ADICIONALES ====================
  { code: 'RX_SENOS_PARANASALES', name: 'Radiografía de senos paranasales (Waters / Caldwell)', ancillaryType: 'RADIOGRAFIA', section: 'RX_CABEZA_CUELLO', sectionLabel: 'Radiografía cabeza y cuello', isCommon: true, keywords: ['sinusitis', 'senos paranasales', 'waters'], sortOrder: 20 },
  { code: 'RX_COLUMNA_CERVICAL', name: 'Radiografía de columna cervical (AP y lateral)', ancillaryType: 'RADIOGRAFIA', section: 'RX_COLUMNA', sectionLabel: 'Radiografía de columna', isCommon: true, keywords: ['cervical', 'cervicalgia', 'cuello'], sortOrder: 21 },
  { code: 'RX_COLUMNA_DORSAL', name: 'Radiografía de columna dorsal (AP y lateral)', ancillaryType: 'RADIOGRAFIA', section: 'RX_COLUMNA', sectionLabel: 'Radiografía de columna', keywords: ['dorsal', 'espalda', 'escoliosis'], sortOrder: 22 },
  { code: 'RX_PELVIS_CADERA', name: 'Radiografía de pelvis / caderas (AP)', ancillaryType: 'RADIOGRAFIA', section: 'RX_EXTREMIDADES', sectionLabel: 'Radiografía osteoarticular', isCommon: true, keywords: ['pelvis', 'cadera', 'artrosis'], sortOrder: 23 },
  { code: 'RX_HOMBRO', name: 'Radiografía de hombro (AP y axial)', ancillaryType: 'RADIOGRAFIA', section: 'RX_EXTREMIDADES', sectionLabel: 'Radiografía osteoarticular', keywords: ['hombro', 'clavicula', 'luxacion'], sortOrder: 24 },
  { code: 'RX_MANO_MUNECA', name: 'Radiografía de mano / muñeca (AP y oblicua)', ancillaryType: 'RADIOGRAFIA', section: 'RX_EXTREMIDADES', sectionLabel: 'Radiografía osteoarticular', isCommon: true, keywords: ['mano', 'muneca', 'fractura', 'edad osea'], sortOrder: 25 },
  { code: 'RX_TOBILLO_PIE', name: 'Radiografía de tobillo / pie (AP y oblicua)', ancillaryType: 'RADIOGRAFIA', section: 'RX_EXTREMIDADES', sectionLabel: 'Radiografía osteoarticular', isCommon: true, keywords: ['tobillo', 'pie', 'esguince', 'fractura'], sortOrder: 26 },
  { code: 'RX_ABDOMEN_SIMPLE', name: 'Radiografía simple de abdomen (de pie y decúbito)', ancillaryType: 'RADIOGRAFIA', section: 'RX_ABDOMEN', sectionLabel: 'Radiografía abdomen', keywords: ['abdomen', 'obstruccion', 'calculo'], sortOrder: 27 },

  // ==================== TOMOGRAFÍA (TAC / TEM) ====================
  { code: 'TAC_CEREBRO_SC', name: 'Tomografía (TEM) cerebral sin contraste', ancillaryType: 'TOMOGRAFIA', section: 'TAC_NEURO', sectionLabel: 'Neurología / Cabeza', isCommon: true, keywords: ['tac', 'tem', 'cerebro', 'cefalea', 'tec', 'acv'], sortOrder: 1 },
  { code: 'TAC_CEREBRO_CC', name: 'Tomografía (TEM) cerebral con contraste', ancillaryType: 'TOMOGRAFIA', section: 'TAC_NEURO', sectionLabel: 'Neurología / Cabeza', preparation: 'Ayuno de 6 h + Creatinina reciente', requiresFasting: true, keywords: ['tac', 'cerebro', 'contraste'], sortOrder: 2 },
  { code: 'TAC_SENOS_PARANASALES', name: 'Tomografía (TEM) de senos paranasales', ancillaryType: 'TOMOGRAFIA', section: 'TAC_NEURO', sectionLabel: 'Neurología / Cabeza', isCommon: true, keywords: ['sinusitis cronica', 'senos paranasales', 'tac'], sortOrder: 3 },
  { code: 'TAC_TORAX_SC', name: 'Tomografía (TEM) de tórax de alta resolución (sin contraste)', ancillaryType: 'TOMOGRAFIA', section: 'TAC_TORAX_ABD', sectionLabel: 'Tórax y Abdomen', isCommon: true, keywords: ['tac', 'torax', 'pulmon', 'nodulo'], sortOrder: 4 },
  { code: 'TAC_ABDOMEN_PELVIS_CC', name: 'Tomografía (TEM) abdomino-pélvica con contraste', ancillaryType: 'TOMOGRAFIA', section: 'TAC_TORAX_ABD', sectionLabel: 'Tórax y Abdomen', preparation: 'Ayuno de 6 h + Creatinina sérica reciente', requiresFasting: true, isCommon: true, keywords: ['tac', 'abdomen', 'pelvis', 'contraste'], sortOrder: 5 },
  { code: 'UROTEM_SC', name: 'UroTEM (Tomografía urológica sin contraste)', ancillaryType: 'TOMOGRAFIA', section: 'TAC_TORAX_ABD', sectionLabel: 'Tórax y Abdomen', isCommon: true, keywords: ['urotem', 'calculo renal', 'litiasis', 'colico renal'], sortOrder: 6 },
  { code: 'TAC_COLUMNA_LUMBAR', name: 'Tomografía (TEM) de columna lumbosacra', ancillaryType: 'TOMOGRAFIA', section: 'TAC_COLUMNA', sectionLabel: 'Columna y Osteoarticular', keywords: ['columna', 'lumbar', 'hernia', 'tac'], sortOrder: 7 },

  // ==================== RESONANCIA MAGNÉTICA (RMN) ====================
  { code: 'RMN_CEREBRO', name: 'Resonancia magnética (RMN) cerebral', ancillaryType: 'RESONANCIA', section: 'RMN_NEURO', sectionLabel: 'Neurología', isCommon: true, keywords: ['rmn', 'resonancia', 'cerebro', 'migraña', 'convulsion'], sortOrder: 1 },
  { code: 'RMN_COLUMNA_LUMBAR', name: 'Resonancia magnética (RMN) de columna lumbosacra', ancillaryType: 'RESONANCIA', section: 'RMN_COLUMNA', sectionLabel: 'Columna vertebral', isCommon: true, keywords: ['rmn', 'hernia discal', 'ciatica', 'lumbalgia'], sortOrder: 2 },
  { code: 'RMN_COLUMNA_CERVICAL', name: 'Resonancia magnética (RMN) de columna cervical', ancillaryType: 'RESONANCIA', section: 'RMN_COLUMNA', sectionLabel: 'Columna vertebral', keywords: ['rmn', 'cervical', 'radiculopatia'], sortOrder: 3 },
  { code: 'RMN_RODILLA', name: 'Resonancia magnética (RMN) de rodilla', ancillaryType: 'RESONANCIA', section: 'RMN_MSK', sectionLabel: 'Musculoesquelético', isCommon: true, keywords: ['rmn', 'rodilla', 'menisco', 'ligamento'], sortOrder: 4 },
  { code: 'RMN_HOMBRO', name: 'Resonancia magnética (RMN) de hombro', ancillaryType: 'RESONANCIA', section: 'RMN_MSK', sectionLabel: 'Musculoesquelético', keywords: ['rmn', 'hombro', 'manguito rotador'], sortOrder: 5 },
  { code: 'RMN_ABDOMEN_COLANGIO', name: 'Colangiorresonancia magnética', ancillaryType: 'RESONANCIA', section: 'RMN_ABDOMEN', sectionLabel: 'Abdomen y Pelvis', preparation: 'Ayuno de 6 horas', requiresFasting: true, keywords: ['colangioresonancia', 'via biliar', 'vesicula'], sortOrder: 6 },

  // ==================== CARDIOLOGÍA ====================
  { code: 'CARD_EKG_12', name: 'Electrocardiograma (EKG de 12 derivaciones) + informe', ancillaryType: 'CARDIOLOGIA', section: 'CARD_BASICO', sectionLabel: 'Cardiología diagnóstica', isCommon: true, keywords: ['ekg', 'ecg', 'electrocardiograma', 'arritmia', 'dolor toracico'], sortOrder: 1 },
  { code: 'CARD_RIESGO_QUIRURGICO', name: 'Evaluación cardiológica y Riesgo Quirúrgico (incluye EKG)', ancillaryType: 'CARDIOLOGIA', section: 'CARD_BASICO', sectionLabel: 'Cardiología diagnóstica', isCommon: true, keywords: ['riesgo quirurgico', 'preoperatorio', 'rq'], sortOrder: 2 },
  { code: 'CARD_ECOCARDIOGRAMA', name: 'Ecocardiograma transtorácico Doppler color', ancillaryType: 'CARDIOLOGIA', section: 'CARD_IMAGEN', sectionLabel: 'Cardiología avanzada', isCommon: true, keywords: ['ecocardiograma', 'soplo', 'insuficiencia cardiaca'], sortOrder: 3 },
  { code: 'CARD_MAPA_24H', name: 'Monitoreo ambulatorio de presión arterial (MAPA 24 h)', ancillaryType: 'CARDIOLOGIA', section: 'CARD_MONITOREO', sectionLabel: 'Monitoreo ambulatorio', isCommon: true, keywords: ['mapa', 'presion arterial', 'hipertension'], sortOrder: 4 },
  { code: 'CARD_HOLTER_24H', name: 'Holter electrocardiográfico de 24 horas', ancillaryType: 'CARDIOLOGIA', section: 'CARD_MONITOREO', sectionLabel: 'Monitoreo ambulatorio', isCommon: true, keywords: ['holter', 'palpitaciones', 'arritmia'], sortOrder: 5 },
  { code: 'CARD_PRUEBA_ESFUERZO', name: 'Prueba de esfuerzo (Ergometría)', ancillaryType: 'CARDIOLOGIA', section: 'CARD_AVANZADO', sectionLabel: 'Cardiología avanzada', preparation: 'Ropa cómoda y zapatillas; no café 12 h antes', keywords: ['ergometria', 'prueba de esfuerzo', 'isquemia'], sortOrder: 6 },

  // ==================== ENDOSCOPÍA ====================
  { code: 'ENDO_ALTA', name: 'Endoscopía digestiva alta (videoendoscopía + biopsia si aplica)', ancillaryType: 'ENDOSCOPIA', section: 'ENDO_DIGESTIVA', sectionLabel: 'Endoscopía digestiva', preparation: 'Ayuno estricto de 8 horas', requiresFasting: true, isCommon: true, keywords: ['endoscopia', 'gastritis', 'ulcera', 'helicobacter', 'reflujo'], sortOrder: 1 },
  { code: 'ENDO_TEST_UREASA', name: 'Test rápido de ureasa (Helicobacter pylori) en endoscopía', ancillaryType: 'ENDOSCOPIA', section: 'ENDO_DIGESTIVA', sectionLabel: 'Endoscopía digestiva', keywords: ['ureasa', 'helicobacter'], sortOrder: 2 },
  { code: 'ENDO_COLONOSCOPIA', name: 'Colonoscopía total (con preparación colónica)', ancillaryType: 'ENDOSCOPIA', section: 'ENDO_DIGESTIVA', sectionLabel: 'Endoscopía digestiva', preparation: 'Dieta líquida + preparación evacuante 24 h antes', requiresFasting: true, isCommon: true, keywords: ['colonoscopia', 'polipo', 'sangrado rectal', 'tamizaje colon'], sortOrder: 3 },

  // ==================== ANATOMÍA PATOLÓGICA ====================
  { code: 'PAT_PAP', name: 'Papanicolaou cervical (citología exfoliativa)', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_CITOLOGIA', sectionLabel: 'Citología y Tamizaje', specimen: 'Extendidos cervicales', preparation: 'No relaciones sexuales ni óvulos 48 h antes; sin menstruación', isCommon: true, keywords: ['pap', 'papanicolaou', 'cuello uterino', 'ginecologia'], sortOrder: 1 },
  { code: 'PAT_PAP_BASE_LIQUIDA', name: 'Citología en base líquida + Tipificación VPH', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_CITOLOGIA', sectionLabel: 'Citología y Tamizaje', specimen: 'Muestra cervical en medio líquido', isCommon: true, keywords: ['vph', 'pap', 'base liquida'], sortOrder: 2 },
  { code: 'PAT_BIOPSIA_PEQUENA', name: 'Estudio anatomopatológico de biopsia pequeña (piel / mucosa / pólipo)', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_BIOPSIA', sectionLabel: 'Biopsias', specimen: 'Tejido fijado en formol 10%', isCommon: true, keywords: ['biopsia', 'patologia', 'lunar', 'polipo'], sortOrder: 3 },
  { code: 'PAT_BAAF_TIROIDES', name: 'Citología por punción aspiración con aguja fina (BAAF)', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_CITOLOGIA', sectionLabel: 'Citología y Tamizaje', specimen: 'Extendidos de punción', keywords: ['baaf', 'tiroides', 'ganglio', 'mama'], sortOrder: 4 },

  // ==================== PROCEDIMIENTOS ====================
  { code: 'PROC_ESPIROMETRIA_BD', name: 'Espirometría basal y post-broncodilatador', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_RESP', sectionLabel: 'Procedimientos diagnósticos', preparation: 'Suspender broncodilatadores 6-12 h antes según indicación', isCommon: true, keywords: ['espirometria', 'asma', 'epoc', 'neumologia'], sortOrder: 1 },
  { code: 'PROC_AUDIOMETRIA', name: 'Audiometría tonal liminar', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_ORL', sectionLabel: 'Otorrinolaringología', isCommon: true, keywords: ['audiometria', 'sordera', 'hipoacusia', 'oido'], sortOrder: 2 },
  { code: 'PROC_NEBULIZACION', name: 'Nebulización terapéutica en tópico (sesión)', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_TOPICO', sectionLabel: 'Tópico y Enfermería', isCommon: true, keywords: ['nebulizacion', 'asma', 'broncoespasmo'], sortOrder: 3 },
  { code: 'PROC_CURACION_HERIDA', name: 'Curación de herida / retiro de puntos', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_TOPICO', sectionLabel: 'Tópico y Enfermería', isCommon: true, keywords: ['curacion', 'herida', 'puntos', 'sutura'], sortOrder: 4 },
  { code: 'PROC_LAVADO_OIDO', name: 'Lavado de oído (extracción de tapón de cerumen)', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_ORL', sectionLabel: 'Otorrinolaringología', isCommon: true, keywords: ['lavado de oido', 'cerumen', 'tapon'], sortOrder: 5 },
  { code: 'PROC_APLICACION_IM_EV', name: 'Aplicación de medicamento inyectable (IM / EV)', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_TOPICO', sectionLabel: 'Tópico y Enfermería', isCommon: true, keywords: ['inyectable', 'ampolla', 'suero', 'hidratacion'], sortOrder: 6 },
];

export const PANEL_SEEDS: PanelSeed[] = [
  {
    code: 'CHEQUEO_BASICO',
    name: 'Chequeo básico general',
    description: 'Hemograma, glucosa, perfil lipídico, creatinina, TGO/TGP y examen completo de orina.',
    ancillaryType: 'LABORATORIO',
    keywords: ['chequeo', 'preventivo', 'general', 'rutina'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'GLUCOSA_BASAL', 'COLESTEROL_TOTAL', 'COLESTEROL_HDL', 'COLESTEROL_LDL', 'TRIGLICERIDOS', 'CREATININA', 'TGO_AST', 'TGP_ALT', 'EXAMEN_COMPLETO_ORINA'],
  },
  {
    code: 'PERFIL_LIPIDICO',
    name: 'Perfil lipídico completo',
    description: 'Colesterol total, HDL, LDL, VLDL y triglicéridos (ayuno 12 h).',
    ancillaryType: 'LABORATORIO',
    keywords: ['lipidos', 'colesterol', 'trigliceridos'],
    studyCodes: ['COLESTEROL_TOTAL', 'COLESTEROL_HDL', 'COLESTEROL_LDL', 'COLESTEROL_VLDL', 'TRIGLICERIDOS'],
  },
  {
    code: 'PERFIL_HEPATICO',
    name: 'Perfil hepático',
    description: 'TGO, TGP, bilirrubinas, fosfatasa alcalina, GGT y proteínas totales/albúmina.',
    ancillaryType: 'LABORATORIO',
    keywords: ['hepatico', 'higado', 'transaminasas'],
    studyCodes: ['TGO_AST', 'TGP_ALT', 'BILIRRUBINAS_TF', 'FOSFATASA_ALCALINA', 'GGT', 'PROTEINAS_TOTALES_FRACC'],
  },
  {
    code: 'PERFIL_RENAL',
    name: 'Perfil renal',
    description: 'Urea, creatinina, ácido úrico, electrolitos y examen de orina.',
    ancillaryType: 'LABORATORIO',
    keywords: ['renal', 'rinon', 'creatinina'],
    studyCodes: ['UREA', 'CREATININA', 'ACIDO_URICO', 'SODIO_SERICO', 'POTASIO_SERICO', 'EXAMEN_COMPLETO_ORINA'],
  },
  {
    code: 'CONTROL_DIABETES',
    name: 'Control de diabetes mellitus',
    description: 'Glucosa basal, HbA1c, creatinina, microalbuminuria y examen de orina.',
    ancillaryType: 'LABORATORIO',
    keywords: ['diabetes', 'dm2', 'hba1c', 'azucar'],
    studyCodes: ['GLUCOSA_BASAL', 'HBA1C', 'CREATININA', 'MICROALBUMINURIA', 'EXAMEN_COMPLETO_ORINA'],
  },
  {
    code: 'PERFIL_TIROIDEO',
    name: 'Perfil tiroideo',
    description: 'TSH, T4 libre y T3.',
    ancillaryType: 'LABORATORIO',
    keywords: ['tiroides', 'tsh', 't4'],
    studyCodes: ['TSH', 'T4_LIBRE', 'T3_TOTAL'],
  },
  {
    code: 'PERFIL_ANEMIA',
    name: 'Estudio de anemia',
    description: 'Hemograma, ferritina, hierro sérico, reticulocitos y vitamina B12.',
    ancillaryType: 'LABORATORIO',
    keywords: ['anemia', 'hierro', 'ferritina'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'RETICULOCITOS', 'FERRITINA', 'HIERRO_SERICO', 'VITAMINA_B12'],
  },
  {
    code: 'ITU_ORINA',
    name: 'Infección urinaria (ITU)',
    description: 'Examen completo de orina y urocultivo con antibiograma.',
    ancillaryType: 'LABORATORIO',
    keywords: ['itu', 'orina', 'cistitis', 'urocultivo'],
    studyCodes: ['EXAMEN_COMPLETO_ORINA', 'UROCULTIVO_ANTIBIOGRAMA'],
  },
  {
    code: 'EDA_PARASITOS',
    name: 'Diarrea / Parasitosis (EDA)',
    description: 'Reacción inflamatoria en heces y parasitológico seriado.',
    ancillaryType: 'LABORATORIO',
    keywords: ['eda', 'diarrea', 'parasitos', 'heces'],
    studyCodes: ['REACCION_INFLAMATORIA_HECES', 'PARASITOLOGICO_SERIADO'],
  },
  {
    code: 'IRA_BASICO',
    name: 'Infección respiratoria (IRA)',
    description: 'Hemograma completo y PCR cuantitativa.',
    ancillaryType: 'LABORATORIO',
    keywords: ['ira', 'neumonia', 'respiratorio'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'PCR_CUANTITATIVA'],
  },
  {
    code: 'HIPERTENSION_BASICO',
    name: 'Control de hipertensión arterial',
    description: 'Glucosa, creatinina, potasio, perfil lipídico y examen completo de orina.',
    ancillaryType: 'LABORATORIO',
    keywords: ['hta', 'hipertension', 'presion'],
    studyCodes: ['GLUCOSA_BASAL', 'CREATININA', 'POTASIO_SERICO', 'COLESTEROL_TOTAL', 'COLESTEROL_HDL', 'COLESTEROL_LDL', 'TRIGLICERIDOS', 'EXAMEN_COMPLETO_ORINA'],
  },
  {
    code: 'PRENATAL_BASICO',
    name: 'Control prenatal (1.er trimestre / ingreso)',
    description: 'Hemograma, grupo y factor Rh, glucosa, EGO, urocultivo, RPR, VIH y HBsAg.',
    ancillaryType: 'LABORATORIO',
    keywords: ['prenatal', 'embarazo', 'gestante'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'GRUPO_FACTOR_RH', 'GLUCOSA_BASAL', 'EXAMEN_COMPLETO_ORINA', 'UROCULTIVO_ANTIBIOGRAMA', 'RPR_VDRL', 'VIH_PRUEBA_RAPIDA', 'HBSAG'],
  },
  {
    code: 'PREOPERATORIO_BASICO',
    name: 'Perfil preoperatorio básico',
    description: 'Hemograma, glucosa, urea, creatinina, TP/INR, TTPa, grupo y factor, VIH y HBsAg.',
    ancillaryType: 'LABORATORIO',
    keywords: ['preoperatorio', 'cirugia', 'riesgo quirurgico'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'GLUCOSA_BASAL', 'UREA', 'CREATININA', 'TP_INR', 'TTPA', 'GRUPO_FACTOR_RH', 'VIH_PRUEBA_RAPIDA', 'HBSAG'],
  },
  {
    code: 'ARTRITIS_REUMATO',
    name: 'Perfil reumatológico básico',
    description: 'Hemograma, VSG, PCR, factor reumatoideo, ácido úrico y anti-CCP.',
    ancillaryType: 'LABORATORIO',
    keywords: ['artritis', 'reumatologico', 'dolor articular'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'VSG', 'PCR_CUANTITATIVA', 'FACTOR_REUMATOIDEO', 'ACIDO_URICO', 'ANTI_CCP'],
  },
  {
    code: 'GASTRITIS_HPYLORI',
    name: 'Gastritis / Helicobacter pylori',
    description: 'Antígeno de Helicobacter pylori en heces y sangre oculta (Thevenon).',
    ancillaryType: 'LABORATORIO',
    keywords: ['gastritis', 'helicobacter', 'pylori'],
    studyCodes: ['HPYLORI_ANTIGENO_HECES', 'THEVENON_SANGRE_OCULTA'],
  },
  {
    code: 'DENGUE_FEBRIL',
    name: 'Síndrome febril / Dengue',
    description: 'Hemograma con plaquetas, prueba de Dengue NS1/IgM/IgG y TGO/TGP.',
    ancillaryType: 'LABORATORIO',
    keywords: ['dengue', 'febril', 'plaquetas'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'RECUENTO_PLAQUETAS', 'DENGUE_NS1_IGM_IGG', 'TGO_AST', 'TGP_ALT'],
  },
  {
    code: 'ETS_TAMIZAJE',
    name: 'Tamizaje de ITS / ETS',
    description: 'VIH, RPR/VDRL, Hepatitis B (HBsAg) y secreción vaginal si aplica.',
    ancillaryType: 'LABORATORIO',
    keywords: ['ets', 'its', 'tamizaje'],
    studyCodes: ['VIH_PRUEBA_RAPIDA', 'RPR_VDRL', 'HBSAG'],
  },
  {
    code: 'CONTROL_NINO_SANO',
    name: 'Tamizaje niño sano (anemia y parásitos)',
    description: 'Hemoglobina/hematocrito y examen parasitológico.',
    ancillaryType: 'LABORATORIO',
    keywords: ['nino', 'cred', 'pediatria'],
    studyCodes: ['HEMOGLOBINA_HEMATOCRITO', 'PARASITOLOGICO_SERIADO'],
  },
  {
    code: 'DOLOR_ABDOMINAL_AGUDO',
    name: 'Dolor abdominal agudo',
    description: 'Hemograma, amilasa, lipasa, TGO/TGP, bilirrubinas y examen de orina.',
    ancillaryType: 'LABORATORIO',
    keywords: ['dolor abdominal', 'pancreatitis', 'vesicula'],
    studyCodes: ['HEMOGRAMA_COMPLETO', 'AMILASA', 'LIPASA', 'TGO_AST', 'TGP_ALT', 'BILIRRUBINAS_TF', 'EXAMEN_COMPLETO_ORINA'],
  },
  {
    code: 'COVID_RESPIRATORIO',
    name: 'Panel respiratorio rápido (COVID / Influenza)',
    description: 'Prueba antigénica de COVID-19 e Influenza A/B.',
    ancillaryType: 'LABORATORIO',
    keywords: ['covid', 'influenza', 'gripe'],
    studyCodes: ['COVID_ANTIGENO', 'INFLUENZA_ANTIGENO'],
  },
  {
    code: 'RX_TORAX_BASICO',
    name: 'Radiografía de tórax PA y lateral',
    description: 'Estudio radiográfico de tórax completo.',
    ancillaryType: 'RADIOGRAFIA',
    keywords: ['torax', 'rx', 'neumonia'],
    studyCodes: ['RX_TORAX_PA_LAT'],
  },
  {
    code: 'CARDIO_EVAL_COMPLETA',
    name: 'Evaluación cardiológica básica (EKG + Ecocardiograma)',
    description: 'Electrocardiograma de 12 derivaciones y ecocardiograma Doppler color.',
    ancillaryType: 'CARDIOLOGIA',
    keywords: ['cardio', 'ekg', 'ecocardiograma', 'corazon'],
    studyCodes: ['CARD_EKG_12', 'CARD_ECOCARDIOGRAMA'],
  },
  {
    code: 'CARDIO_RIESGO_QX',
    name: 'Riesgo quirúrgico cardiológico',
    description: 'Evaluación cardiológica preoperatoria con EKG.',
    ancillaryType: 'CARDIOLOGIA',
    keywords: ['riesgo quirurgico', 'preoperatorio'],
    studyCodes: ['CARD_RIESGO_QUIRURGICO'],
  },
  {
    code: 'ENDO_GASTRITIS_HP',
    name: 'Endoscopía alta + Test de ureasa (H. pylori)',
    description: 'Videoendoscopía digestiva alta con descarte de Helicobacter pylori.',
    ancillaryType: 'ENDOSCOPIA',
    keywords: ['endoscopia', 'gastritis', 'pylori'],
    studyCodes: ['ENDO_ALTA', 'ENDO_TEST_UREASA'],
  },
  {
    code: 'PAT_TAMIZAJE_CERVICAL',
    name: 'Tamizaje de cáncer de cuello uterino (PAP)',
    description: 'Citología cervical Papanicolaou.',
    ancillaryType: 'ANATOMIA_PATOLOGICA',
    keywords: ['pap', 'papanicolaou', 'ginecologia'],
    studyCodes: ['PAT_PAP'],
  },
  {
    code: 'TAC_COLICO_RENAL',
    name: 'Descarte de litiasis renal (UroTEM)',
    description: 'Tomografía urológica sin contraste.',
    ancillaryType: 'TOMOGRAFIA',
    keywords: ['urotem', 'calculo', 'litiasis'],
    studyCodes: ['UROTEM_SC'],
  },
];
