/**
 * Grupos / esquemas terapéuticos base (plantillas editables).
 *
 * IMPORTANTE: son esquemas de referencia de uso común en consulta ambulatoria.
 * NO sustituyen el criterio médico: cada grupo queda con `isClinicallyReviewed = false`
 * hasta que un médico de la clínica lo valide. En pediatría la dosis se calcula por peso;
 * por eso las dosis pediátricas se muestran como "mg/kg" para que el médico las complete.
 *
 * Cada ítem se resuelve contra el catálogo de la farmacia por nombre genérico (DCI)
 * y concentración; si el producto no existe se receta igualmente como DCI.
 */

export interface MedGroupItemSeed {
  genericName: string;
  concentration?: string;
  pharmaceuticalForm?: string;
  dose: string;
  frequency: string;
  duration: string;
  administrationRoute?: string;
  totalQuantity: number;
  quantityUnit: string;
  instructions?: string;
  isOptional?: boolean;
}

export interface MedGroupSeed {
  code: string;
  name: string;
  description: string;
  indication: string;
  population: 'ADULT' | 'PEDIATRIC' | 'ALL';
  keywords: string[];
  items: MedGroupItemSeed[];
}

const ORAL = 'Oral';

export const MEDICATION_GROUP_SEEDS: MedGroupSeed[] = [
  {
    code: 'IRA_VIRAL_ADULTO',
    name: 'IRA viral / resfriado común (adulto)',
    description: 'Manejo sintomático de infección respiratoria aguda de probable origen viral.',
    indication: 'Resfriado común, gripe, rinofaringitis aguda',
    population: 'ADULT',
    keywords: ['ira', 'resfriado', 'gripe', 'rinofaringitis', 'catarro', 'tos', 'congestion'],
    items: [
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay fiebre o dolor', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', instructions: 'No exceder 4 g de paracetamol al día.' },
      { genericName: 'Loratadina', concentration: '10 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (10 mg)', frequency: 'Cada 24 horas', duration: '5 días', totalQuantity: 5, quantityUnit: 'Tabletas', instructions: 'Puede producir leve somnolencia.', isOptional: true },
      { genericName: 'Cloruro de sodio', concentration: '0.9 %', pharmaceuticalForm: 'Solución nasal', dose: '2 gotas/pulverizaciones por fosa nasal', frequency: 'Cada 6 a 8 horas', duration: '5 días', administrationRoute: 'Nasal', totalQuantity: 1, quantityUnit: 'Frasco', instructions: 'Lavado nasal para fluidificar secreciones.', isOptional: true },
    ],
  },
  {
    code: 'FARINGOAMIGDALITIS_BACTERIANA_ADULTO',
    name: 'Faringoamigdalitis bacteriana (adulto)',
    description: 'Faringoamigdalitis con sospecha bacteriana (criterios clínicos).',
    indication: 'Amigdalitis / faringitis aguda con placas o exudado',
    population: 'ADULT',
    keywords: ['faringitis', 'amigdalitis', 'garganta', 'anginas', 'faringoamigdalitis', 'ira'],
    items: [
      { genericName: 'Amoxicilina', concentration: '500 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (500 mg)', frequency: 'Cada 8 horas', duration: '10 días', totalQuantity: 30, quantityUnit: 'Cápsulas', instructions: 'Completar el tratamiento aunque mejoren los síntomas. Verificar alergia a penicilinas.' },
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', instructions: 'Tomar con alimentos. Evitar si hay gastritis o úlcera.' },
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay fiebre', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', isOptional: true },
    ],
  },
  {
    code: 'RINOSINUSITIS_BACTERIANA_ADULTO',
    name: 'Rinosinusitis bacteriana (adulto)',
    description: 'Sinusitis aguda con más de 7-10 días de evolución o empeoramiento.',
    indication: 'Rinosinusitis aguda bacteriana',
    population: 'ADULT',
    keywords: ['sinusitis', 'rinosinusitis', 'senos paranasales', 'ira', 'secrecion purulenta'],
    items: [
      { genericName: 'Amoxicilina + Ácido clavulánico', concentration: '875 mg/125 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta', frequency: 'Cada 12 horas', duration: '7 días', totalQuantity: 14, quantityUnit: 'Tabletas', instructions: 'Tomar al inicio de las comidas. Verificar alergia a penicilinas.' },
      { genericName: 'Cloruro de sodio', concentration: '0.9 %', pharmaceuticalForm: 'Solución nasal', dose: '2 pulverizaciones por fosa nasal', frequency: 'Cada 8 horas', duration: '7 días', administrationRoute: 'Nasal', totalQuantity: 1, quantityUnit: 'Frasco' },
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay dolor o fiebre', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', isOptional: true },
    ],
  },
  {
    code: 'BRONQUITIS_AGUDA_ADULTO',
    name: 'Bronquitis aguda (adulto)',
    description: 'Tos productiva con probable origen viral; antibiótico solo si hay sospecha bacteriana.',
    indication: 'Bronquitis aguda, tos con expectoración',
    population: 'ADULT',
    keywords: ['bronquitis', 'tos', 'expectoracion', 'flema', 'ira', 'pecho'],
    items: [
      { genericName: 'Ambroxol', concentration: '30 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (30 mg)', frequency: 'Cada 8 horas', duration: '5 días', totalQuantity: 15, quantityUnit: 'Tabletas' },
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay fiebre', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', isOptional: true },
      { genericName: 'Azitromicina', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 24 horas', duration: '3 días', totalQuantity: 3, quantityUnit: 'Tabletas', instructions: 'Solo si hay sospecha de infección bacteriana.', isOptional: true },
    ],
  },
  {
    code: 'NEUMONIA_LEVE_AMBULATORIA_ADULTO',
    name: 'Neumonía adquirida en la comunidad leve (adulto)',
    description: 'Neumonía leve de manejo ambulatorio sin factores de riesgo mayores.',
    indication: 'Neumonía comunitaria ambulatoria',
    population: 'ADULT',
    keywords: ['neumonia', 'pulmonia', 'ira', 'infiltrado'],
    items: [
      { genericName: 'Amoxicilina + Ácido clavulánico', concentration: '875 mg/125 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta', frequency: 'Cada 12 horas', duration: '7 días', totalQuantity: 14, quantityUnit: 'Tabletas', instructions: 'Tomar con alimentos.' },
      { genericName: 'Azitromicina', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 24 horas', duration: '3 días', totalQuantity: 3, quantityUnit: 'Tabletas', isOptional: true },
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay fiebre', duration: '5 días', totalQuantity: 15, quantityUnit: 'Tabletas' },
    ],
  },
  {
    code: 'ASMA_CRISIS_LEVE_ADULTO',
    name: 'Asma - crisis leve / rescate (adulto)',
    description: 'Broncodilatador de rescate para crisis leve.',
    indication: 'Asma bronquial, sibilancias',
    population: 'ADULT',
    keywords: ['asma', 'sibilancias', 'broncoespasmo', 'falta de aire'],
    items: [
      { genericName: 'Salbutamol', concentration: '100 mcg/dosis', pharmaceuticalForm: 'Inhalador', dose: '2 inhalaciones', frequency: 'Cada 6 horas si hay síntomas', duration: '5 días', administrationRoute: 'Inhalatoria', totalQuantity: 1, quantityUnit: 'Inhalador', instructions: 'Usar con cámara espaciadora si es posible. Acudir a emergencia si no mejora.' },
    ],
  },
  {
    code: 'RINITIS_ALERGICA_ADULTO',
    name: 'Rinitis alérgica (adulto)',
    description: 'Control de síntomas de rinitis alérgica.',
    indication: 'Rinitis alérgica, estornudos, prurito nasal',
    population: 'ADULT',
    keywords: ['rinitis', 'alergia', 'alergica', 'estornudos', 'picazon nariz'],
    items: [
      { genericName: 'Loratadina', concentration: '10 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (10 mg)', frequency: 'Cada 24 horas', duration: '10 días', totalQuantity: 10, quantityUnit: 'Tabletas' },
      { genericName: 'Cloruro de sodio', concentration: '0.9 %', pharmaceuticalForm: 'Solución nasal', dose: '2 pulverizaciones por fosa nasal', frequency: 'Cada 8 horas', duration: '10 días', administrationRoute: 'Nasal', totalQuantity: 1, quantityUnit: 'Frasco', isOptional: true },
    ],
  },
  {
    code: 'OTITIS_MEDIA_AGUDA_ADULTO',
    name: 'Otitis media aguda (adulto)',
    description: 'Otitis media aguda bacteriana.',
    indication: 'Otitis media aguda',
    population: 'ADULT',
    keywords: ['otitis', 'oido', 'otalgia', 'dolor de oido'],
    items: [
      { genericName: 'Amoxicilina', concentration: '500 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (500 mg)', frequency: 'Cada 8 horas', duration: '7 días', totalQuantity: 21, quantityUnit: 'Cápsulas', instructions: 'Verificar alergia a penicilinas.' },
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', instructions: 'Tomar con alimentos.' },
    ],
  },
  {
    code: 'EDA_SIN_DESHIDRATACION_ADULTO',
    name: 'EDA sin deshidratación (adulto)',
    description: 'Enfermedad diarreica aguda: hidratación y control de síntomas.',
    indication: 'Gastroenteritis / diarrea aguda',
    population: 'ADULT',
    keywords: ['eda', 'diarrea', 'gastroenteritis', 'vomitos', 'deposiciones liquidas', 'estomago'],
    items: [
      { genericName: 'Sales de rehidratación oral', concentration: 'Sobre', pharmaceuticalForm: 'Polvo', dose: '1 sobre disuelto en 1 litro de agua hervida', frequency: 'Tomar a sorbos después de cada deposición líquida', duration: '3 días', totalQuantity: 6, quantityUnit: 'Sobres', instructions: 'Preparar con agua hervida. Desechar la mezcla a las 24 horas.' },
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay fiebre o dolor', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', isOptional: true },
      { genericName: 'Metoclopramida', concentration: '10 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (10 mg)', frequency: 'Cada 8 horas si hay náuseas o vómitos', duration: '2 días', totalQuantity: 6, quantityUnit: 'Tabletas', instructions: '30 minutos antes de las comidas.', isOptional: true },
      { genericName: 'Ciprofloxacino', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 12 horas', duration: '3 días', totalQuantity: 6, quantityUnit: 'Tabletas', instructions: 'Solo si hay fiebre alta, sangre o moco en las heces (sospecha bacteriana).', isOptional: true },
    ],
  },
  {
    code: 'ITU_NO_COMPLICADA_ADULTO',
    name: 'ITU no complicada / cistitis (mujer adulta)',
    description: 'Cistitis aguda no complicada.',
    indication: 'Infección urinaria baja, disuria, polaquiuria',
    population: 'ADULT',
    keywords: ['itu', 'infeccion urinaria', 'cistitis', 'orina', 'ardor al orinar', 'disuria'],
    items: [
      { genericName: 'Nitrofurantoína', concentration: '100 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (100 mg)', frequency: 'Cada 12 horas', duration: '5 días', totalQuantity: 10, quantityUnit: 'Cápsulas', instructions: 'Tomar con alimentos. Tomar abundante agua.' },
      { genericName: 'Fenazopiridina', concentration: '200 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (200 mg)', frequency: 'Cada 8 horas', duration: '2 días', totalQuantity: 6, quantityUnit: 'Tabletas', instructions: 'Puede teñir la orina de color naranja. Máximo 2 días.', isOptional: true },
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas si hay dolor', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', isOptional: true },
    ],
  },
  {
    code: 'GASTRITIS_DISPEPSIA_ADULTO',
    name: 'Gastritis / dispepsia (adulto)',
    description: 'Control de acidez y síntomas de gastritis.',
    indication: 'Gastritis, dispepsia, acidez, epigastralgia',
    population: 'ADULT',
    keywords: ['gastritis', 'dispepsia', 'acidez', 'estomago', 'epigastralgia', 'ardor'],
    items: [
      { genericName: 'Omeprazol', concentration: '20 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (20 mg)', frequency: 'Cada 24 horas, 30 minutos antes del desayuno', duration: '14 días', totalQuantity: 14, quantityUnit: 'Cápsulas', instructions: 'Tomar en ayunas.' },
      { genericName: 'Hidróxido de aluminio + Hidróxido de magnesio', concentration: '—', pharmaceuticalForm: 'Suspensión', dose: '10 mL', frequency: 'Cada 8 horas, 1 hora después de las comidas, y si hay acidez', duration: '7 días', totalQuantity: 1, quantityUnit: 'Frasco', isOptional: true },
    ],
  },
  {
    code: 'ERGE_ADULTO',
    name: 'Reflujo gastroesofágico (adulto)',
    description: 'Tratamiento inicial de ERGE.',
    indication: 'Pirosis, regurgitación ácida',
    population: 'ADULT',
    keywords: ['reflujo', 'erge', 'pirosis', 'acidez', 'agruras'],
    items: [
      { genericName: 'Omeprazol', concentration: '20 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (20 mg)', frequency: 'Cada 24 horas, en ayunas', duration: '30 días', totalQuantity: 30, quantityUnit: 'Cápsulas', instructions: 'Evitar comidas copiosas y acostarse 2 horas después de comer.' },
    ],
  },
  {
    code: 'HELICOBACTER_PYLORI_ERRADICACION',
    name: 'Erradicación de Helicobacter pylori (triple terapia)',
    description: 'Esquema triple de 14 días para H. pylori confirmado.',
    indication: 'Infección por Helicobacter pylori',
    population: 'ADULT',
    keywords: ['helicobacter', 'pylori', 'h pylori', 'erradicacion', 'ulcera'],
    items: [
      { genericName: 'Omeprazol', concentration: '20 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (20 mg)', frequency: 'Cada 12 horas', duration: '14 días', totalQuantity: 28, quantityUnit: 'Cápsulas' },
      { genericName: 'Amoxicilina', concentration: '500 mg', pharmaceuticalForm: 'Cápsula', dose: '2 cápsulas (1 g)', frequency: 'Cada 12 horas', duration: '14 días', totalQuantity: 56, quantityUnit: 'Cápsulas', instructions: 'Verificar alergia a penicilinas.' },
      { genericName: 'Claritromicina', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 12 horas', duration: '14 días', totalQuantity: 28, quantityUnit: 'Tabletas' },
    ],
  },
  {
    code: 'ESTRENIMIENTO_ADULTO',
    name: 'Estreñimiento (adulto)',
    description: 'Manejo del estreñimiento funcional.',
    indication: 'Estreñimiento',
    population: 'ADULT',
    keywords: ['estrenimiento', 'constipacion', 'no defeca'],
    items: [
      { genericName: 'Lactulosa', concentration: '3.35 g/5 mL', pharmaceuticalForm: 'Jarabe', dose: '15 mL', frequency: 'Cada 12 horas', duration: '7 días', totalQuantity: 1, quantityUnit: 'Frasco', instructions: 'Aumentar fibra y agua.' },
    ],
  },
  {
    code: 'DOLOR_MUSCULOESQUELETICO_ADULTO',
    name: 'Lumbalgia / dolor musculoesquelético agudo (adulto)',
    description: 'Analgesia y relajación muscular de corta duración.',
    indication: 'Lumbalgia, cervicalgia, mialgia, contractura muscular',
    population: 'ADULT',
    keywords: ['lumbalgia', 'cervicalgia', 'dolor de espalda', 'mialgia', 'contractura', 'dolor muscular', 'cintura'],
    items: [
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas', duration: '5 días', totalQuantity: 15, quantityUnit: 'Tabletas', instructions: 'Tomar con alimentos. Evitar si hay gastritis, úlcera o enfermedad renal.' },
      { genericName: 'Ciclobenzaprina', concentration: '10 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (10 mg)', frequency: 'Cada 24 horas, en la noche', duration: '5 días', totalQuantity: 5, quantityUnit: 'Tabletas', instructions: 'Produce somnolencia; no conducir.', isOptional: true },
      { genericName: 'Omeprazol', concentration: '20 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (20 mg)', frequency: 'Cada 24 horas en ayunas', duration: '5 días', totalQuantity: 5, quantityUnit: 'Cápsulas', instructions: 'Protección gástrica mientras use el antiinflamatorio.', isOptional: true },
    ],
  },
  {
    code: 'ESGUINCE_TRAUMA_LEVE_ADULTO',
    name: 'Esguince / trauma leve (adulto)',
    description: 'Manejo analgésico y antiinflamatorio de lesiones leves de tejidos blandos.',
    indication: 'Esguince, contusión',
    population: 'ADULT',
    keywords: ['esguince', 'torcedura', 'contusion', 'golpe', 'trauma', 'tobillo'],
    items: [
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas', duration: '5 días', totalQuantity: 15, quantityUnit: 'Tabletas', instructions: 'Tomar con alimentos.' },
      { genericName: 'Diclofenaco', concentration: '1 %', pharmaceuticalForm: 'Gel', dose: 'Aplicar una capa fina', frequency: 'Cada 8 horas', duration: '7 días', administrationRoute: 'Tópica', totalQuantity: 1, quantityUnit: 'Tubo', isOptional: true },
    ],
  },
  {
    code: 'CEFALEA_TENSIONAL_ADULTO',
    name: 'Cefalea tensional (adulto)',
    description: 'Analgesia para cefalea tensional episódica.',
    indication: 'Cefalea tensional, dolor de cabeza',
    population: 'ADULT',
    keywords: ['cefalea', 'dolor de cabeza', 'jaqueca', 'cabeza'],
    items: [
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 a 2 tabletas (500 a 1000 mg)', frequency: 'Cada 8 horas si hay dolor', duration: '3 días', totalQuantity: 12, quantityUnit: 'Tabletas', instructions: 'No exceder 4 g de paracetamol al día.' },
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas si hay dolor', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas', instructions: 'Alternativa al paracetamol; con alimentos.', isOptional: true },
    ],
  },
  {
    code: 'MAL_AGUDO_MONTANA_ADULTO',
    name: 'Mal agudo de montaña / soroche (adulto)',
    description: 'Esquema para el mal de altura leve a moderado (frecuente en turistas en Cusco).',
    indication: 'Soroche, cefalea y malestar por altura',
    population: 'ADULT',
    keywords: ['soroche', 'mal de altura', 'mal de montana', 'altura', 'turista', 'mareo altura'],
    items: [
      { genericName: 'Acetazolamida', concentration: '250 mg', pharmaceuticalForm: 'Tableta', dose: '½ a 1 tableta (125 a 250 mg)', frequency: 'Cada 12 horas', duration: '3 días', totalQuantity: 6, quantityUnit: 'Tabletas', instructions: 'Contraindicada en alergia a sulfas. Aumenta la diuresis: beber abundante líquido. Puede producir hormigueo en manos.' },
      { genericName: 'Paracetamol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas si hay cefalea', duration: '3 días', totalQuantity: 9, quantityUnit: 'Tabletas' },
    ],
  },
  {
    code: 'HTA_INICIO_CONTROL',
    name: 'Hipertensión arterial - esquema base (adulto)',
    description: 'Esquema de referencia para HTA; el médico define la elección según comorbilidades.',
    indication: 'Hipertensión arterial esencial',
    population: 'ADULT',
    keywords: ['hta', 'hipertension', 'presion alta', 'presion arterial'],
    items: [
      { genericName: 'Losartán', concentration: '50 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (50 mg)', frequency: 'Cada 24 horas', duration: '30 días', totalQuantity: 30, quantityUnit: 'Tabletas', instructions: 'Contraindicado en embarazo. Control de presión arterial y función renal.' },
      { genericName: 'Amlodipino', concentration: '5 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (5 mg)', frequency: 'Cada 24 horas', duration: '30 días', totalQuantity: 30, quantityUnit: 'Tabletas', instructions: 'Alternativa/complemento al losartán.', isOptional: true },
    ],
  },
  {
    code: 'DIABETES_TIPO2_BASE',
    name: 'Diabetes mellitus tipo 2 - esquema base (adulto)',
    description: 'Esquema de referencia inicial; ajustar según HbA1c y función renal.',
    indication: 'Diabetes mellitus tipo 2',
    population: 'ADULT',
    keywords: ['diabetes', 'dm2', 'azucar alta', 'glucosa alta', 'metformina'],
    items: [
      { genericName: 'Metformina', concentration: '850 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (850 mg)', frequency: 'Cada 12 horas con las comidas', duration: '30 días', totalQuantity: 60, quantityUnit: 'Tabletas', instructions: 'Tomar con los alimentos. Verificar función renal antes de iniciar.' },
    ],
  },
  {
    code: 'ANEMIA_FERROPENICA_ADULTO',
    name: 'Anemia ferropénica (adulto)',
    description: 'Suplementación con hierro.',
    indication: 'Anemia por deficiencia de hierro',
    population: 'ADULT',
    keywords: ['anemia', 'hierro', 'hemoglobina baja', 'ferropenica'],
    items: [
      { genericName: 'Sulfato ferroso', concentration: '300 mg (60 mg hierro elemental)', pharmaceuticalForm: 'Tableta', dose: '1 tableta', frequency: 'Cada 24 horas, lejos de las comidas', duration: '90 días', totalQuantity: 90, quantityUnit: 'Tabletas', instructions: 'Tomar con jugo cítrico; evitar té, café y lácteos cerca de la dosis. Puede oscurecer las heces.' },
      { genericName: 'Ácido fólico', concentration: '5 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (5 mg)', frequency: 'Cada 24 horas', duration: '30 días', totalQuantity: 30, quantityUnit: 'Tabletas', isOptional: true },
    ],
  },
  {
    code: 'DERMATITIS_URTICARIA_ADULTO',
    name: 'Dermatitis / urticaria (adulto)',
    description: 'Control del prurito y la inflamación cutánea leve.',
    indication: 'Dermatitis, eccema leve, urticaria, prurito',
    population: 'ADULT',
    keywords: ['dermatitis', 'urticaria', 'ronchas', 'picazon', 'prurito', 'eccema', 'alergia piel', 'sarpullido'],
    items: [
      { genericName: 'Cetirizina', concentration: '10 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (10 mg)', frequency: 'Cada 24 horas, en la noche', duration: '7 días', totalQuantity: 7, quantityUnit: 'Tabletas', instructions: 'Puede producir somnolencia.' },
      { genericName: 'Hidrocortisona', concentration: '1 %', pharmaceuticalForm: 'Crema', dose: 'Aplicar una capa fina en la zona afectada', frequency: 'Cada 12 horas', duration: '7 días', administrationRoute: 'Tópica', totalQuantity: 1, quantityUnit: 'Tubo', instructions: 'No aplicar en la cara por tiempo prolongado.' },
    ],
  },
  {
    code: 'MICOSIS_CUTANEA_ADULTO',
    name: 'Micosis cutánea / tiña (adulto)',
    description: 'Antifúngico tópico para dermatofitosis localizada.',
    indication: 'Tiña corporal, pie de atleta, pitiriasis versicolor',
    population: 'ADULT',
    keywords: ['hongos', 'tina', 'micosis', 'pie de atleta', 'dermatofitosis', 'pitiriasis'],
    items: [
      { genericName: 'Clotrimazol', concentration: '1 %', pharmaceuticalForm: 'Crema', dose: 'Aplicar en la lesión y 2 cm alrededor', frequency: 'Cada 12 horas', duration: '21 días', administrationRoute: 'Tópica', totalQuantity: 1, quantityUnit: 'Tubo', instructions: 'Continuar 1 semana después de que desaparezca la lesión.' },
    ],
  },
  {
    code: 'CONJUNTIVITIS_BACTERIANA',
    name: 'Conjuntivitis bacteriana (adulto)',
    description: 'Antibiótico tópico oftálmico.',
    indication: 'Conjuntivitis aguda con secreción purulenta',
    population: 'ADULT',
    keywords: ['conjuntivitis', 'ojo rojo', 'legana', 'ojo'],
    items: [
      { genericName: 'Tobramicina', concentration: '0.3 %', pharmaceuticalForm: 'Colirio', dose: '1 gota en cada ojo afectado', frequency: 'Cada 6 horas', duration: '7 días', administrationRoute: 'Oftálmica', totalQuantity: 1, quantityUnit: 'Frasco', instructions: 'Lavarse las manos antes y después; no compartir toallas.' },
    ],
  },
  {
    code: 'PARASITOSIS_INTESTINAL_ADULTO',
    name: 'Parasitosis intestinal (adulto)',
    description: 'Antiparasitarios de uso común; elegir según el parásito identificado.',
    indication: 'Parasitosis intestinal (helmintos, Giardia, amebas)',
    population: 'ADULT',
    keywords: ['parasitosis', 'parasitos', 'lombrices', 'giardia', 'ameba', 'antiparasitario'],
    items: [
      { genericName: 'Albendazol', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Dosis única', duration: '1 día (repetir a las 2 semanas)', totalQuantity: 2, quantityUnit: 'Tabletas', instructions: 'Tomar con alimentos. Contraindicado en embarazo.' },
      { genericName: 'Metronidazol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 8 horas', duration: '7 días', totalQuantity: 21, quantityUnit: 'Tabletas', instructions: 'Evitar alcohol durante el tratamiento. Para amebiasis; confirmar con examen.', isOptional: true },
    ],
  },
  {
    code: 'VAGINITIS_VAGINOSIS_CANDIDIASIS',
    name: 'Vaginitis: vaginosis bacteriana / candidiasis',
    description: 'Elegir esquema según diagnóstico (flujo maloliente vs. flujo grumoso con prurito).',
    indication: 'Flujo vaginal anormal',
    population: 'ADULT',
    keywords: ['vaginitis', 'flujo vaginal', 'vaginosis', 'candidiasis', 'hongos vaginales', 'leucorrea'],
    items: [
      { genericName: 'Metronidazol', concentration: '500 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (500 mg)', frequency: 'Cada 12 horas', duration: '7 días', totalQuantity: 14, quantityUnit: 'Tabletas', instructions: 'Para vaginosis bacteriana. Evitar alcohol.', isOptional: true },
      { genericName: 'Fluconazol', concentration: '150 mg', pharmaceuticalForm: 'Cápsula', dose: '1 cápsula (150 mg)', frequency: 'Dosis única', duration: '1 día', totalQuantity: 1, quantityUnit: 'Cápsula', instructions: 'Para candidiasis. Contraindicado en embarazo.', isOptional: true },
    ],
  },
  {
    code: 'DISMENORREA',
    name: 'Dismenorrea primaria',
    description: 'Analgesia para dolor menstrual.',
    indication: 'Dolor menstrual',
    population: 'ADULT',
    keywords: ['dismenorrea', 'colicos menstruales', 'dolor menstrual', 'regla dolorosa'],
    items: [
      { genericName: 'Ibuprofeno', concentration: '400 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (400 mg)', frequency: 'Cada 8 horas con alimentos', duration: '3 días (iniciar al comenzar el dolor)', totalQuantity: 9, quantityUnit: 'Tabletas' },
    ],
  },
  {
    code: 'NAUSEAS_VOMITOS_ADULTO',
    name: 'Náuseas y vómitos (adulto)',
    description: 'Control sintomático.',
    indication: 'Náuseas, vómitos',
    population: 'ADULT',
    keywords: ['nauseas', 'vomitos', 'vomito', 'emesis'],
    items: [
      { genericName: 'Metoclopramida', concentration: '10 mg', pharmaceuticalForm: 'Tableta', dose: '1 tableta (10 mg)', frequency: 'Cada 8 horas', duration: '2 días', totalQuantity: 6, quantityUnit: 'Tabletas', instructions: '30 minutos antes de las comidas.' },
    ],
  },
  // ---------- Pediatría: dosis por peso, el médico completa los mg/kg ----------
  {
    code: 'IRA_VIRAL_PEDIATRICO',
    name: 'IRA viral / fiebre (niño)',
    description: 'Manejo sintomático; la dosis se calcula por peso del niño.',
    indication: 'Resfriado, fiebre en niños',
    population: 'PEDIATRIC',
    keywords: ['ira', 'resfriado', 'fiebre', 'nino', 'pediatrico', 'tos', 'catarro'],
    items: [
      { genericName: 'Paracetamol', concentration: '120 mg/5 mL', pharmaceuticalForm: 'Jarabe', dose: '10 a 15 mg/kg/dosis (calcular según peso: ___ mL)', frequency: 'Cada 6 horas si hay fiebre o dolor', duration: '3 días', totalQuantity: 1, quantityUnit: 'Frasco', instructions: 'Máximo 5 dosis en 24 horas. Medir con el dosificador.' },
      { genericName: 'Cloruro de sodio', concentration: '0.9 %', pharmaceuticalForm: 'Solución nasal', dose: '2 a 3 gotas por fosa nasal', frequency: 'Cada 6 horas', duration: '5 días', administrationRoute: 'Nasal', totalQuantity: 1, quantityUnit: 'Frasco', isOptional: true },
    ],
  },
  {
    code: 'FARINGOAMIGDALITIS_PEDIATRICA',
    name: 'Faringoamigdalitis bacteriana (niño)',
    description: 'Antibiótico y analgésico ajustados al peso.',
    indication: 'Amigdalitis bacteriana en niños',
    population: 'PEDIATRIC',
    keywords: ['amigdalitis', 'faringitis', 'garganta', 'nino', 'pediatrico', 'ira'],
    items: [
      { genericName: 'Amoxicilina', concentration: '250 mg/5 mL', pharmaceuticalForm: 'Suspensión', dose: '40 a 50 mg/kg/día repartidos cada 8 o 12 horas (calcular según peso: ___ mL por dosis)', frequency: 'Cada 8 horas', duration: '10 días', totalQuantity: 2, quantityUnit: 'Frascos', instructions: 'Agitar antes de usar; completar el tratamiento. Verificar alergia a penicilinas.' },
      { genericName: 'Paracetamol', concentration: '120 mg/5 mL', pharmaceuticalForm: 'Jarabe', dose: '10 a 15 mg/kg/dosis (___ mL)', frequency: 'Cada 6 horas si hay fiebre o dolor', duration: '3 días', totalQuantity: 1, quantityUnit: 'Frasco' },
    ],
  },
  {
    code: 'EDA_PEDIATRICA',
    name: 'EDA sin deshidratación (niño)',
    description: 'Plan A de hidratación oral y zinc.',
    indication: 'Diarrea aguda en niños',
    population: 'PEDIATRIC',
    keywords: ['eda', 'diarrea', 'nino', 'pediatrico', 'vomitos', 'zinc'],
    items: [
      { genericName: 'Sales de rehidratación oral', concentration: 'Sobre', pharmaceuticalForm: 'Polvo', dose: 'Después de cada deposición líquida: 50 a 100 mL (<2 años) o 100 a 200 mL (≥2 años)', frequency: 'A sorbos, con taza o cuchara', duration: '3 días', totalQuantity: 6, quantityUnit: 'Sobres', instructions: 'Continuar lactancia materna y alimentación habitual.' },
      { genericName: 'Zinc', concentration: '20 mg', pharmaceuticalForm: 'Tableta dispersable', dose: '10 mg/día (<6 meses) o 20 mg/día (≥6 meses)', frequency: 'Cada 24 horas', duration: '10 a 14 días', totalQuantity: 14, quantityUnit: 'Tabletas' },
    ],
  },
];
