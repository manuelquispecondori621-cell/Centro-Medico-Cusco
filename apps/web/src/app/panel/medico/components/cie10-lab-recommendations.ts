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

export interface Cie10RxMatch {
  medicationGroupCodes: string[];
  defaultIndications: string;
}

interface RxRule {
  prefixes: string[];
  keywords?: string[];
  groupCodes: string[];
  indications: string;
}

const RX_RULES: RxRule[] = [
  {
    prefixes: ['J02', 'J03'],
    keywords: ['faring', 'amigdal'],
    groupCodes: ['FARINGOAMIGDALITIS_BACTERIANA_ADULTO', 'IRA_VIRAL_ADULTO'],
    indications:
      'Completar el tratamiento indicado. Hidratación abundante con líquidos tibios, reposo relativo y evitar bebidas heladas. Acudir a emergencia si presenta fiebre persistente > 38.5 °C, dificultad para respirar o tragar.',
  },
  {
    prefixes: ['J00', 'J04', 'J06'],
    keywords: ['resfrio', 'rinofaring', 'laring'],
    groupCodes: ['IRA_VIRAL_ADULTO', 'IRA_VIRAL_PEDIATRICO'],
    indications:
      'Hidratación abundante, reposo y lavado nasal si hay congestión. Acudir a control si persiste fiebre > 48 h o dificultad respiratoria.',
  },
  {
    prefixes: ['J01'],
    keywords: ['sinusitis'],
    groupCodes: ['RINOSINUSITIS_BACTERIANA_ADULTO'],
    indications:
      'Completar los días de tratamiento y realizar lavados nasales con suero fisiológico. Control si persiste dolor facial intenso o fiebre.',
  },
  {
    prefixes: ['J20', 'J21', 'J22'],
    keywords: ['bronquit'],
    groupCodes: ['BRONQUITIS_AGUDA_ADULTO'],
    indications:
      'Abundantes líquidos, evitar humo y cambios bruscos de temperatura. Acudir a emergencia ante falta de aire o fiebre persistente.',
  },
  {
    prefixes: ['J12', 'J13', 'J14', 'J15', 'J16', 'J18'],
    keywords: ['neumon'],
    groupCodes: ['NEUMONIA_LEVE_AMBULATORIA_ADULTO'],
    indications:
      'Cumplir el horario exacto del antibiótico, reposo e hidratación. Acudir de inmediato a emergencia si hay dificultad para respirar, saturación baja o empeoramiento.',
  },
  {
    prefixes: ['J45'],
    keywords: ['asma'],
    groupCodes: ['ASMA_CRISIS_LEVE_ADULTO'],
    indications:
      'Usar inhalador con aerocámara según técnica indicada. Evitar polvo, humo y alérgenos. Acudir a emergencia si no mejora tras rescate.',
  },
  {
    prefixes: ['J30'],
    keywords: ['rinitis'],
    groupCodes: ['RINITIS_ALERGICA_ADULTO'],
    indications:
      'Evitar polvo, peluches y cambios bruscos de temperatura. Realizar lavado nasal diario.',
  },
  {
    prefixes: ['H65', 'H66'],
    keywords: ['otitis'],
    groupCodes: ['OTITIS_MEDIA_AGUDA_ADULTO'],
    indications:
      'Evitar entrada de agua al oído y no introducir hisopos. Completar el tratamiento indicado.',
  },
  {
    prefixes: ['N30', 'N39'],
    keywords: ['urinari', 'cistitis', 'itu'],
    groupCodes: ['ITU_NO_COMPLICADA_ADULTO'],
    indications:
      'Beber al menos 2 litros de agua al día, no retener la orina y completar los días de tratamiento. Acudir a control si aparece fiebre o dolor lumbar.',
  },
  {
    prefixes: ['A00', 'A04', 'A08', 'A09', 'K52'],
    keywords: ['diarrea', 'gastroenterit'],
    groupCodes: ['EDA_SIN_DESHIDRATACION_ADULTO', 'NAUSEAS_VOMITOS_ADULTO'],
    indications:
      'Sales de rehidratación oral después de cada deposición líquida, dieta blanda sin grasas ni lácteos. Acudir a emergencia si hay vómitos persistentes, sangre en heces o signos de deshidratación.',
  },
  {
    prefixes: ['B77', 'B80', 'B82'],
    keywords: ['parasit', 'oxiuro'],
    groupCodes: ['PARASITOSIS_INTESTINAL_ADULTO'],
    indications:
      'Lavado estricto de manos antes de comer y después de ir al baño, lavar bien frutas y verduras.',
  },
  {
    prefixes: ['K21', 'K25', 'K29', 'K30'],
    keywords: ['gastrit', 'reflujo', 'dispepsia', 'ulcera'],
    groupCodes: ['GASTRITIS_DISPEPSIA_ADULTO', 'ERGE_ADULTO', 'HELICOBACTER_PYLORI_ERRADICACION'],
    indications:
      'Dieta blanda fraccionada, evitar ají, café, gaseosas, alcohol, frituras y ayunos prolongados. No acostarse inmediatamente después de cenar.',
  },
  {
    prefixes: ['M54', 'M79', 'S93'],
    keywords: ['lumbalg', 'dolor muscular', 'esguince', 'contractura'],
    groupCodes: ['DOLOR_MUSCULOESQUELETICO_ADULTO', 'ESGUINCE_TRAUMA_LEVE_ADULTO'],
    indications:
      'Reposo relativo, evitar cargar peso y aplicar compresas según indicación. Tomar analgésicos después de los alimentos.',
  },
  {
    prefixes: ['G43', 'G44', 'R51'],
    keywords: ['cefalea', 'migra'],
    groupCodes: ['CEFALEA_TENSIONAL_ADULTO'],
    indications:
      'Descanso en ambiente tranquilo, buena hidratación y evitar pantallas prolongadas. Acudir a emergencia si presenta dolor súbito muy intenso o alteraciones visuales/neurológicas.',
  },
  {
    prefixes: ['I10', 'I11', 'I15'],
    keywords: ['hipertension', 'presion'],
    groupCodes: ['HTA_INICIO_CONTROL'],
    indications:
      'Dieta baja en sal, caminata diaria de 30 minutos y control periódico de presión arterial. No suspender la medicación sin indicación médica.',
  },
  {
    prefixes: ['E10', 'E11', 'E14'],
    keywords: ['diabet'],
    groupCodes: ['DIABETES_TIPO2_BASE'],
    indications:
      'Plan de alimentación bajo en azúcares y harinas refinadas, actividad física regular y control periódico de glucosa y HbA1c.',
  },
  {
    prefixes: ['D50', 'D64'],
    keywords: ['anemia'],
    groupCodes: ['ANEMIA_FERROPENICA_ADULTO'],
    indications:
      'Tomar el suplemento de hierro con jugo cítrico (evitar té, café o leche 1 h antes/después) e incrementar alimentos ricos en hierro.',
  },
  {
    prefixes: ['L20', 'L23', 'L30', 'L50'],
    keywords: ['dermatit', 'urticaria', 'alergia'],
    groupCodes: ['DERMATITIS_URTICARIA_ADULTO'],
    indications:
      'Evitar rascado, jabones perfumados y posibles desencadenantes. Acudir a emergencia si presenta hinchazón de labios/párpados o dificultad para respirar.',
  },
  {
    prefixes: ['B35', 'B36'],
    keywords: ['micosis', 'hongo', 'tina'],
    groupCodes: ['MICOSIS_CUTANEA_ADULTO'],
    indications:
      'Mantener la zona limpia y seca, no compartir toallas y completar el tiempo de aplicación del antimicótico.',
  },
  {
    prefixes: ['N76', 'B37'],
    keywords: ['vaginit', 'candid', 'flujo vaginal'],
    groupCodes: ['VAGINITIS_VAGINOSIS_CANDIDIASIS'],
    indications:
      'Completar el esquema indicado, usar ropa interior de algodón y evitar duchas vaginales.',
  },
  {
    prefixes: ['N94'],
    keywords: ['dismenorrea', 'colico menstrual'],
    groupCodes: ['DISMENORREA'],
    indications: 'Tomar analgésicos después de los alimentos y aplicar calor local si ayuda.',
  },
];

export function getRxRecommendationsForDiagnoses(
  diagnoses: DiagnosisHint[],
  extraGroupCodes: string[] = [],
): Cie10RxMatch {
  const groupCodes = new Set<string>(extraGroupCodes);
  const indicationsList: string[] = [];

  for (const dx of diagnoses) {
    const codeUpper = dx.code.trim().toUpperCase();
    const prefix3 = codeUpper.slice(0, 3);
    const descNorm = normalize(dx.description);

    for (const rule of RX_RULES) {
      const codeMatch = rule.prefixes.some((p) => codeUpper.startsWith(p) || prefix3 === p);
      const kwMatch =
        !codeMatch && Boolean(rule.keywords?.some((kw) => descNorm.includes(normalize(kw))));
      if (codeMatch || kwMatch) {
        rule.groupCodes.forEach((c) => groupCodes.add(c));
        if (!indicationsList.includes(rule.indications)) {
          indicationsList.push(rule.indications);
        }
      }
    }
  }

  return {
    medicationGroupCodes: Array.from(groupCodes),
    defaultIndications: indicationsList.slice(0, 2).join(' '),
  };
}
