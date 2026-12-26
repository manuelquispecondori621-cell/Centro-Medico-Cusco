'use client';

import * as React from 'react';
import { BookOpen, Download, ExternalLink, Film, PlayCircle, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageHeader } from '@/components/ui/page-header';

interface ManualItem {
  id: string;
  role: string;
  title: string;
  description: string;
  pdfUrl: string;
  highlights: string[];
  badgeColor: string;
}

interface VideoItem {
  id: string;
  role: string;
  title: string;
  description: string;
  duration: string;
  videoUrl: string;
  posterUrl?: string;
}

const ROLE_MANUALS: ManualItem[] = [
  {
    id: 'general',
    role: 'TODOS LOS ROLES',
    title: 'Manual General y Flujo Completo del Paciente',
    description:
      'Recorrido integral de extremo a extremo: desde la admisión y triaje hasta consulta médica, laboratorio, caja con boleta inmediata, farmacia y botón de soporte.',
    pdfUrl: '/manuales/Manual-00-General-Sistema-Clinica-Cusco.pdf?v=20261226-3',
    highlights: [
      'Mapa completo del recorrido del paciente',
      'Acceso seguro, cambio de contraseña y sesiones',
      'Cómo reportar fallos con captura usando el botón (?)',
    ],
    badgeColor: 'bg-[#163F73] text-white',
  },
  {
    id: 'admin',
    role: 'ADMIN',
    title: 'Manual del Administrador del Sistema',
    description:
      'Configuración institucional, gestión de usuarios y roles, médicos, especialidades, horarios, tarifario, facturación SUNAT, reportes financieros y bandeja de soporte.',
    pdfUrl: '/manuales/Manual-01-Administrador.pdf?v=20261226-3',
    highlights: [
      'Datos institucionales, RUC y membrete de PDFs',
      'Creación de usuarios, roles, médicos y horarios',
      'Tarifario, liquidación de honorarios y soporte técnico',
    ],
    badgeColor: 'bg-slate-800 text-white',
  },
  {
    id: 'recepcion',
    role: 'RECEPCION / CAJA',
    title: 'Manual de Recepción, Admisión y Caja',
    description:
      'Registro de pacientes con búsqueda RENIEC/SUNAT, agenda de citas, check-in, apertura/cierre de caja y cobro rápido con emisión inmediata de boleta o factura.',
    pdfUrl: '/manuales/Manual-02-Recepcion-y-Caja.pdf?v=20261226-3',
    highlights: [
      'Registro de pacientes (DNI/RENIEC) y alergias',
      'Agenda, check-in y alertas en vivo de cobro',
      'Cobro consolidado (Consulta+Lab+Receta) y boleta al instante',
    ],
    badgeColor: 'bg-[#1F99A8] text-white',
  },
  {
    id: 'auxiliar',
    role: 'AUXILIAR',
    title: 'Manual de Triaje, Laboratorio e Imágenes',
    description:
      'Toma de signos vitales en Triaje con cálculo automático de IMC, procesamiento de órdenes de laboratorio e imágenes y carga de resultados con validación SHA-256.',
    pdfUrl: '/manuales/Manual-03-Auxiliar-Triaje-Lab-Imagenes.pdf?v=20261226-3',
    highlights: [
      'Cola de espera y registro completo de Triaje',
      'Bandeja de Laboratorio y carga por examen',
      'Bandeja de Imágenes e informes diagnósticos',
    ],
    badgeColor: 'bg-teal-700 text-white',
  },
  {
    id: 'medico',
    role: 'MEDICO',
    title: 'Manual del Médico Tratante',
    description:
      'Consultorio médico integral: atención SOAP, diagnósticos CIE-10, emisión de recetas PDF con consentimiento, solicitud de exámenes y visor de resultados.',
    pdfUrl: '/manuales/Manual-04-Medico.pdf?v=20261226-3',
    highlights: [
      'Cabina médica: alertas de alergias y triaje',
      'Registro SOAP, CIE-10 y firma de consulta',
      'Recetas PDF, órdenes de laboratorio e Historia Clínica',
    ],
    badgeColor: 'bg-indigo-700 text-white',
  },
  {
    id: 'farmacia',
    role: 'FARMACIA',
    title: 'Manual de Farmacia (Entrega de Recetas)',
    description:
      'Búsqueda por DNI del paciente, verificación estricta de recetas pagadas en Caja y registro de dispensación y entrega de medicamentos.',
    pdfUrl: '/manuales/Manual-05-Farmacia.pdf?v=20261226-3',
    highlights: [
      'Búsqueda de recetas pagadas por DNI',
      'Validación de sello PAGADO antes de entregar',
      'Dispensación y control de entregas del día',
    ],
    badgeColor: 'bg-emerald-700 text-white',
  },
];

const VIDEO_TUTORIALS: VideoItem[] = [
  {
    id: 'vid-recepcion-caja',
    role: 'RECEPCION / CAJA',
    title: 'Admisión de Paciente, Agenda y Cobro con Boleta Inmediata',
    description:
      'Paso a paso desde el ingreso del paciente, registro, cita, apertura de caja, cobro en un clic e impresión inmediata de la boleta 80mm / A4.',
    duration: 'Tutorial guiado HD',
    videoUrl: '/manuales/videos/01-Recepcion-y-Caja-Boleta.mp4?v=20261226-3',
  },
  {
    id: 'vid-triaje-lab',
    role: 'AUXILIAR',
    title: 'Triaje de Signos Vitales, Laboratorio e Imágenes',
    description:
      'Cómo registrar signos vitales en Triaje y gestionar órdenes y resultados en Laboratorio e Imágenes.',
    duration: 'Tutorial guiado HD',
    videoUrl: '/manuales/videos/02-Auxiliar-Triaje-y-Laboratorio.mp4?v=20261226-3',
  },
  {
    id: 'vid-medico',
    role: 'MEDICO',
    title: 'Consultorio Médico: SOAP, CIE-10, Receta PDF e Historia Clínica',
    description:
      'Recorrido por la cabina del médico, revisión de triaje, historia clínica electrónica, recetas y órdenes auxiliares.',
    duration: 'Tutorial guiado HD',
    videoUrl: '/manuales/videos/03-Medico-Consulta-y-Receta.mp4?v=20261226-3',
  },
  {
    id: 'vid-farmacia',
    role: 'FARMACIA',
    title: 'Farmacia: Verificación de Recetas Pagadas y Entrega por DNI',
    description:
      'Cómo verificar que la receta fue cobrada en Caja y registrar la entrega al paciente en Farmacia.',
    duration: 'Tutorial guiado HD',
    videoUrl: '/manuales/videos/04-Farmacia-Entrega-Recetas.mp4?v=20261226-3',
  },
  {
    id: 'vid-admin-soporte',
    role: 'ADMIN',
    title: 'Administración, Tarifario, Reportes y Botón de Soporte (?)',
    description:
      'Gestión de usuarios, tarifas, configuración institucional, reportes financieros y atención de reportes de soporte con captura.',
    duration: 'Tutorial guiado HD',
    videoUrl: '/manuales/videos/05-Admin-Configuracion-y-Soporte.mp4?v=20261226-3',
  },
];

export default function ManualsAndVideosPage(): React.JSX.Element {
  const [activeVideo, setActiveVideo] = React.useState<VideoItem | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Capacitación y Ayuda"
        title="Manuales por Rol y Videos Tutoriales"
        description="Guías oficiales con capturas reales del sistema y videos tutoriales narrados para cada área de Centro Médico Cusco."
      />

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#163F73]" />
          <h2 className="text-lg font-bold text-[#163F73]">Manuales en PDF por Rol</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ROLE_MANUALS.map((m) => (
            <Card key={m.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide ${m.badgeColor}`}
                  >
                    {m.role}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    PDF con capturas
                  </Badge>
                </div>
                <CardTitle className="text-base text-[#163F73]">{m.title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {m.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-1.5 text-xs text-muted-foreground">
                  {m.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-1.5">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1F99A8]" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={m.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#163F73] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0E2C52]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir Manual
                  </a>
                  <a
                    href={m.pdfUrl}
                    download
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-white px-3 py-2 text-xs font-semibold text-[#163F73] hover:bg-muted/50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Film className="h-5 w-5 text-[#1F99A8]" />
          <h2 className="text-lg font-bold text-[#163F73]">Videos Tutoriales por Rol</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {VIDEO_TUTORIALS.map((v) => (
            <Card key={v.id} className="flex flex-col justify-between overflow-hidden">
              <CardHeader className="pb-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <Badge variant="default" className="bg-[#1F99A8] text-white">
                    {v.role}
                  </Badge>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {v.duration}
                  </span>
                </div>
                <CardTitle className="text-base text-[#163F73]">{v.title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {v.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="flex-1 bg-[#163F73] text-white hover:bg-[#0E2C52]"
                  onClick={() => setActiveVideo(v)}
                >
                  <PlayCircle className="mr-1.5 h-4 w-4" />
                  Ver Video Tutorial
                </Button>
                <a
                  href={v.videoUrl}
                  download
                  className="inline-flex items-center justify-center gap-1 rounded-md border border-border bg-white px-3 py-1.5 text-xs font-semibold text-[#163F73] hover:bg-muted/50"
                >
                  <Download className="h-3.5 w-3.5" />
                  MP4
                </a>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <Dialog open={Boolean(activeVideo)} onOpenChange={(o) => !o && setActiveVideo(null)}>
        <DialogContent className="max-w-4xl">
          {activeVideo ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-[#163F73]">{activeVideo.title}</DialogTitle>
                <DialogDescription>{activeVideo.description}</DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-lg border border-border bg-black">
                <video
                  key={activeVideo.videoUrl}
                  src={activeVideo.videoUrl}
                  controls
                  autoPlay
                  className="max-h-[70vh] w-full"
                >
                  Tu navegador no soporta reproducción de video HTML5.
                </video>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
