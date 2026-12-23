/**
 * Mapeo inteligente de Diagnósticos CIE-10 -> códigos de exámenes y perfiles sugeridos.
 * Evita saturar al médico con pruebas irrelevantes (ej. hormonas o marcadores tumorales
 * para una faringitis) y muestra primero lo que realmente corresponde al diagnóstico.
 */

export interface DiagnosisHint {
  code: string;
  description: string;
}

export interface Cie10LabMatch {
  studyCodes: string[];
  panelCodes: string[];
  matchedLabels: string[];
}

interface Rule {
  label: string;
  prefixes: string[];
  keywords?: string[];
  studyCodes: string[];
  panelCodes: string[];
}

const RULES: Rule[] = [
  {
    label: 'Infección respiratoria alta / Faringoamigdalitis',
    prefixes: ['J00', 'J01', 'J02', 'J03', 'J04', 'J05', 'J06'],
    keywords: ['faring', 'amigdal', 'resfrio', 'rinofaring', 'sinusitis', 'laring'],
    studyCodes: [
      'STREP_A_RAPIDO',
      'HEMOGRAMA_COMPLETO',
      'PCR_CUANTITATIVA',
      'COVID_ANTIGENO',
      'INFLUENZA_ANTIGENO',
      'CULTIVO_FARINGEO',
      'ASO',
      'RX_SENOS_PARANASALES',
    ],
    panelCodes: ['FARINGITIS_ESTREPTO', 'IRA_BASICO', 'COVID_RESPIRATORIO'],
  },
  {
    label: 'Infección respiratoria baja / Bronquitis / Neumonía',
    prefixes: ['J09', 'J10', 'J11', 'J12', 'J13', 'J14', 'J15', 'J16', 'J17', 'J18', 'J20', 'J21', 'J22'],
    keywords: ['bronquit', 'neumon', 'influenza', 'covid'],
    studyCodes: [
      'HEMOGRAMA_COMPLETO',
      'PCR_CUANTITATIVA',
      'PROCALCITONINA',
      'BK_ESPUTO',
      'COVID_ANTIGENO',
      'INFLUENZA_ANTIGENO',
      'RX_TORAX_PA_LAT',
      'TAC_TORAX_SC',
    ],
    panelCodes: ['IRA_BASICO', 'COVID_RESPIRATORIO', 'RX_TORAX_BASICO'],
  },
  {
    label: 'Asma / Rinitis alérgica / EPOC',
    prefixes: ['J30', 'J44', 'J45'],
    keywords: ['asma', 'rinitis', 'epoc', 'broncoespasmo'],
    studyCodes: [
      'HEMOGRAMA_COMPLETO',
      'INMUNOGLOBULINA_E',
      'PROC_ESPIROMETRIA_BD',
      'PROC_NEBULIZACION',
      'RX_TORAX_PA_LAT',
    ],
    panelCodes: ['RX_TORAX_BASICO'],
  },
  {
    label: 'Infección urinaria / Vías urinarias',
    prefixes: ['N10', 'N11', 'N12', 'N20', 'N30', 'N34', 'N39'],
    keywords: ['urinari', 'cistitis', 'pielonefrit', 'calculo renal', 'litiasis', 'disuria'],
    studyCodes: [
      'EXAMEN_COMPLETO_ORINA',
      'UROCULTIVO_ANTIBIOGRAMA',
      'CREATININA',
      'UREA',
      'HEMOGRAMA_COMPLETO',
      'ECO_RENAL_VIAS_URINARIAS',
      'UROTEM_SC',
    ],
    panelCodes: ['ITU_ORINA', 'PERFIL_RENAL', 'TAC_COLICO_RENAL'],
  },
  {
    label: 'Diarrea aguda / Gastroenteritis / Parasitosis',
    prefixes: ['A00', 'A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'B77', 'B80', 'B82', 'K52'],
    keywords: ['diarrea', 'gastroenterit', 'parasit', 'oxiuro', 'giardia'],
    studyCodes: [
      'REACCION_INFLAMATORIA_HECES',
      'PARASITOLOGICO_SERIADO',
      'PARASITOLOGICO_SIMPLE',
      'COPROCULTIVO',
      'ROTAVIRUS_ADENOVIRUS_HECES',
      'TEST_GRAHAM',
      'HEMOGRAMA_COMPLETO',
      'SODIO_SERICO',
      'POTASIO_SERICO',
    ],
    panelCodes: ['EDA_PARASITOS'],
  },
  {
    label: 'Gastritis / Reflujo / Úlcera / Dispepsia',
    prefixes: ['K21', 'K25', 'K26', 'K27', 'K28', 'K29', 'K30'],
    keywords: ['gastrit', 'reflujo', 'ulcera', 'dispepsia', 'helicobacter'],
    studyCodes: [
      'HPYLORI_ANTIGENO_HECES',
      'THEVENON_SANGRE_OCULTA',
      'HEMOGRAMA_COMPLETO',
      'ENDO_ALTA',
      'ENDO_TEST_UREASA',
    ],
    panelCodes: ['GASTRITIS_HPYLORI', 'ENDO_GASTRITIS_HP'],
  },
  {
    label: 'Hígado / Vesícula / Dolor abdominal',
    prefixes: ['K70', 'K71', 'K72', 'K73', 'K74', 'K75', 'K76', 'K80', 'K81', 'K82', 'K83', 'K85', 'R10'],
    keywords: ['vesicul', 'higado', 'hepatit', 'colelit', 'pancreat', 'dolor abdominal'],
    studyCodes: [
      'TGO_AST',
      'TGP_ALT',
      'BILIRRUBINAS_TF',
      'FOSFATASA_ALCALINA',
      'GGT',
      'AMILASA',
      'LIPASA',
      'HEMOGRAMA_COMPLETO',
      'ECO_ABDOMINAL_COMPLETA',
      'ECO_HIGADO_VIAS_BILIARES',
    ],
    panelCodes: ['PERFIL_HEPATICO', 'DOLOR_ABDOMINAL_AGUDO'],
  },
  {
    label: 'Diabetes / Control glucémico',
    prefixes: ['E10', 'E11', 'E12', 'E13', 'E14', 'R73'],
    keywords: ['diabet', 'glucosa', 'hipergluc'],
    studyCodes: [
      'GLUCOSA_BASAL',
      'HBA1C',
      'CREATININA',
      'MICROALBUMINURIA',
      'COLESTEROL_TOTAL',
      'COLESTEROL_HDL',
      'COLESTEROL_LDL',
      'TRIGLICERIDOS',
      'EXAMEN_COMPLETO_ORINA',
    ],
    panelCodes: ['CONTROL_DIABETES', 'PERFIL_LIPIDICO'],
  },
  {
    label: 'Dislipidemia / Colesterol / Triglicéridos',
    prefixes: ['E78', 'E66'],
    keywords: ['colesterol', 'triglicer', 'dislipid', 'obesidad'],
    studyCodes: [
      'COLESTEROL_TOTAL',
      'COLESTEROL_HDL',
      'COLESTEROL_LDL',
      'COLESTEROL_VLDL',
      'TRIGLICERIDOS',
      'GLUCOSA_BASAL',
      'TGO_AST',
      'TGP_ALT',
      'INSULINA_BASAL',
      'ECO_HIGADO_VIAS_BILIARES',
    ],
    panelCodes: ['PERFIL_LIPIDICO', 'CHEQUEO_BASICO'],
  },
  {
    label: 'Tiroides / Endocrinología',
    prefixes: ['E00', 'E01', 'E02', 'E03', 'E04', 'E05', 'E06', 'E07'],
    keywords: ['tiroid', 'hipotiroid', 'hipertiroid', 'bocio'],
    studyCodes: ['TSH', 'T4_LIBRE', 'T3_TOTAL', 'ANTI_TPO', 'ECO_TIROIDEA'],
    panelCodes: ['PERFIL_TIROIDEO'],
  },
  {
    label: 'Anemia',
    prefixes: ['D50', 'D51', 'D52', 'D53', 'D59', 'D64'],
    keywords: ['anemia', 'ferropen'],
    studyCodes: [
      'HEMOGRAMA_COMPLETO',
      'HEMOGLOBINA_HEMATOCRITO',
      'FERRITINA',
      'HIERRO_SERICO',
      'TIBC_TRANSFERRINA',
      'RETICULOCITOS',
      'VITAMINA_B12',
      'ACIDO_FOLICO',
      'FROTIS_SANGRE_PERIFERICA',
    ],
    panelCodes: ['PERFIL_ANEMIA'],
  },
  {
    label: 'Hipertensión arterial / Cardiología',
    prefixes: ['I10', 'I11', 'I12', 'I13', 'I15', 'I20', 'I25', 'I48', 'I49', 'I50', 'R00', 'R07'],
    keywords: ['hipertension', 'presion', 'arritm', 'palpitac', 'dolor torac', 'cardiac'],
    studyCodes: [
      'GLUCOSA_BASAL',
      'CREATININA',
      'POTASIO_SERICO',
      'SODIO_SERICO',
      'COLESTEROL_TOTAL',
      'TRIGLICERIDOS',
      'EXAMEN_COMPLETO_ORINA',
      'TROPONINA_I',
      'CARD_EKG_12',
      'CARD_ECOCARDIOGRAMA',
      'CARD_MAPA_24H',
      'CARD_HOLTER_24H',
    ],
    panelCodes: ['HIPERTENSION_BASICO', 'CARDIO_EVAL_COMPLETA'],
  },
  {
    label: 'Síndrome febril / Dengue / Infección sistémica',
    prefixes: ['A90', 'A91', 'A92', 'A97', 'R50'],
    keywords: ['dengue', 'febril', 'fiebre'],
    studyCodes: [
      'HEMOGRAMA_COMPLETO',
      'RECUENTO_PLAQUETAS',
      'DENGUE_NS1_IGM_IGG',
      'PCR_CUANTITATIVA',
      'TGO_AST',
      'TGP_ALT',
      'AGLUTINACIONES_WIDAL',
      'EXAMEN_COMPLETO_ORINA',
    ],
    panelCodes: ['DENGUE_FEBRIL'],
  },
  {
    label: 'Artritis / Gota / Lumbalgia / Dolor articular',
    prefixes: ['M05', 'M06', 'M10', 'M15', 'M16', 'M17', 'M19', 'M25', 'M54', 'M79'],
    keywords: ['artrit', 'gota', 'lumbalg', 'artrosis', 'dolor articular', 'rodilla', 'columna'],
    studyCodes: [
      'HEMOGRAMA_COMPLETO',
      'VSG',
      'PCR_CUANTITATIVA',
      'FACTOR_REUMATOIDEO',
      'ACIDO_URICO',
      'ANTI_CCP',
      'RX_COLUMNA_LUMBAR',
      'RX_RODILLA',
      'RMN_COLUMNA_LUMBAR',
    ],
    panelCodes: ['ARTRITIS_REUMATO'],
  },
  {
    label: 'Embarazo / Control prenatal',
    prefixes: ['O00', 'O10', 'O20', 'O21', 'O23', 'O24', 'O26', 'O99', 'Z32', 'Z33', 'Z34', 'Z35', 'Z36'],
    keywords: ['embaraz', 'gestac', 'prenatal'],
    studyCodes: [
      'BETA_HCG_CUANTITATIVA',
      'TEST_EMBARAZO_ORINA',
      'HEMOGRAMA_COMPLETO',
      'GRUPO_FACTOR_RH',
      'GLUCOSA_BASAL',
      'EXAMEN_COMPLETO_ORINA',
      'UROCULTIVO_ANTIBIOGRAMA',
      'RPR_VDRL',
      'VIH_PRUEBA_RAPIDA',
      'HBSAG',
      'ECO_OBSTETRICA',
    ],
    panelCodes: ['PRENATAL_BASICO'],
  },
  {
    label: 'Ginecología / Flujo vaginal / Tamizaje',
    prefixes: ['N76', 'N77', 'N80', 'N83', 'N91', 'N92', 'N94', 'N95', 'Z01'],
    keywords: ['vaginit', 'flujo vaginal', 'candid', 'ovario', 'menstrua', 'papanicolaou'],
    studyCodes: [
      'SECRECION_VAGINAL_DIRECTO',
      'PAT_PAP',
      'TEST_EMBARAZO_ORINA',
      'ECO_PELVICA',
      'ECO_TRANSVAGINAL',
      'ECO_MAMARIA',
    ],
    panelCodes: ['PAT_TAMIZAJE_CERVICAL', 'ETS_TAMIZAJE'],
  },
  {
    label: 'Próstata / Urología masculina',
    prefixes: ['N40', 'N41', 'N45'],
    keywords: ['prostat', 'orquitis', 'epididim'],
    studyCodes: ['PSA_TOTAL', 'PSA_LIBRE', 'EXAMEN_COMPLETO_ORINA', 'UROCULTIVO_ANTIBIOGRAMA', 'ECO_PROSTATICA'],
    panelCodes: ['ITU_ORINA'],
  },
  {
    label: 'Dermatología / Micosis / Alergia cutánea',
    prefixes: ['B35', 'B36', 'L20', 'L23', 'L30', 'L50'],
    keywords: ['micosis', 'hongo', 'tina', 'dermatit', 'urticaria'],
    studyCodes: ['KOH_MICOLOGICO', 'INMUNOGLOBULINA_E', 'HEMOGRAMA_COMPLETO'],
    panelCodes: [],
  },
  {
    label: 'Control general / Chequeo preventivo',
    prefixes: ['Z00', 'Z10', 'Z13'],
    keywords: ['chequeo', 'control general', 'examen medico', 'preventivo'],
    studyCodes: [
      'HEMOGRAMA_COMPLETO',
      'GLUCOSA_BASAL',
      'COLESTEROL_TOTAL',
      'COLESTEROL_HDL',
      'COLESTEROL_LDL',
      'TRIGLICERIDOS',
      'CREATININA',
      'TGO_AST',
      'TGP_ALT',
      'EXAMEN_COMPLETO_ORINA',
    ],
    panelCodes: ['CHEQUEO_BASICO'],
  },
];

function normalize(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function getLabRecommendationsForDiagnoses(
  diagnoses: DiagnosisHint[],
  extraPanelCodes: string[] = [],
): Cie10LabMatch {
  const studyCodes = new Set<string>();
  const panelCodes = new Set<string>(extraPanelCodes);
  const matchedLabels = new Set<string>();

  for (const dx of diagnoses) {
    const codeUpper = dx.code.trim().toUpperCase();
    const prefix3 = codeUpper.slice(0, 3);
    const descNorm = normalize(dx.description);

    for (const rule of RULES) {
      const codeMatch = rule.prefixes.some((p) => codeUpper.startsWith(p) || prefix3 === p);
      const kwMatch =
        !codeMatch &&
        Boolean(rule.keywords?.some((kw) => descNorm.includes(normalize(kw))));
      if (codeMatch || kwMatch) {
        matchedLabels.add(rule.label);
        rule.studyCodes.forEach((c) => studyCodes.add(c));
        rule.panelCodes.forEach((p) => panelCodes.add(p));
      }
    }
  }

  return {
    studyCodes: Array.from(studyCodes),
    panelCodes: Array.from(panelCodes),
    matchedLabels: Array.from(matchedLabels),
  };
}
