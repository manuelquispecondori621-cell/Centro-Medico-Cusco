/**
 * Catálogo completo de exámenes de laboratorio e imágenes (MINSA / EsSalud / clínicas Perú)
 * organizado por secciones, con indicación explícita de ayuno y preparación POR CADA PRUEBA,
 * más perfiles/paneles rápidos.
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
  preparation: string;
  requiresFasting: boolean;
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
const AYUNO_8_12 = 'Ayuno obligatorio de 8 a 12 horas (solo agua)';
const AYUNO_12 = 'Ayuno obligatorio de 12 horas (no alcohol 24 h antes)';
const SIN_AYUNO = 'No requiere ayuno';
const ORINA_PREP = 'No requiere ayuno. Primera orina de la mañana, chorro medio';
const HECES_PREP = 'No requiere ayuno. Muestra fresca en frasco estéril limpio';
const IMAGEN_SIN_PREP = 'No requiere ayuno ni preparación especial';

export const STUDY_SEEDS: StudySeed[] = [
  // ==================== HEMATOLOGÍA ====================
  { code: 'HEMOGRAMA_COMPLETO', name: 'Hemograma completo (automatizado)', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['hemograma', 'biometria hematica', 'cbc', 'globulos', 'infeccion', 'anemia'], sortOrder: 1 },
  { code: 'HEMOGLOBINA_HEMATOCRITO', name: 'Hemoglobina y Hematocrito', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['hb', 'hto', 'anemia', 'hemoglobina'], sortOrder: 2 },
  { code: 'RECUENTO_PLAQUETAS', name: 'Recuento de plaquetas', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['plaquetas', 'dengue', 'sangrado'], sortOrder: 3 },
  { code: 'RETICULOCITOS', name: 'Recuento de reticulocitos', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['reticulocitos', 'anemia'], sortOrder: 4 },
  { code: 'VSG', name: 'Velocidad de sedimentación globular (VSG)', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['vsg', 'eritrosedimentacion', 'inflamacion', 'artritis'], sortOrder: 5 },
  { code: 'GRUPO_FACTOR_RH', name: 'Grupo sanguíneo y Factor Rh', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['grupo', 'rh', 'tipo de sangre', 'prenatal'], sortOrder: 6 },
  { code: 'FROTIS_SANGRE_PERIFERICA', name: 'Lámina / frotis de sangre periférica', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['frotis', 'lamina periferica', 'anemia'], sortOrder: 7 },
  { code: 'GOTA_GRUESA', name: 'Gota gruesa y frotis (Malaria)', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: 'No requiere ayuno. Preferible durante pico febril', requiresFasting: false, keywords: ['malaria', 'paludismo', 'gota gruesa'], sortOrder: 8 },
  { code: 'TEST_COOMBS_DIRECTO', name: 'Prueba de Coombs directo', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['coombs', 'hemolisis'], sortOrder: 9 },
  { code: 'TEST_COOMBS_INDIRECTO', name: 'Prueba de Coombs indirecto', ancillaryType: 'LABORATORIO', section: 'HEMATOLOGIA', sectionLabel: 'Hematología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['coombs', 'prenatal', 'rh negativo'], sortOrder: 10 },

  // ==================== COAGULACIÓN ====================
  { code: 'TP_INR', name: 'Tiempo de protrombina (TP / INR)', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['tp', 'inr', 'protrombina', 'coagulacion', 'preoperatorio', 'warfarina'], sortOrder: 1 },
  { code: 'TTPA', name: 'Tiempo de tromboplastina parcial activada (TTPa)', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['ttpa', 'tpt', 'coagulacion', 'preoperatorio'], sortOrder: 2 },
  { code: 'TIEMPO_COAGULACION_SANGRIA', name: 'Tiempo de coagulación y sangría', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: 'Sangre capilar / venosa', preparation: SIN_AYUNO, requiresFasting: false, keywords: ['tc', 'ts', 'sangria'], sortOrder: 3 },
  { code: 'FIBRINOGENO', name: 'Fibrinógeno', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['fibrinogeno', 'coagulacion'], sortOrder: 4 },
  { code: 'DIMERO_D', name: 'Dímero D cuantitativo', ancillaryType: 'LABORATORIO', section: 'COAGULACION', sectionLabel: 'Coagulación', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['dimero d', 'trombosis', 'tvp', 'tep'], sortOrder: 5 },

  // ==================== BIOQUÍMICA ====================
  { code: 'GLUCOSA_BASAL', name: 'Glucosa basal en sangre', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, isCommon: true, keywords: ['glucosa', 'glicemia', 'azucar', 'diabetes'], sortOrder: 1 },
  { code: 'GLUCOSA_POSTPRANDIAL', name: 'Glucosa postprandial (2 h)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: 'No requiere ayuno. Tomar exactamente 2 horas después de iniciar el desayuno habitual', requiresFasting: false, keywords: ['postprandial', 'glucosa', 'diabetes'], sortOrder: 2 },
  { code: 'TOLERANCIA_GLUCOSA', name: 'Prueba de tolerancia oral a la glucosa (75 g)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: 'Ayuno obligatorio de 8 a 12 horas; permanecer en reposo 2 horas en laboratorio', requiresFasting: true, keywords: ['ptog', 'curva glucosa', 'diabetes gestacional'], sortOrder: 3 },
  { code: 'HBA1C', name: 'Hemoglobina glicosilada (HbA1c)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['hba1c', 'glicosilada', 'diabetes'], sortOrder: 4 },
  { code: 'UREA', name: 'Urea sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, isCommon: true, keywords: ['urea', 'renal', 'rinon'], sortOrder: 5 },
  { code: 'CREATININA', name: 'Creatinina sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: 'No requiere ayuno estricto (evitar carne roja en exceso 12 h antes)', requiresFasting: false, isCommon: true, keywords: ['creatinina', 'renal', 'rinon'], sortOrder: 6 },
  { code: 'ACIDO_URICO', name: 'Ácido úrico', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, isCommon: true, keywords: ['acido urico', 'gota', 'artritis'], sortOrder: 7 },
  { code: 'PROTEINAS_TOTALES_FRACC', name: 'Proteínas totales y fraccionadas (Albúmina / Globulina)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['proteinas', 'albumina', 'hepatico'], sortOrder: 8 },
  { code: 'BILIRRUBINAS_TF', name: 'Bilirrubinas totales y fraccionadas (Directa / Indirecta)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, isCommon: true, keywords: ['bilirrubina', 'ictericia', 'hepatico', 'vesicula'], sortOrder: 9 },
  { code: 'TGO_AST', name: 'Transaminasa TGO (AST)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, isCommon: true, keywords: ['tgo', 'ast', 'transaminasas', 'hepatico'], sortOrder: 10 },
  { code: 'TGP_ALT', name: 'Transaminasa TGP (ALT)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, isCommon: true, keywords: ['tgp', 'alt', 'transaminasas', 'hepatico'], sortOrder: 11 },
  { code: 'FOSFATASA_ALCALINA', name: 'Fosfatasa alcalina (FA)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['fosfatasa alcalina', 'hepatico', 'colestasis', 'vesicula'], sortOrder: 12 },
  { code: 'GGT', name: 'Gamma glutamil transferasa (GGT)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['ggt', 'hepatico', 'vesicula'], sortOrder: 13 },
  { code: 'AMILASA', name: 'Amilasa sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['amilasa', 'pancreas', 'pancreatitis', 'dolor abdominal'], sortOrder: 14 },
  { code: 'LIPASA', name: 'Lipasa sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['lipasa', 'pancreas', 'pancreatitis', 'dolor abdominal'], sortOrder: 15 },
  { code: 'LDH', name: 'Deshidrogenasa láctica (LDH)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ldh'], sortOrder: 16 },
  { code: 'CPK_TOTAL', name: 'Creatina fosfoquinasa (CPK total)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: 'No requiere ayuno. Evitar ejercicio intenso 24 h antes', requiresFasting: false, keywords: ['cpk', 'ck', 'musculo', 'estatinas'], sortOrder: 17 },
  { code: 'CK_MB', name: 'CK-MB', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ck-mb', 'infarto', 'cardiaco'], sortOrder: 18 },
  { code: 'TROPONINA_I', name: 'Troponina I / T ultrasensible', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['troponina', 'infarto', 'dolor toracico'], sortOrder: 19 },
  { code: 'PCR_CUANTITATIVA', name: 'Proteína C Reactiva (PCR) cuantitativa', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['pcr', 'inflamacion', 'infeccion', 'fiebre'], sortOrder: 20 },
  { code: 'PROCALCITONINA', name: 'Procalcitonina sérica', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['procalcitonina', 'sepsis', 'infeccion bacteriana', 'neumonia'], sortOrder: 21 },
  { code: 'BNP_PROBNP', name: 'NT-proBNP (insuficiencia cardiaca)', ancillaryType: 'LABORATORIO', section: 'BIOQUIMICA', sectionLabel: 'Bioquímica', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['bnp', 'probnp', 'insuficiencia cardiaca', 'disnea'], sortOrder: 22 },

  // ==================== PERFIL LIPÍDICO ====================
  { code: 'COLESTEROL_TOTAL', name: 'Colesterol total', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO_12, requiresFasting: true, isCommon: true, keywords: ['colesterol', 'lipidos', 'dislipidemia'], sortOrder: 1 },
  { code: 'COLESTEROL_HDL', name: 'Colesterol HDL', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO_12, requiresFasting: true, isCommon: true, keywords: ['hdl', 'colesterol', 'lipidos'], sortOrder: 2 },
  { code: 'COLESTEROL_LDL', name: 'Colesterol LDL', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO_12, requiresFasting: true, isCommon: true, keywords: ['ldl', 'colesterol', 'lipidos'], sortOrder: 3 },
  { code: 'COLESTEROL_VLDL', name: 'Colesterol VLDL', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO_12, requiresFasting: true, keywords: ['vldl', 'lipidos'], sortOrder: 4 },
  { code: 'TRIGLICERIDOS', name: 'Triglicéridos', ancillaryType: 'LABORATORIO', section: 'LIPIDOS', sectionLabel: 'Perfil Lipídico', specimen: SANGRE, preparation: AYUNO_12, requiresFasting: true, isCommon: true, keywords: ['trigliceridos', 'lipidos', 'dislipidemia'], sortOrder: 5 },

  // ==================== ELECTROLITOS ====================
  { code: 'SODIO_SERICO', name: 'Sodio sérico (Na+)', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['sodio', 'na', 'electrolitos', 'deshidratacion'], sortOrder: 1 },
  { code: 'POTASIO_SERICO', name: 'Potasio sérico (K+)', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['potasio', 'k', 'electrolitos', 'hipertension'], sortOrder: 2 },
  { code: 'CLORO_SERICO', name: 'Cloro sérico (Cl-)', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['cloro', 'cl', 'electrolitos'], sortOrder: 3 },
  { code: 'CALCIO_SERICO', name: 'Calcio sérico total / iónico', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['calcio', 'ca', 'osteoporosis'], sortOrder: 4 },
  { code: 'FOSFORO_SERICO', name: 'Fósforo sérico', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['fosforo', 'renal'], sortOrder: 5 },
  { code: 'MAGNESIO_SERICO', name: 'Magnesio sérico', ancillaryType: 'LABORATORIO', section: 'ELECTROLITOS', sectionLabel: 'Electrolitos', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['magnesio', 'calambres'], sortOrder: 6 },

  // ==================== ORINA ====================
  { code: 'EXAMEN_COMPLETO_ORINA', name: 'Examen completo de orina (EGO / sedimento)', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: ORINA_PREP, requiresFasting: false, isCommon: true, keywords: ['ego', 'orina', 'itu', 'sedimento', 'cistitis'], sortOrder: 1 },
  { code: 'UROCULTIVO_ANTIBIOGRAMA', name: 'Urocultivo + antibiograma', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: 'No requiere ayuno. Frasco estéril, higiene previa, chorro medio, antes de antibiótico', requiresFasting: false, isCommon: true, keywords: ['urocultivo', 'itu', 'orina', 'cistitis'], sortOrder: 2 },
  { code: 'MICROALBUMINURIA', name: 'Microalbuminuria (relación albúmina/creatinina)', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: 'No requiere ayuno. Primera orina de la mañana, evitar ejercicio intenso 24 h antes', requiresFasting: false, keywords: ['microalbuminuria', 'diabetes', 'renal'], sortOrder: 3 },
  { code: 'PROTEINURIA_24H', name: 'Proteinuria en orina de 24 horas', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: 'Orina 24 h', preparation: 'No requiere ayuno. Recolectar toda la orina de 24 h en bidón refrigerado', requiresFasting: false, keywords: ['proteinuria', 'renal', 'preeclampsia'], sortOrder: 4 },
  { code: 'DEPURACION_CREATININA', name: 'Depuración de creatinina en 24 horas', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: 'Orina 24 h + sangre', preparation: 'No requiere ayuno. Recolectar orina de 24 h + muestra de sangre al entregar', requiresFasting: false, keywords: ['depuracion', 'clearance', 'renal'], sortOrder: 5 },
  { code: 'TEST_EMBARAZO_ORINA', name: 'Test de embarazo en orina (Beta-HCG cualitativa)', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: 'No requiere ayuno. Preferible primera orina de la mañana', requiresFasting: false, isCommon: true, keywords: ['embarazo', 'hcg', 'gestacion'], sortOrder: 6 },
  { code: 'DROGAS_ABUSO_ORINA', name: 'Panel toxicológico / drogas en orina', ancillaryType: 'LABORATORIO', section: 'ORINA', sectionLabel: 'Orina', specimen: ORINA, preparation: 'No requiere ayuno. Muestra supervisada en frasco estéril', requiresFasting: false, keywords: ['drogas', 'toxicologico', 'orina'], sortOrder: 7 },

  // ==================== PARASITOLOGÍA Y HECES ====================
  { code: 'PARASITOLOGICO_SERIADO', name: 'Examen parasitológico seriado en heces (x 3)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'No requiere ayuno. Recolectar 3 muestras en días alternos', requiresFasting: false, isCommon: true, keywords: ['parasitologico', 'heces', 'parasitos', 'eda'], sortOrder: 1 },
  { code: 'PARASITOLOGICO_SIMPLE', name: 'Examen parasitológico simple en heces', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: HECES_PREP, requiresFasting: false, keywords: ['parasitologico', 'heces'], sortOrder: 2 },
  { code: 'TEST_GRAHAM', name: 'Test de Graham (oxiuros)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: 'Cinta adhesiva perianal', preparation: 'No requiere ayuno. Tomar al despertar en la mañana antes de bañarse o defecar', requiresFasting: false, keywords: ['graham', 'oxiuros', 'picazon anal'], sortOrder: 3 },
  { code: 'REACCION_INFLAMATORIA_HECES', name: 'Reacción inflamatoria en heces (leucocitos fecales)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: HECES_PREP, requiresFasting: false, isCommon: true, keywords: ['reaccion inflamatoria', 'heces', 'diarrea', 'eda'], sortOrder: 4 },
  { code: 'THEVENON_SANGRE_OCULTA', name: 'Sangre oculta en heces (Thevenon)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'No requiere ayuno. Evitar carnes rojas, beterraga y AINEs 48 h antes', requiresFasting: false, keywords: ['thevenon', 'sangre oculta', 'heces', 'gastritis'], sortOrder: 5 },
  { code: 'COPROCULTIVO', name: 'Coprocultivo + antibiograma', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'No requiere ayuno. Muestra fresca en frasco estéril previo a antibióticos', requiresFasting: false, keywords: ['coprocultivo', 'diarrea', 'eda'], sortOrder: 6 },
  { code: 'HPYLORI_ANTIGENO_HECES', name: 'Helicobacter pylori (antígeno en heces)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'No requiere ayuno. Suspender omeprazol/IBP y antibióticos 14 días antes si es posible', requiresFasting: false, isCommon: true, keywords: ['helicobacter', 'pylori', 'gastritis'], sortOrder: 7 },
  { code: 'ROTAVIRUS_ADENOVIRUS_HECES', name: 'Rotavirus / Adenovirus en heces', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: HECES_PREP, requiresFasting: false, keywords: ['rotavirus', 'diarrea', 'pediatria'], sortOrder: 8 },
  { code: 'SUSTANCIAS_REDUCTORAS_HECES', name: 'Sustancias reductoras y pH fecal (intolerancia lactosa)', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'No requiere ayuno. Muestra líquida/semilíquida fresca (< 1 h)', requiresFasting: false, keywords: ['sustancias reductoras', 'lactosa', 'diarrea'], sortOrder: 9 },
  { code: 'CALPROTECTINA_FECAL', name: 'Calprotectina fecal cuantitativa', ancillaryType: 'LABORATORIO', section: 'PARASITOLOGIA', sectionLabel: 'Parasitología y Heces', specimen: HECES, preparation: 'No requiere ayuno. Evitar AINEs 7 días antes si es posible', requiresFasting: false, keywords: ['calprotectina', 'colon', 'colitis', 'diarrea cronica'], sortOrder: 10 },

  // ==================== SEROLOGÍA E INMUNOLOGÍA ====================
  { code: 'STREP_A_RAPIDO', name: 'Prueba rápida Estreptococo grupo A (hisopado faríngeo)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: 'Hisopado faríngeo', preparation: 'No requiere ayuno. Evitar enjuagues bucales 2 h antes', requiresFasting: false, isCommon: true, keywords: ['estreptococo', 'strep a', 'faringitis', 'amigdalitis', 'garganta'], sortOrder: 1 },
  { code: 'COVID_ANTIGENO', name: 'COVID-19 (Prueba antigénica hisopado nasofaríngeo)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: 'Hisopado nasofaríngeo', preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['covid', 'sars', 'antigeno', 'tos', 'fiebre'], sortOrder: 2 },
  { code: 'INFLUENZA_ANTIGENO', name: 'Influenza A / B (Prueba rápida)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: 'Hisopado nasofaríngeo', preparation: SIN_AYUNO, requiresFasting: false, keywords: ['influenza', 'gripe', 'tos', 'fiebre'], sortOrder: 3 },
  { code: 'RPR_VDRL', name: 'RPR / VDRL (Sífilis)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['vdrl', 'rpr', 'sifilis', 'ets', 'prenatal'], sortOrder: 4 },
  { code: 'VIH_PRUEBA_RAPIDA', name: 'VIH 1/2 (Prueba rápida / ELISA)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['vih', 'hiv', 'ets', 'prenatal'], sortOrder: 5 },
  { code: 'HBSAG', name: 'Hepatitis B — Antígeno de superficie (HBsAg)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['hepatitis b', 'hbsag', 'ets', 'prenatal'], sortOrder: 6 },
  { code: 'ANTI_HCV', name: 'Hepatitis C — Anticuerpos (Anti-HCV)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['hepatitis c', 'hcv'], sortOrder: 7 },
  { code: 'HEPATITIS_A_IGM', name: 'Hepatitis A — IgM', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['hepatitis a', 'ictericia'], sortOrder: 8 },
  { code: 'FACTOR_REUMATOIDEO', name: 'Factor reumatoideo (FR)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['factor reumatoideo', 'artritis'], sortOrder: 9 },
  { code: 'ANTI_CCP', name: 'Anticuerpos anti-CCP', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ccp', 'artritis reumatoide'], sortOrder: 10 },
  { code: 'ASO', name: 'Antiestreptolisina O (ASO)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['aso', 'estreptococo', 'faringitis'], sortOrder: 11 },
  { code: 'ANA', name: 'Anticuerpos antinucleares (ANA)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ana', 'lupus', 'autoinmune'], sortOrder: 12 },
  { code: 'AGLUTINACIONES_WIDAL', name: 'Aglutinaciones febriles (Tifoidea / Brucella)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['widal', 'aglutinaciones', 'tifoidea', 'brucella', 'fiebre'], sortOrder: 13 },
  { code: 'DENGUE_NS1_IGM_IGG', name: 'Dengue (Antígeno NS1 / IgM / IgG)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['dengue', 'ns1', 'fiebre'], sortOrder: 14 },
  { code: 'HPYLORI_ANTICUERPOS', name: 'Helicobacter pylori (Anticuerpos IgG / IgM)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['helicobacter', 'pylori'], sortOrder: 15 },
  { code: 'TORCH_PERFIL', name: 'Perfil TORCH (Toxoplasma, Rubéola, CMV, Herpes)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['torch', 'toxoplasma', 'prenatal'], sortOrder: 16 },
  { code: 'INMUNOGLOBULINA_E', name: 'Inmunoglobulina E total (IgE — alergias)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ige', 'alergia', 'asma', 'rinitis', 'dermatitis'], sortOrder: 17 },
  { code: 'CHLAMYDIA_TRACHOMATIS', name: 'Chlamydia trachomatis (IgG / IgM o antígeno)', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['clamidia', 'chlamydia', 'its', 'ets'], sortOrder: 18 },
  { code: 'TOXOPLASMA_IGG_IGM', name: 'Toxoplasma IgG / IgM', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['toxoplasma', 'prenatal', 'embarazo'], sortOrder: 19 },
  { code: 'COMPLEMENTO_C3_C4', name: 'Complemento sérico C3 y C4', ancillaryType: 'LABORATORIO', section: 'SEROLOGIA', sectionLabel: 'Serología e Inmunología', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['complemento', 'c3', 'c4', 'lupus'], sortOrder: 20 },

  // ==================== HORMONAS ====================
  { code: 'TSH', name: 'TSH (Hormona estimulante de tiroides)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'No requiere ayuno obligatorio (si toma levotiroxina, tomar la muestra antes de la dosis)', requiresFasting: false, isCommon: true, keywords: ['tsh', 'tiroides', 'hipotiroidismo'], sortOrder: 1 },
  { code: 'T4_LIBRE', name: 'T4 libre (Tiroxina libre)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'No requiere ayuno obligatorio (antes de dosis de levotiroxina)', requiresFasting: false, isCommon: true, keywords: ['t4', 'tiroides'], sortOrder: 2 },
  { code: 'T3_TOTAL', name: 'T3 total / libre', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['t3', 'tiroides'], sortOrder: 3 },
  { code: 'ANTI_TPO', name: 'Anticuerpos anti-TPO (tiroperoxidasa)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['tpo', 'hashimoto', 'tiroides'], sortOrder: 4 },
  { code: 'BETA_HCG_CUANTITATIVA', name: 'Beta-HCG cuantitativa en sangre', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['hcg', 'embarazo', 'beta'], sortOrder: 5 },
  { code: 'PROLACTINA', name: 'Prolactina', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'Ayuno de 8 horas, reposo 30 min antes de la extracción, entre 8:00 y 10:00 a. m.', requiresFasting: true, keywords: ['prolactina', 'galactorrea', 'amenorrea'], sortOrder: 6 },
  { code: 'FSH', name: 'FSH (Hormona folículo estimulante)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'No requiere ayuno. Preferible día 2 a 5 del ciclo menstrual', requiresFasting: false, keywords: ['fsh', 'ovario', 'menopausia', 'sop'], sortOrder: 7 },
  { code: 'LH', name: 'LH (Hormona luteinizante)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'No requiere ayuno. Preferible día 2 a 5 del ciclo menstrual', requiresFasting: false, keywords: ['lh', 'sop', 'ovario'], sortOrder: 8 },
  { code: 'ESTRADIOL', name: 'Estradiol (E2)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['estradiol', 'menopausia'], sortOrder: 9 },
  { code: 'PROGESTERONA', name: 'Progesterona', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'No requiere ayuno. Preferible día 21 del ciclo menstrual', requiresFasting: false, keywords: ['progesterona', 'ovulacion'], sortOrder: 10 },
  { code: 'TESTOSTERONA_TOTAL', name: 'Testosterona total', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'Ayuno de 8 horas. Tomar entre 7:00 y 9:00 a. m.', requiresFasting: true, keywords: ['testosterona', 'sop', 'androgenos'], sortOrder: 11 },
  { code: 'CORTISOL_AM', name: 'Cortisol basal (8:00 a. m.)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: 'Ayuno de 8 horas. Tomar a las 8:00 a. m. tras 15 min de reposo', requiresFasting: true, keywords: ['cortisol', 'suprarrenal'], sortOrder: 12 },
  { code: 'INSULINA_BASAL', name: 'Insulina basal (HOMA-IR)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['insulina', 'homa', 'resistencia', 'sop'], sortOrder: 13 },
  { code: 'PTH_PARATOHORMONA', name: 'Paratohormona (PTH intacta)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['pth', 'paratiroides', 'calcio'], sortOrder: 14 },
  { code: 'DHEA_S', name: 'DHEA-Sulfato (DHEA-S)', ancillaryType: 'LABORATORIO', section: 'HORMONAS', sectionLabel: 'Hormonas', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['dhea', 'sop', 'hirsutismo'], sortOrder: 15 },

  // ==================== VITAMINAS Y HIERRO ====================
  { code: 'FERRITINA', name: 'Ferritina sérica', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['ferritina', 'anemia', 'hierro'], sortOrder: 1 },
  { code: 'HIERRO_SERICO', name: 'Hierro sérico', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: 'Ayuno obligatorio de 8 a 12 horas (tomar en la mañana, sin suplemento de hierro 24 h antes)', requiresFasting: true, keywords: ['hierro', 'anemia'], sortOrder: 2 },
  { code: 'TIBC_TRANSFERRINA', name: 'Transferrina / TIBC (saturación de transferrina)', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['transferrina', 'tibc', 'anemia'], sortOrder: 3 },
  { code: 'VITAMINA_B12', name: 'Vitamina B12', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['b12', 'vitamina', 'anemia', 'neuropatia'], sortOrder: 4 },
  { code: 'ACIDO_FOLICO', name: 'Ácido fólico (Folato sérico)', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: AYUNO_8_12, requiresFasting: true, keywords: ['folico', 'folato', 'anemia'], sortOrder: 5 },
  { code: 'VITAMINA_D', name: 'Vitamina D (25-OH)', ancillaryType: 'LABORATORIO', section: 'VITAMINAS_HIERRO', sectionLabel: 'Vitaminas y Hierro', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['vitamina d', 'osteoporosis'], sortOrder: 6 },

  // ==================== MARCADORES TUMORALES ====================
  { code: 'PSA_TOTAL', name: 'PSA total (Antígeno prostático específico)', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: 'No requiere ayuno. Evitar eyaculación, ciclismo o tacto rectal 48 h antes', requiresFasting: false, keywords: ['psa', 'prostata'], sortOrder: 1 },
  { code: 'PSA_LIBRE', name: 'PSA libre', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: 'No requiere ayuno. Evitar eyaculación o ciclismo 48 h antes', requiresFasting: false, keywords: ['psa', 'prostata'], sortOrder: 2 },
  { code: 'CA_125', name: 'CA 125', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ca 125', 'ovario'], sortOrder: 3 },
  { code: 'CA_19_9', name: 'CA 19-9', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['ca 19-9', 'pancreas'], sortOrder: 4 },
  { code: 'CEA', name: 'Antígeno carcinoembrionario (CEA)', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['cea', 'colon'], sortOrder: 5 },
  { code: 'AFP', name: 'Alfa-fetoproteína (AFP)', ancillaryType: 'LABORATORIO', section: 'MARCADORES', sectionLabel: 'Marcadores Tumorales', specimen: SANGRE, preparation: SIN_AYUNO, requiresFasting: false, keywords: ['afp', 'higado'], sortOrder: 6 },

  // ==================== MICROBIOLOGÍA Y CITOLOGÍA ====================
  { code: 'BK_ESPUTO', name: 'Baciloscopía de esputo (BK x 2)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Esputo', preparation: 'No requiere ayuno. Muestra matutina profunda en frasco estéril', requiresFasting: false, isCommon: true, keywords: ['bk', 'tuberculosis', 'tbc', 'esputo', 'tos'], sortOrder: 1 },
  { code: 'CULTIVO_FARINGEO', name: 'Cultivo faríngeo + antibiograma', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Hisopado faríngeo', preparation: 'No requiere ayuno. Sin antibióticos ni enjuagues bucales previos', requiresFasting: false, keywords: ['faringeo', 'garganta', 'amigdalitis'], sortOrder: 2 },
  { code: 'CULTIVO_SECRECION', name: 'Cultivo de secreción + antibiograma (especificar sitio)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Secreción / herida', preparation: 'No requiere ayuno. Antes de iniciar antibióticos o cremas tópicas', requiresFasting: false, keywords: ['cultivo', 'secrecion', 'herida', 'absceso'], sortOrder: 3 },
  { code: 'SECRECION_VAGINAL_DIRECTO', name: 'Examen directo y cultivo de secreción vaginal', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Secreción vaginal', preparation: 'No requiere ayuno. Sin óvulos, cremas ni duchas vaginales 48 h antes', requiresFasting: false, keywords: ['vaginal', 'flujo', 'vaginitis', 'candidiasis'], sortOrder: 4 },
  { code: 'KOH_MICOLOGICO', name: 'Examen micológico directo (KOH)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Escamas piel / uñas', preparation: 'No requiere ayuno. Sin antimicóticos tópicos ni esmalte 7 días antes', requiresFasting: false, keywords: ['koh', 'hongos', 'micosis', 'onicomicosis'], sortOrder: 5 },
  { code: 'HEMOCULTIVO', name: 'Hemocultivo x 2 + antibiograma', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: SANGRE, preparation: 'No requiere ayuno. Ideal antes de iniciar antibióticos', requiresFasting: false, keywords: ['hemocultivo', 'bacteriemia', 'fiebre'], sortOrder: 6 },
  { code: 'ESPERMATOGRAMA', name: 'Espermatograma completo', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Semen', preparation: 'No requiere ayuno. Abstinencia sexual de 3 a 5 días', requiresFasting: false, keywords: ['espermatograma', 'fertilidad', 'semen'], sortOrder: 7 },
  { code: 'PAPANICOLAOU', name: 'Citología cervicovaginal (Papanicolaou / PAP)', ancillaryType: 'LABORATORIO', section: 'MICROBIOLOGIA', sectionLabel: 'Microbiología y Citología', specimen: 'Extendidos cervicales', preparation: 'No requiere ayuno. Sin menstruación, relaciones ni óvulos 48 h antes', requiresFasting: false, keywords: ['pap', 'papanicolaou', 'cuello uterino'], sortOrder: 8 },

  // ==================== RADIOGRAFÍAS ====================
  { code: 'RX_TORAX_PA_LAT', name: 'Radiografía de tórax PA y lateral', ancillaryType: 'RADIOGRAFIA', section: 'TORAX', sectionLabel: 'Tórax', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['rx torax', 'placa torax', 'pulmones', 'neumonia', 'tos'], sortOrder: 1 },
  { code: 'RX_TORAX_PA', name: 'Radiografía de tórax PA (frontal)', ancillaryType: 'RADIOGRAFIA', section: 'TORAX', sectionLabel: 'Tórax', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['rx torax', 'preoperatorio'], sortOrder: 2 },
  { code: 'RX_SENOS_PARANASALES', name: 'Radiografía de senos paranasales (Waters / Caldwell)', ancillaryType: 'RADIOGRAFIA', section: 'CRANEO_CARA', sectionLabel: 'Cráneo y Cara', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['senos paranasales', 'sinusitis', 'waters'], sortOrder: 1 },
  { code: 'RX_COLUMNA_CERVICAL', name: 'Radiografía de columna cervical AP y lateral', ancillaryType: 'RADIOGRAFIA', section: 'COLUMNA', sectionLabel: 'Columna', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['columna cervical', 'cuello', 'cervicalgia'], sortOrder: 1 },
  { code: 'RX_COLUMNA_DORSAL', name: 'Radiografía de columna dorsal AP y lateral', ancillaryType: 'RADIOGRAFIA', section: 'COLUMNA', sectionLabel: 'Columna', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['dorsal', 'espalda', 'escoliosis'], sortOrder: 2 },
  { code: 'RX_COLUMNA_LUMBAR', name: 'Radiografía de columna lumbosacra AP y lateral', ancillaryType: 'RADIOGRAFIA', section: 'COLUMNA', sectionLabel: 'Columna', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['columna lumbar', 'lumbalgia', 'espalda'], sortOrder: 3 },
  { code: 'RX_ABDOMEN_SIMPLE', name: 'Radiografía simple de abdomen (de pie y decúbito)', ancillaryType: 'RADIOGRAFIA', section: 'ABDOMEN', sectionLabel: 'Abdomen', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['abdomen', 'obstruccion', 'calculo'], sortOrder: 1 },
  { code: 'RX_HOMBRO', name: 'Radiografía de hombro (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['hombro', 'clavicula', 'luxacion'], sortOrder: 1 },
  { code: 'RX_MANO_MUNECA', name: 'Radiografía de mano / muñeca (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['mano', 'muneca', 'fractura'], sortOrder: 2 },
  { code: 'RX_PELVIS_CADERA', name: 'Radiografía de pelvis / cadera (AP)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['pelvis', 'cadera', 'artrosis'], sortOrder: 3 },
  { code: 'RX_RODILLA', name: 'Radiografía de rodilla AP y lateral (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['rodilla', 'gonartrosis'], sortOrder: 4 },
  { code: 'RX_TOBILLO_PIE', name: 'Radiografía de tobillo / pie (especificar lado)', ancillaryType: 'RADIOGRAFIA', section: 'EXTREMIDADES', sectionLabel: 'Extremidades', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['tobillo', 'pie', 'esguince', 'fractura'], sortOrder: 5 },
  { code: 'MAMOGRAFIA_BILATERAL', name: 'Mamografía bilateral digital', ancillaryType: 'RADIOGRAFIA', section: 'MAMA', sectionLabel: 'Mama y Densitometría', preparation: 'No requiere ayuno. No usar desodorante, talco ni cremas en axilas/mamas el día del examen', requiresFasting: false, keywords: ['mamografia', 'mama', 'tamizaje'], sortOrder: 1 },
  { code: 'DENSITOMETRIA_OSEA', name: 'Densitometría ósea (columna y cadera)', ancillaryType: 'RADIOGRAFIA', section: 'MAMA', sectionLabel: 'Mama y Densitometría', preparation: 'No requiere ayuno. No tomar suplementos de calcio 24 h antes', requiresFasting: false, keywords: ['densitometria', 'osteoporosis', 'huesos'], sortOrder: 2 },

  // ==================== ECOGRAFÍAS ====================
  { code: 'ECO_ABDOMINAL_COMPLETA', name: 'Ecografía abdominal completa (hígado, vesícula, páncreas, bazo, riñones)', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Ayuno obligatorio de 6 a 8 horas (para evaluar vesícula biliar)', requiresFasting: true, isCommon: true, keywords: ['ecografia abdominal', 'vesicula', 'higado', 'calculos'], sortOrder: 1 },
  { code: 'ECO_HIGADO_VIAS_BILIARES', name: 'Ecografía de hígado y vías biliares', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'Ayuno obligatorio de 6 a 8 horas', requiresFasting: true, keywords: ['higado graso', 'vesicula', 'colelitiasis'], sortOrder: 2 },
  { code: 'ECO_RENAL_VIAS_URINARIAS', name: 'Ecografía renal y de vías urinarias', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'No requiere ayuno. Vejiga llena (tomar 4 vasos de agua 1 h antes sin orinar)', requiresFasting: false, isCommon: true, keywords: ['renal', 'rinon', 'calculo', 'vejiga', 'itu'], sortOrder: 3 },
  { code: 'ECO_PELVICA', name: 'Ecografía pélvica suprapúbica', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'No requiere ayuno. Vejiga llena (tomar 4 vasos de agua 1 h antes)', requiresFasting: false, isCommon: true, keywords: ['pelvica', 'utero', 'ovarios'], sortOrder: 4 },
  { code: 'ECO_TRANSVAGINAL', name: 'Ecografía transvaginal', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'No requiere ayuno. Vejiga vacía al momento del examen', requiresFasting: false, keywords: ['transvaginal', 'ginecologica'], sortOrder: 5 },
  { code: 'ECO_PROSTATICA', name: 'Ecografía prostática (con residuo postmiccional)', ancillaryType: 'ECOGRAFIA', section: 'ABDOMEN_PELVIS', sectionLabel: 'Abdomen y Pelvis', preparation: 'No requiere ayuno. Vejiga llena (tomar 4 vasos de agua 1 h antes)', requiresFasting: false, keywords: ['prostata'], sortOrder: 6 },
  { code: 'ECO_OBSTETRICA', name: 'Ecografía obstétrica', ancillaryType: 'ECOGRAFIA', section: 'OBSTETRICIA', sectionLabel: 'Obstetricia', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['obstetrica', 'embarazo', 'feto'], sortOrder: 1 },
  { code: 'ECO_OBSTETRICA_MORFOLOGICA', name: 'Ecografía obstétrica morfológica (20–24 semanas)', ancillaryType: 'ECOGRAFIA', section: 'OBSTETRICIA', sectionLabel: 'Obstetricia', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['morfologica', 'embarazo', 'obstetrica'], sortOrder: 2 },
  { code: 'ECO_TIROIDEA', name: 'Ecografía tiroidea / cuello', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['tiroides', 'cuello', 'nodulo', 'bocio'], sortOrder: 1 },
  { code: 'ECO_MAMARIA', name: 'Ecografía mamaria bilateral', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['mama', 'senos', 'nodulo mamario'], sortOrder: 2 },
  { code: 'ECO_PARTES_BLANDAS', name: 'Ecografía de partes blandas (pared abdominal / región específica)', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['partes blandas', 'hernia', 'lipoma', 'quiste', 'bulto'], sortOrder: 3 },
  { code: 'ECO_MUSCULOESQUELETICA', name: 'Ecografía musculoesquelética (hombro / rodilla / tobillo)', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['hombro', 'manguito rotador', 'tendon', 'rodilla'], sortOrder: 4 },
  { code: 'ECO_TESTICULAR', name: 'Ecografía testicular / escrotal Doppler', ancillaryType: 'ECOGRAFIA', section: 'PARTES_BLANDAS', sectionLabel: 'Tiroides, Mama y Partes Blandas', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['testicular', 'escrotal', 'varicocele'], sortOrder: 5 },
  { code: 'ECO_DOPPLER_VENOSO_MMII', name: 'Ecografía Doppler venoso de miembros inferiores', ancillaryType: 'ECOGRAFIA', section: 'VASCULAR', sectionLabel: 'Doppler Vascular', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['doppler', 'varices', 'tvp', 'piernas'], sortOrder: 1 },
  { code: 'ECO_DOPPLER_ARTERIAL_MMII', name: 'Ecografía Doppler arterial de miembros inferiores', ancillaryType: 'ECOGRAFIA', section: 'VASCULAR', sectionLabel: 'Doppler Vascular', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['doppler', 'arterial', 'pie diabetico'], sortOrder: 2 },
  { code: 'ECO_DOPPLER_CAROTIDEO', name: 'Ecografía Doppler de vasos carotídeos', ancillaryType: 'ECOGRAFIA', section: 'VASCULAR', sectionLabel: 'Doppler Vascular', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['carotida', 'doppler', 'acv'], sortOrder: 3 },

  // ==================== TOMOGRAFÍA (TAC / TEM) ====================
  { code: 'TAC_CEREBRO_SC', name: 'Tomografía (TEM) cerebral sin contraste', ancillaryType: 'TOMOGRAFIA', section: 'TAC_NEURO', sectionLabel: 'Neurología / Cabeza', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['tac', 'tem', 'cerebro', 'cefalea', 'tec', 'acv'], sortOrder: 1 },
  { code: 'TAC_CEREBRO_CC', name: 'Tomografía (TEM) cerebral con contraste', ancillaryType: 'TOMOGRAFIA', section: 'TAC_NEURO', sectionLabel: 'Neurología / Cabeza', preparation: 'Ayuno obligatorio de 6 horas + resultado reciente de Creatinina sérica', requiresFasting: true, keywords: ['tac', 'cerebro', 'contraste'], sortOrder: 2 },
  { code: 'TAC_SENOS_PARANASALES', name: 'Tomografía (TEM) de senos paranasales', ancillaryType: 'TOMOGRAFIA', section: 'TAC_NEURO', sectionLabel: 'Neurología / Cabeza', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['sinusitis cronica', 'senos paranasales', 'tac'], sortOrder: 3 },
  { code: 'TAC_TORAX_SC', name: 'Tomografía (TEM) de tórax de alta resolución (sin contraste)', ancillaryType: 'TOMOGRAFIA', section: 'TAC_TORAX_ABD', sectionLabel: 'Tórax y Abdomen', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['tac', 'torax', 'pulmon', 'nodulo'], sortOrder: 4 },
  { code: 'TAC_ABDOMEN_PELVIS_CC', name: 'Tomografía (TEM) abdomino-pélvica con contraste', ancillaryType: 'TOMOGRAFIA', section: 'TAC_TORAX_ABD', sectionLabel: 'Tórax y Abdomen', preparation: 'Ayuno obligatorio de 6 horas + Creatinina sérica reciente', requiresFasting: true, isCommon: true, keywords: ['tac', 'abdomen', 'pelvis', 'contraste'], sortOrder: 5 },
  { code: 'UROTEM_SC', name: 'UroTEM (Tomografía urológica sin contraste)', ancillaryType: 'TOMOGRAFIA', section: 'TAC_TORAX_ABD', sectionLabel: 'Tórax y Abdomen', preparation: 'No requiere ayuno. Vejiga moderadamente llena', requiresFasting: false, isCommon: true, keywords: ['urotem', 'calculo renal', 'litiasis', 'colico renal'], sortOrder: 6 },
  { code: 'TAC_COLUMNA_LUMBAR', name: 'Tomografía (TEM) de columna lumbosacra', ancillaryType: 'TOMOGRAFIA', section: 'TAC_COLUMNA', sectionLabel: 'Columna y Osteoarticular', preparation: IMAGEN_SIN_PREP, requiresFasting: false, keywords: ['columna', 'lumbar', 'hernia', 'tac'], sortOrder: 7 },

  // ==================== RESONANCIA MAGNÉTICA (RMN) ====================
  { code: 'RMN_CEREBRO', name: 'Resonancia magnética (RMN) cerebral', ancillaryType: 'RESONANCIA', section: 'RMN_NEURO', sectionLabel: 'Neurología', preparation: 'No requiere ayuno. Retirar objetos metálicos', requiresFasting: false, isCommon: true, keywords: ['rmn', 'resonancia', 'cerebro', 'migraña', 'convulsion'], sortOrder: 1 },
  { code: 'RMN_COLUMNA_LUMBAR', name: 'Resonancia magnética (RMN) de columna lumbosacra', ancillaryType: 'RESONANCIA', section: 'RMN_COLUMNA', sectionLabel: 'Columna vertebral', preparation: 'No requiere ayuno. Retirar objetos metálicos', requiresFasting: false, isCommon: true, keywords: ['rmn', 'hernia discal', 'ciatica', 'lumbalgia'], sortOrder: 2 },
  { code: 'RMN_COLUMNA_CERVICAL', name: 'Resonancia magnética (RMN) de columna cervical', ancillaryType: 'RESONANCIA', section: 'RMN_COLUMNA', sectionLabel: 'Columna vertebral', preparation: 'No requiere ayuno. Retirar objetos metálicos', requiresFasting: false, keywords: ['rmn', 'cervical', 'radiculopatia'], sortOrder: 3 },
  { code: 'RMN_RODILLA', name: 'Resonancia magnética (RMN) de rodilla', ancillaryType: 'RESONANCIA', section: 'RMN_MSK', sectionLabel: 'Musculoesquelético', preparation: 'No requiere ayuno. Retirar objetos metálicos', requiresFasting: false, isCommon: true, keywords: ['rmn', 'rodilla', 'menisco', 'ligamento'], sortOrder: 4 },
  { code: 'RMN_HOMBRO', name: 'Resonancia magnética (RMN) de hombro', ancillaryType: 'RESONANCIA', section: 'RMN_MSK', sectionLabel: 'Musculoesquelético', preparation: 'No requiere ayuno. Retirar objetos metálicos', requiresFasting: false, keywords: ['rmn', 'hombro', 'manguito rotador'], sortOrder: 5 },
  { code: 'RMN_ABDOMEN_COLANGIO', name: 'Colangiorresonancia magnética', ancillaryType: 'RESONANCIA', section: 'RMN_ABDOMEN', sectionLabel: 'Abdomen y Pelvis', preparation: 'Ayuno obligatorio de 6 horas', requiresFasting: true, keywords: ['colangioresonancia', 'via biliar', 'vesicula'], sortOrder: 6 },

  // ==================== CARDIOLOGÍA ====================
  { code: 'CARD_EKG_12', name: 'Electrocardiograma (EKG de 12 derivaciones) + informe', ancillaryType: 'CARDIOLOGIA', section: 'CARD_BASICO', sectionLabel: 'Cardiología diagnóstica', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['ekg', 'ecg', 'electrocardiograma', 'arritmia', 'dolor toracico', 'hipertension'], sortOrder: 1 },
  { code: 'CARD_RIESGO_QUIRURGICO', name: 'Evaluación cardiológica y Riesgo Quirúrgico (incluye EKG)', ancillaryType: 'CARDIOLOGIA', section: 'CARD_BASICO', sectionLabel: 'Cardiología diagnóstica', preparation: 'No requiere ayuno. Traer exámenes preoperatorios', requiresFasting: false, isCommon: true, keywords: ['riesgo quirurgico', 'preoperatorio', 'rq'], sortOrder: 2 },
  { code: 'CARD_ECOCARDIOGRAMA', name: 'Ecocardiograma transtorácico Doppler color', ancillaryType: 'CARDIOLOGIA', section: 'CARD_IMAGEN', sectionLabel: 'Cardiología avanzada', preparation: IMAGEN_SIN_PREP, requiresFasting: false, isCommon: true, keywords: ['ecocardiograma', 'soplo', 'insuficiencia cardiaca'], sortOrder: 3 },
  { code: 'CARD_MAPA_24H', name: 'Monitoreo ambulatorio de presión arterial (MAPA 24 h)', ancillaryType: 'CARDIOLOGIA', section: 'CARD_MONITOREO', sectionLabel: 'Monitoreo ambulatorio', preparation: 'No requiere ayuno. Acudir con polo de manga corta holgada', requiresFasting: false, isCommon: true, keywords: ['mapa', 'presion arterial', 'hipertension'], sortOrder: 4 },
  { code: 'CARD_HOLTER_24H', name: 'Holter electrocardiográfico de 24 horas', ancillaryType: 'CARDIOLOGIA', section: 'CARD_MONITOREO', sectionLabel: 'Monitoreo ambulatorio', preparation: 'No requiere ayuno. Bañarse antes; no usar cremas en el pecho', requiresFasting: false, isCommon: true, keywords: ['holter', 'palpitaciones', 'arritmia'], sortOrder: 5 },
  { code: 'CARD_PRUEBA_ESFUERZO', name: 'Prueba de esfuerzo (Ergometría)', ancillaryType: 'CARDIOLOGIA', section: 'CARD_AVANZADO', sectionLabel: 'Cardiología avanzada', preparation: 'No requiere ayuno estricto (comida ligera 2 h antes). Ropa cómoda y zapatillas; no café 12 h antes', requiresFasting: false, keywords: ['ergometria', 'prueba de esfuerzo', 'isquemia'], sortOrder: 6 },

  // ==================== ENDOSCOPÍA ====================
  { code: 'ENDO_ALTA', name: 'Endoscopía digestiva alta (videoendoscopía + biopsia si aplica)', ancillaryType: 'ENDOSCOPIA', section: 'ENDO_DIGESTIVA', sectionLabel: 'Endoscopía digestiva', preparation: 'Ayuno estricto de 8 horas (ni líquidos). Acudir con acompañante', requiresFasting: true, isCommon: true, keywords: ['endoscopia', 'gastritis', 'ulcera', 'helicobacter', 'reflujo'], sortOrder: 1 },
  { code: 'ENDO_TEST_UREASA', name: 'Test rápido de ureasa (Helicobacter pylori) en endoscopía', ancillaryType: 'ENDOSCOPIA', section: 'ENDO_DIGESTIVA', sectionLabel: 'Endoscopía digestiva', preparation: 'Se realiza durante la endoscopía (ayuno de 8 horas)', requiresFasting: true, keywords: ['ureasa', 'helicobacter'], sortOrder: 2 },
  { code: 'ENDO_COLONOSCOPIA', name: 'Colonoscopía total (con preparación colónica)', ancillaryType: 'ENDOSCOPIA', section: 'ENDO_DIGESTIVA', sectionLabel: 'Endoscopía digestiva', preparation: 'Ayuno + dieta líquida y preparación evacuante 24 h antes. Acudir con acompañante', requiresFasting: true, isCommon: true, keywords: ['colonoscopia', 'polipo', 'sangrado rectal', 'tamizaje colon'], sortOrder: 3 },

  // ==================== ANATOMÍA PATOLÓGICA ====================
  { code: 'PAT_PAP', name: 'Papanicolaou cervical (citología exfoliativa)', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_CITOLOGIA', sectionLabel: 'Citología y Tamizaje', specimen: 'Extendidos cervicales', preparation: 'No requiere ayuno. Sin menstruación, relaciones ni óvulos 48 h antes', requiresFasting: false, isCommon: true, keywords: ['pap', 'papanicolaou', 'cuello uterino', 'ginecologia'], sortOrder: 1 },
  { code: 'PAT_PAP_BASE_LIQUIDA', name: 'Citología en base líquida + Tipificación VPH', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_CITOLOGIA', sectionLabel: 'Citología y Tamizaje', specimen: 'Muestra cervical en medio líquido', preparation: 'No requiere ayuno. Sin menstruación, relaciones ni óvulos 48 h antes', requiresFasting: false, isCommon: true, keywords: ['vph', 'pap', 'base liquida'], sortOrder: 2 },
  { code: 'PAT_BIOPSIA_PEQUENA', name: 'Estudio anatomopatológico de biopsia pequeña (piel / mucosa / pólipo)', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_BIOPSIA', sectionLabel: 'Biopsias', specimen: 'Tejido fijado en formol 10%', preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['biopsia', 'patologia', 'lunar', 'polipo'], sortOrder: 3 },
  { code: 'PAT_BAAF_TIROIDES', name: 'Citología por punción aspiración con aguja fina (BAAF)', ancillaryType: 'ANATOMIA_PATOLOGICA', section: 'PAT_CITOLOGIA', sectionLabel: 'Citología y Tamizaje', specimen: 'Extendidos de punción', preparation: SIN_AYUNO, requiresFasting: false, keywords: ['baaf', 'tiroides', 'ganglio', 'mama'], sortOrder: 4 },

  // ==================== PROCEDIMIENTOS ====================
  { code: 'PROC_ESPIROMETRIA_BD', name: 'Espirometría basal y post-broncodilatador', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_RESP', sectionLabel: 'Procedimientos diagnósticos', preparation: 'No requiere ayuno. Suspender inhaladores 6-12 h antes según indicación médica', requiresFasting: false, isCommon: true, keywords: ['espirometria', 'asma', 'epoc', 'neumologia'], sortOrder: 1 },
  { code: 'PROC_AUDIOMETRIA', name: 'Audiometría tonal liminar', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_ORL', sectionLabel: 'Otorrinolaringología', preparation: 'No requiere ayuno. Evitar ruidos fuertes 12 h antes', requiresFasting: false, isCommon: true, keywords: ['audiometria', 'sordera', 'hipoacusia', 'oido'], sortOrder: 2 },
  { code: 'PROC_NEBULIZACION', name: 'Nebulización terapéutica en tópico (sesión)', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_TOPICO', sectionLabel: 'Tópico y Enfermería', preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['nebulizacion', 'asma', 'broncoespasmo'], sortOrder: 3 },
  { code: 'PROC_CURACION_HERIDA', name: 'Curación de herida / retiro de puntos', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_TOPICO', sectionLabel: 'Tópico y Enfermería', preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['curacion', 'herida', 'puntos', 'sutura'], sortOrder: 4 },
  { code: 'PROC_LAVADO_OIDO', name: 'Lavado de oído (extracción de tapón de cerumen)', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_ORL', sectionLabel: 'Otorrinolaringología', preparation: 'No requiere ayuno. Aplicar gotas ablandadoras si el médico lo indicó', requiresFasting: false, isCommon: true, keywords: ['lavado de oido', 'cerumen', 'tapon'], sortOrder: 5 },
  { code: 'PROC_APLICACION_IM_EV', name: 'Aplicación de medicamento inyectable (IM / EV)', ancillaryType: 'PROCEDIMIENTOS', section: 'PROC_TOPICO', sectionLabel: 'Tópico y Enfermería', preparation: SIN_AYUNO, requiresFasting: false, isCommon: true, keywords: ['inyectable', 'ampolla', 'suero', 'hidratacion'], sortOrder: 6 },
];

export const PANEL_SEEDS: PanelSeed[] = [
  {
    code: 'FARINGITIS_ESTREPTO',
    name: 'Faringoamigdalitis / Infección de garganta',
    description: 'Prueba rápida Estreptococo A, hemograma completo y PCR cuantitativa (sin ayuno).',
    ancillaryType: 'LABORATORIO',
    keywords: ['faringitis', 'amigdalitis', 'garganta', 'estreptococo'],
    studyCodes: ['STREP_A_RAPIDO', 'HEMOGRAMA_COMPLETO', 'PCR_CUANTITATIVA'],
  },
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
    description: 'Examen completo de orina y urocultivo con antibiograma (sin ayuno).',
    ancillaryType: 'LABORATORIO',
    keywords: ['itu', 'orina', 'cistitis', 'urocultivo'],
    studyCodes: ['EXAMEN_COMPLETO_ORINA', 'UROCULTIVO_ANTIBIOGRAMA'],
  },
  {
    code: 'EDA_PARASITOS',
    name: 'Diarrea / Parasitosis (EDA)',
    description: 'Reacción inflamatoria en heces y parasitológico seriado (sin ayuno).',
    ancillaryType: 'LABORATORIO',
    keywords: ['eda', 'diarrea', 'parasitos', 'heces'],
    studyCodes: ['REACCION_INFLAMATORIA_HECES', 'PARASITOLOGICO_SERIADO'],
  },
  {
    code: 'IRA_BASICO',
    name: 'Infección respiratoria (IRA)',
    description: 'Hemograma completo y PCR cuantitativa (sin ayuno).',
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
    description: 'VIH, RPR/VDRL y Hepatitis B (HBsAg).',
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
    description: 'Prueba antigénica de COVID-19 e Influenza A/B (sin ayuno).',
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
