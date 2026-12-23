export interface SpecialtySeedItem {
  code: string;
  name: string;
  description: string;
  defaultDurationMin: number;
}

/**
 * Catálogo completo de especialidades médicas, quirúrgicas, pediátricas y
 * servicios clínicos ambulatorios (referencia CMP / RNE Perú).
 */
export const PERU_SPECIALTIES: SpecialtySeedItem[] = [
  // Atención Primaria y Medicina Clínica
  { code: 'MED-GEN', name: 'Medicina General', description: 'Atención médica primaria, prevención, control y manejo integral ambulatorio', defaultDurationMin: 20 },
  { code: 'MED-FAM', name: 'Medicina Familiar y Comunitaria', description: 'Atención integral continua del individuo y su entorno familiar', defaultDurationMin: 25 },
  { code: 'MED-INT', name: 'Medicina Interna', description: 'Diagnóstico y manejo integral de patologías complejas del adulto', defaultDurationMin: 30 },
  { code: 'GERIAT', name: 'Geriatría', description: 'Valoración geriátrica integral y manejo de enfermedades del adulto mayor', defaultDurationMin: 30 },
  { code: 'EMERG', name: 'Medicina de Emergencias y Desastres', description: 'Atención inmediata de urgencias y emergencias médicas', defaultDurationMin: 20 },
  { code: 'MED-OCU', name: 'Medicina Ocupacional y Medio Ambiente', description: 'Evaluaciones médicas ocupacionales y salud laboral', defaultDurationMin: 25 },
  { code: 'MED-DEP', name: 'Medicina del Deporte', description: 'Evaluación cardiometabólica, aptitud física y lesiones deportivas', defaultDurationMin: 25 },

  // Especialidades Médicas del Adulto
  { code: 'CARDIO', name: 'Cardiología', description: 'Diagnóstico y tratamiento de enfermedades cardiovasculares', defaultDurationMin: 30 },
  { code: 'NEUMO', name: 'Neumología', description: 'Enfermedades del aparato respiratorio, asma, EPOC e infecciones pulmonares', defaultDurationMin: 25 },
  { code: 'GASTRO', name: 'Gastroenterología', description: 'Patologías del tracto digestivo, hígado, páncreas y vías biliares', defaultDurationMin: 25 },
  { code: 'ENDOCR', name: 'Endocrinología', description: 'Diabetes mellitus, trastornos tiroideos, metabólicos y hormonales', defaultDurationMin: 30 },
  { code: 'NEFRO', name: 'Nefrología', description: 'Enfermedad renal crónica, hipertensión secundaria y trastornos hidroelectrolíticos', defaultDurationMin: 30 },
  { code: 'NEURO', name: 'Neurología', description: 'Cefaleas, epilepsia, enfermedad cerebrovascular y trastornos neurológicos', defaultDurationMin: 30 },
  { code: 'REUMA', name: 'Reumatología', description: 'Artritis, artrosis, lupus y enfermedades autoinmunes del tejido conectivo', defaultDurationMin: 30 },
  { code: 'HEMATO', name: 'Hematología', description: 'Anemias, trastornos de coagulación y neoplasias hematológicas', defaultDurationMin: 30 },
  { code: 'INFECT', name: 'Enfermedades Infecciosas y Tropicales', description: 'Infecciones complejas, tuberculosis, VIH y patologías tropicales', defaultDurationMin: 30 },
  { code: 'DERMA', name: 'Dermatología', description: 'Enfermedades de la piel, cabello, uñas y dermatología clínica', defaultDurationMin: 20 },
  { code: 'ALERGO', name: 'Alergología e Inmunología Clínica', description: 'Rinitis alérgica, urticaria, alergias alimentarias e inmunodeficiencias', defaultDurationMin: 25 },
  { code: 'ONCO-M', name: 'Oncología Médica', description: 'Evaluación, seguimiento y tratamiento sistémico del cáncer', defaultDurationMin: 35 },
  { code: 'PALIAT', name: 'Medicina Paliativa y Terapia del Dolor', description: 'Manejo del dolor crónico y cuidados paliativos integrales', defaultDurationMin: 30 },
  { code: 'VENERE', name: 'Infectología y Salud Sexual', description: 'Prevención, tamizaje y manejo de infecciones de transmisión sexual', defaultDurationMin: 25 },

  // Materno-Infantil y Pediatría
  { code: 'GINECO', name: 'Ginecología y Obstetricia', description: 'Salud femenina, control prenatal, ginecología clínica y planificación familiar', defaultDurationMin: 30 },
  { code: 'OBSTET', name: 'Obstetricia (Control Prenatal)', description: 'Control prenatal de bajo riesgo, psicoprofilaxis y consejería reproductiva', defaultDurationMin: 25 },
  { code: 'PEDIAT', name: 'Pediatría', description: 'Control de crecimiento y desarrollo (CRED) y patologías de la infancia', defaultDurationMin: 25 },
  { code: 'NEONAT', name: 'Neonatología', description: 'Atención especializada del recién nacido y seguimiento de prematuros', defaultDurationMin: 30 },
  { code: 'CARD-P', name: 'Cardiología Pediátrica', description: 'Evaluación cardiológica y cardiopatías congénitas en niños', defaultDurationMin: 30 },
  { code: 'NEUM-P', name: 'Neumología Pediátrica', description: 'Asma infantil, bronquiolitis y enfermedades respiratorias pediátricas', defaultDurationMin: 25 },
  { code: 'NEUR-P', name: 'Neurología Pediátrica', description: 'Neurodesarrollo, epilepsia infantil y trastornos neurológicos en niños', defaultDurationMin: 35 },
  { code: 'GAST-P', name: 'Gastroenterología Pediátrica', description: 'Trastornos digestivos, alergias alimentarias y nutrición infantil', defaultDurationMin: 25 },
  { code: 'ENDO-P', name: 'Endocrinología Pediátrica', description: 'Talla baja, pubertad precoz y trastornos endocrinos en niños', defaultDurationMin: 30 },
  { code: 'CIR-PD', name: 'Cirugía Pediátrica', description: 'Evaluación quirúrgica general y seguimiento postoperatorio en niños', defaultDurationMin: 25 },

  // Especialidades Quirúrgicas
  { code: 'CIR-GE', name: 'Cirugía General', description: 'Hernias, vesícula biliar, cirugía abdominal y procedimientos menores', defaultDurationMin: 25 },
  { code: 'TRAUMA', name: 'Traumatología y Ortopedia', description: 'Fracturas, esguinces, patología articular y lesiones musculoesqueléticas', defaultDurationMin: 25 },
  { code: 'UROLOG', name: 'Urología', description: 'Patologías del tracto urinario, próstata y aparato reproductor masculino', defaultDurationMin: 25 },
  { code: 'OFTALM', name: 'Oftalmología', description: 'Agudeza visual, glaucoma, catarata y enfermedades oculares', defaultDurationMin: 25 },
  { code: 'OTORRI', name: 'Otorrinolaringología', description: 'Enfermedades de oído, nariz, senos paranasales y garganta', defaultDurationMin: 25 },
  { code: 'NEUROC', name: 'Neurocirugía', description: 'Patología quirúrgica de columna vertebral y sistema nervioso central', defaultDurationMin: 30 },
  { code: 'CIR-CV', name: 'Cirugía Cardiovascular y Tórax', description: 'Enfermedades vasculares periféricas, várices y cirugía torácica', defaultDurationMin: 30 },
  { code: 'CIR-PL', name: 'Cirugía Plástica y Reconstructiva', description: 'Cirugía reconstructiva, manejo de quemaduras y heridas complejas', defaultDurationMin: 30 },
  { code: 'CIR-ON', name: 'Cirugía Oncológica', description: 'Diagnóstico quirúrgico y seguimiento oncológico especializado', defaultDurationMin: 30 },
  { code: 'CIR-MF', name: 'Cirugía de Cabeza, Cuello y Maxilofacial', description: 'Patologías quirúrgicas de tiroides, glándulas salivales y región facial', defaultDurationMin: 25 },
  { code: 'COLOPR', name: 'Coloproctología', description: 'Enfermedades del colon, recto y región anorrectal', defaultDurationMin: 25 },
  { code: 'MASTOL', name: 'Mastología', description: 'Prevención, diagnóstico y seguimiento de patologías mamarias', defaultDurationMin: 25 },
  { code: 'ANESTE', name: 'Anestesiología (Evaluación Preoperatoria)', description: 'Riesgo anestésico preoperatorio y manejo del dolor agudo', defaultDurationMin: 20 },

  // Salud Mental y Rehabilitación
  { code: 'PSIQUI', name: 'Psiquiatría', description: 'Diagnóstico y tratamiento farmacológico de trastornos de salud mental', defaultDurationMin: 40 },
  { code: 'PSICOL', name: 'Psicología Clínica', description: 'Evaluación psicológica, psicoterapia individual y familiar', defaultDurationMin: 45 },
  { code: 'REHABI', name: 'Medicina Física y Rehabilitación', description: 'Rehabilitación neurológica, traumatológica y terapia física', defaultDurationMin: 30 },
  { code: 'TER-FI', name: 'Terapia Física y Fisioterapia', description: 'Sesiones de fisioterapia, rehabilitación motriz y manejo postural', defaultDurationMin: 40 },
  { code: 'TER-LG', name: 'Terapia de Lenguaje y Fonoaudiología', description: 'Evaluación y rehabilitación del habla, lenguaje y deglución', defaultDurationMin: 35 },

  // Servicios Clínicos Complementarios y Apoyo Diagnóstico
  { code: 'NUTRIC', name: 'Nutrición Clínica', description: 'Evaluación nutricional, planes alimentarios terapéuticos y control de peso', defaultDurationMin: 30 },
  { code: 'ODONTO', name: 'Odontología General', description: 'Prevención, diagnóstico y tratamiento de salud bucal', defaultDurationMin: 30 },
  { code: 'ORTODO', name: 'Ortodoncia y Odontopediatría', description: 'Corrección dental y atención odontológica infantil', defaultDurationMin: 30 },
  { code: 'PODOLO', name: 'Podología Clínica', description: 'Cuidado del pie diabético, onicomicosis y patología ungueal', defaultDurationMin: 30 },
  { code: 'ENFERM', name: 'Enfermería y Tópico', description: 'Inyectables, curaciones, nebulizaciones, vacunación y control de signos', defaultDurationMin: 15 },
  { code: 'RADIOL', name: 'Radiología y Diagnóstico por Imágenes', description: 'Ecografías, radiografías, tomografías y estudios de imagen médica', defaultDurationMin: 20 },
  { code: 'PAT-CL', name: 'Patología Clínica y Laboratorio', description: 'Toma de muestras, análisis clínicos y validación bioquímica', defaultDurationMin: 15 },
  { code: 'ANAT-P', name: 'Anatomía Patológica', description: 'Biopsias, citologías (Papanicolaou) y estudios histopatológicos', defaultDurationMin: 20 },
  { code: 'GENET', name: 'Genética Médica', description: 'Consejería genética y diagnóstico de enfermedades hereditarias', defaultDurationMin: 35 },
  { code: 'TOXICO', name: 'Toxicología Clínica', description: 'Manejo de intoxicaciones agudas y exposición a sustancias tóxicas', defaultDurationMin: 25 },
  { code: 'OPTOME', name: 'Optometría', description: 'Medida de la vista, refracción y adaptación óptica', defaultDurationMin: 20 },
];
