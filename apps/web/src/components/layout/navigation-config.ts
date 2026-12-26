import {
  Activity,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardPlus,
  Clock3,
  FileArchive,
  FileHeart,
  FileText,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  Pill,
  ScanLine,
  Settings,
  ShieldCheck,
  Stethoscope,
  Tags,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';

export interface NavItemConfig {
  href: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  group: string;
  keywords: string[];
  /** Empty array means any authenticated user can access. Otherwise user needs at least ONE listed permission. */
  requiredAnyPermissions: string[];
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

export const PANEL_NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'principal',
    label: 'Principal',
    items: [
      {
        href: '/panel/dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        group: 'Principal',
        keywords: ['inicio', 'resumen', 'kpi', 'panel', 'métricas'],
        requiredAnyPermissions: [],
      },
    ],
  },
  {
    id: 'admision',
    label: 'Admisión y Agenda',
    items: [
      {
        href: '/panel/recepcion',
        label: 'Recepción',
        icon: ClipboardCheck,
        group: 'Admisión y Agenda',
        keywords: ['admisión', 'llegada', 'check-in', 'front desk'],
        requiredAnyPermissions: ['appointments.manage', 'patients.manage'],
      },
      {
        href: '/panel/agenda',
        label: 'Agenda',
        icon: CalendarDays,
        group: 'Admisión y Agenda',
        keywords: ['calendario', 'citas', 'programación', 'fullcalendar'],
        requiredAnyPermissions: ['appointments.manage'],
      },
      {
        href: '/panel/cola-espera',
        label: 'Cola de espera',
        icon: Clock3,
        group: 'Admisión y Agenda',
        keywords: ['turnos', 'triaje', 'espera', 'llamado'],
        requiredAnyPermissions: ['queue.manage'],
      },
      {
        href: '/panel/pacientes',
        label: 'Pacientes',
        icon: Users,
        group: 'Admisión y Agenda',
        keywords: ['dni', 'historia', 'registro', 'alergias'],
        requiredAnyPermissions: ['patients.manage', 'consultations.write', 'vital_signs.write'],
      },
    ],
  },
  {
    id: 'clinica',
    label: 'Atención Clínica',
    items: [
      {
        href: '/panel/triaje',
        label: 'Triaje',
        icon: HeartPulse,
        group: 'Atención Clínica',
        keywords: ['triaje', 'signos vitales', 'peso', 'talla', 'temperatura', 'presión'],
        requiredAnyPermissions: ['vital_signs.write'],
      },
      {
        href: '/panel/medico',
        label: 'Consultorio médico',
        icon: ClipboardPlus,
        group: 'Atención Clínica',
        keywords: ['consulta', 'soap', 'signos vitales', 'atención'],
        requiredAnyPermissions: ['consultations.read', 'consultations.write'],
      },
      {
        href: '/panel/historia-clinica',
        label: 'Historia clínica',
        icon: FileHeart,
        group: 'Atención Clínica',
        keywords: ['hce', 'antecedentes', 'evolución', 'historial'],
        requiredAnyPermissions: [
          'consultations.read',
          'patients.read',
          'appointments.read',
          'vital_signs.write',
          'ancillary_orders.read',
          'ancillary_results.read',
          'pharmacy.dispense',
          'payments.manage',
        ],
      },
      {
        href: '/panel/diagnosticos',
        label: 'Diagnósticos',
        icon: BookOpenCheck,
        group: 'Atención Clínica',
        keywords: ['cie-10', 'cie10', 'catálogo', 'patologías'],
        requiredAnyPermissions: ['consultations.read', 'consultations.write'],
      },
      {
        href: '/panel/recetas',
        label: 'Recetas',
        icon: FileText,
        group: 'Atención Clínica',
        keywords: ['medicamentos', 'vademécum', 'pdf', 'prescripción'],
        requiredAnyPermissions: ['consultations.read', 'prescriptions.manage'],
      },
    ],
  },
  {
    id: 'apoyo',
    label: 'Apoyo y Documentos',
    items: [
      {
        href: '/panel/laboratorio',
        label: 'Laboratorio',
        icon: FlaskConical,
        group: 'Apoyo y Documentos',
        keywords: ['análisis', 'exámenes', 'hemograma', 'resultados'],
        requiredAnyPermissions: [
          'ancillary_orders.manage',
          'ancillary_results.write',
          'ancillary_results.validate',
        ],
      },
      {
        href: '/panel/imagenes',
        label: 'Imágenes',
        icon: ScanLine,
        group: 'Apoyo y Documentos',
        keywords: ['ecografía', 'radiografía', 'rayos x', 'diagnóstico'],
        requiredAnyPermissions: [
          'ancillary_orders.manage',
          'ancillary_results.write',
          'ancillary_results.validate',
        ],
      },
      {
        href: '/panel/documentos',
        label: 'Documentos',
        icon: FileArchive,
        group: 'Apoyo y Documentos',
        keywords: ['archivos', 'minio', 'pdf', 'sha-256', 'versiones'],
        requiredAnyPermissions: ['documents.manage'],
      },
      {
        href: '/panel/farmacia',
        label: 'Farmacia',
        icon: Pill,
        group: 'Apoyo y Documentos',
        keywords: ['farmacia', 'dispensación', 'entrega', 'medicamentos', 'recetas'],
        requiredAnyPermissions: ['pharmacy.dispense'],
      },
    ],
  },
  {
    id: 'finanzas',
    label: 'Finanzas y Staff',
    items: [
      {
        href: '/panel/caja',
        label: 'Caja',
        icon: Wallet,
        group: 'Finanzas y Staff',
        keywords: ['pagos', 'yape', 'plin', 'pos', 'cierre', 'tarifario'],
        requiredAnyPermissions: ['cash.open_close', 'payments.manage', 'settlements.manage'],
      },
      {
        href: '/panel/reportes',
        label: 'Reportes',
        icon: BarChart3,
        group: 'Finanzas y Staff',
        keywords: ['ingresos', 'producción', 'honorarios', 'gráficos'],
        requiredAnyPermissions: ['cash.open_close', 'payments.manage', 'settlements.manage'],
      },
      {
        href: '/panel/medicos',
        label: 'Médicos',
        icon: Stethoscope,
        group: 'Finanzas y Staff',
        keywords: ['cmp', 'rne', 'doctores', 'staff'],
        requiredAnyPermissions: ['doctors.manage'],
      },
      {
        href: '/panel/especialidades',
        label: 'Especialidades',
        icon: Tags,
        group: 'Finanzas y Staff',
        keywords: ['áreas', 'servicios', 'cardiología'],
        requiredAnyPermissions: ['doctors.manage'],
      },
      {
        href: '/panel/horarios',
        label: 'Horarios',
        icon: CalendarClock,
        group: 'Finanzas y Staff',
        keywords: ['turnos', 'consultorios', 'feriados', 'bloqueos'],
        requiredAnyPermissions: ['schedules.manage'],
      },
    ],
  },
  {
    id: 'admin',
    label: 'Administración',
    items: [
      {
        href: '/panel/usuarios',
        label: 'Usuarios',
        icon: UserCog,
        group: 'Administración',
        keywords: ['cuentas', 'accesos', 'sesiones', 'recuperación'],
        requiredAnyPermissions: ['users.read', 'users.manage'],
      },
      {
        href: '/panel/roles',
        label: 'Roles y permisos',
        icon: ShieldCheck,
        group: 'Administración',
        keywords: ['rbac', 'seguridad', 'matriz', 'privilegios'],
        requiredAnyPermissions: ['roles.read', 'roles.manage', 'permissions.read'],
      },
      {
        href: '/panel/soporte',
        label: 'Soporte técnico',
        icon: LifeBuoy,
        group: 'Administración',
        keywords: ['soporte', 'tickets', 'errores', 'fallos', 'reportes', 'ayuda'],
        requiredAnyPermissions: ['audit.read', 'users.manage', 'users.read'],
      },
      {
        href: '/panel/manuales',
        label: 'Manuales y videos',
        icon: BookOpen,
        group: 'Administración',
        keywords: ['manuales', 'guía', 'tutorial', 'videos', 'ayuda', 'capacitación'],
        requiredAnyPermissions: [],
      },
      {
        href: '/panel/configuracion',
        label: 'Configuración',
        icon: Settings,
        group: 'Administración',
        keywords: ['clínica', 'ruc', 'auditoría', 'perfil', 'salud'],
        requiredAnyPermissions: [],
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItemConfig[] = PANEL_NAV_GROUPS.flatMap((g) => g.items);

export const ADMIN_SCOPE_PERMISSIONS = [
  'users.read',
  'users.manage',
  'roles.read',
  'roles.manage',
  'permissions.read',
  'audit.read',
] as const;

export function hasAdminScope(permissions: string[]): boolean {
  return ADMIN_SCOPE_PERMISSIONS.some((perm) => permissions.includes(perm));
}

export function canAccessNavItem(item: NavItemConfig, permissions: string[]): boolean {
  if (item.requiredAnyPermissions.length === 0) return true;
  return item.requiredAnyPermissions.some((perm) => permissions.includes(perm));
}

export function getAuthorizedNavGroups(permissions: string[]): NavGroupConfig[] {
  const isAdmin = hasAdminScope(permissions);
  // Para médicos no-admin, Diagnósticos CIE-10 y Recetas ya viven integrados en la Cabina del Médico;
  // ocultarlos del sidebar reduce ruido visual sin bloquear el acceso por URL directa.
  const isClinicianOnly = !isAdmin && permissions.includes('consultations.write');
  const hiddenForClinician = new Set([
    '/panel/diagnosticos',
    '/panel/recetas',
    '/panel/cola-espera',
  ]);

  // Para personal de Farmacia (solo entrega de medicamentos, sin cobros ni clínica)
  const isPharmacyOnly =
    !isAdmin &&
    !permissions.includes('consultations.write') &&
    !permissions.includes('appointments.manage') &&
    !permissions.includes('ancillary_results.write') &&
    permissions.includes('pharmacy.dispense');

  if (isPharmacyOnly) {
    const byHref = new Map(ALL_NAV_ITEMS.map((item) => [item.href, item]));
    const farmaciaItem = byHref.get('/panel/farmacia');
    const manualesItem = byHref.get('/panel/manuales');
    const configItem = byHref.get('/panel/configuracion');
    return [
      ...(farmaciaItem
        ? [
            {
              id: 'farmacia-prioridad',
              label: 'Farmacia',
              items: [{ ...farmaciaItem, label: 'Entrega de Recetas', group: 'Farmacia' }],
            },
          ]
        : []),
      ...(configItem || manualesItem
        ? [
            {
              id: 'admin',
              label: 'Mi Cuenta y Ayuda',
              items: [
                ...(manualesItem ? [{ ...manualesItem, group: 'Mi Cuenta y Ayuda' }] : []),
                ...(configItem
                  ? [
                      {
                        ...configItem,
                        label: 'Mi cuenta',
                        group: 'Mi Cuenta y Ayuda',
                        keywords: ['cuenta', 'contraseña', 'sesiones', 'perfil', 'seguridad'],
                      },
                    ]
                  : []),
              ],
            },
          ]
        : []),
    ];
  }

  // Para personal auxiliar/laboratorio (sin permisos de médico, recepción ni admin),
  // su prioridad operativa es Triaje y Laboratorio/Imágenes primero; Cola de espera, Pacientes y Dashboard van abajo.
  const isAuxiliaryOnly =
    !isAdmin &&
    !permissions.includes('consultations.write') &&
    !permissions.includes('appointments.manage') &&
    permissions.includes('ancillary_results.write');

  if (isAuxiliaryOnly) {
    const byHref = new Map(ALL_NAV_ITEMS.map((item) => [item.href, item]));
    const pick = (hrefs: string[], groupLabel: string): NavItemConfig[] =>
      hrefs
        .map((href) => byHref.get(href))
        .filter((item): item is NavItemConfig => Boolean(item && canAccessNavItem(item, permissions)))
        .map((item) =>
          item.href === '/panel/configuracion'
            ? {
                ...item,
                label: 'Mi cuenta',
                group: 'Mi Cuenta',
                keywords: ['cuenta', 'contraseña', 'sesiones', 'perfil', 'seguridad'],
              }
            : { ...item, group: groupLabel },
        );

    return [
      {
        id: 'auxiliar-prioridad',
        label: 'Triaje y Laboratorio',
        items: pick(['/panel/triaje', '/panel/laboratorio', '/panel/imagenes'], 'Triaje y Laboratorio'),
      },
      {
        id: 'auxiliar-secundario',
        label: 'Consulta y Apoyo',
        items: pick(
          ['/panel/dashboard', '/panel/cola-espera', '/panel/pacientes', '/panel/documentos'],
          'Consulta y Apoyo',
        ),
      },
      {
        id: 'admin',
        label: 'Mi Cuenta y Ayuda',
        items: pick(['/panel/manuales', '/panel/configuracion'], 'Mi Cuenta y Ayuda'),
      },
    ].filter((g) => g.items.length > 0);
  }

  return PANEL_NAV_GROUPS.map((group) => {
    const allowedItems = group.items
      .filter((item) => canAccessNavItem(item, permissions))
      .filter((item) => !(isClinicianOnly && hiddenForClinician.has(item.href)))
      .map((item) => {
        if (!isAdmin && item.href === '/panel/configuracion') {
          return {
            ...item,
            label: 'Mi cuenta',
            group: 'Mi Cuenta',
            keywords: ['cuenta', 'contraseña', 'sesiones', 'perfil', 'seguridad'],
          };
        }
        return item;
      });
    return {
      ...group,
      label: !isAdmin && group.id === 'admin' ? 'Mi Cuenta' : group.label,
      items: allowedItems,
    };
  }).filter((group) => group.items.length > 0);
}

export function getAuthorizedNavItems(permissions: string[]): NavItemConfig[] {
  return getAuthorizedNavGroups(permissions).flatMap((g) => g.items);
}

export function findNavItemByPath(
  pathname: string,
  permissions?: string[],
): NavItemConfig | undefined {
  const item = ALL_NAV_ITEMS.find(
    (entry) => pathname === entry.href || pathname.startsWith(`${entry.href}/`),
  );
  if (!item) return undefined;
  if (item.href === '/panel/configuracion' && permissions && !hasAdminScope(permissions)) {
    return {
      ...item,
      label: 'Mi cuenta',
      group: 'Mi Cuenta',
    };
  }
  return item;
}

export function canAccessPanelPath(pathname: string, permissions: string[]): boolean {
  if (pathname === '/panel' || pathname === '/panel/') return true;
  const normalizedPathname =
    pathname === '/panel/auxiliares' || pathname.startsWith('/panel/auxiliares/')
      ? '/panel/laboratorio'
      : pathname;
  const navItem = findNavItemByPath(normalizedPathname);
  if (!navItem) return false;
  return canAccessNavItem(navItem, permissions);
}

export { Activity };
