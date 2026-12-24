import {
  ALL_NAV_ITEMS,
  canAccessPanelPath,
  findNavItemByPath,
  getAuthorizedNavGroups,
  getAuthorizedNavItems,
} from '../navigation-config';

const MEDICO_PERMISSIONS = [
  'doctors.read',
  'patients.read',
  'appointments.read',
  'consultations.read',
  'consultations.write',
  'consultations.sign',
  'vital_signs.write',
  'prescriptions.manage',
  'ancillary_orders.read',
  'ancillary_orders.manage',
  'ancillary_results.read',
  'ancillary_results.validate',
  'documents.read',
  'documents.manage',
];

const RECEPCION_PERMISSIONS = [
  'doctors.read',
  'schedules.manage',
  'patients.read',
  'patients.manage',
  'appointments.read',
  'appointments.manage',
  'queue.manage',
  'cash.open_close',
  'payments.manage',
  'documents.read',
];

const AUXILIAR_PERMISSIONS = [
  'doctors.read',
  'patients.read',
  'appointments.read',
  'queue.manage',
  'vital_signs.write',
  'ancillary_orders.read',
  'ancillary_results.read',
  'ancillary_results.write',
  'documents.read',
  'documents.manage',
];

const ADMIN_PERMISSIONS = [
  'users.read',
  'users.manage',
  'roles.read',
  'roles.manage',
  'permissions.read',
  'audit.read',
  'doctors.read',
  'doctors.manage',
  'schedules.manage',
  'patients.read',
  'patients.manage',
  'appointments.read',
  'appointments.manage',
  'queue.manage',
  'consultations.read',
  'consultations.write',
  'consultations.sign',
  'vital_signs.write',
  'prescriptions.manage',
  'pharmacy.dispense',
  'ancillary_orders.read',
  'ancillary_orders.manage',
  'ancillary_results.read',
  'ancillary_results.write',
  'ancillary_results.validate',
  'documents.read',
  'documents.manage',
  'cash.open_close',
  'payments.manage',
  'settlements.manage',
];

describe('RBAC navigation-config matrix & route guard', () => {
  it('restricts MEDICO to clinical modules and blocks reception/admin/staff routes', () => {
    const hrefs = getAuthorizedNavItems(MEDICO_PERMISSIONS).map((i) => i.href);
    expect(hrefs).toEqual([
      '/panel/dashboard',
      '/panel/pacientes',
      '/panel/triaje',
      '/panel/medico',
      '/panel/historia-clinica',
      '/panel/laboratorio',
      '/panel/imagenes',
      '/panel/documentos',
      '/panel/configuracion',
    ]);

    const blocked = [
      '/panel/recepcion',
      '/panel/agenda',
      '/panel/cola-espera',
      '/panel/caja',
      '/panel/reportes',
      '/panel/medicos',
      '/panel/especialidades',
      '/panel/horarios',
      '/panel/usuarios',
      '/panel/roles',
    ];
    for (const path of blocked) {
      expect(canAccessPanelPath(path, MEDICO_PERMISSIONS)).toBe(false);
    }

    const groups = getAuthorizedNavGroups(MEDICO_PERMISSIONS);
    const accountGroup = groups.find((g) => g.id === 'admin');
    expect(accountGroup?.label).toBe('Mi Cuenta');
    expect(accountGroup?.items[0]?.label).toBe('Mi cuenta');
    expect(findNavItemByPath('/panel/configuracion', MEDICO_PERMISSIONS)?.label).toBe('Mi cuenta');
  });

  it('restricts RECEPCION to admission/cash/schedules and blocks clinical/admin/staff routes', () => {
    const hrefs = getAuthorizedNavItems(RECEPCION_PERMISSIONS).map((i) => i.href);
    expect(hrefs).toEqual([
      '/panel/dashboard',
      '/panel/recepcion',
      '/panel/agenda',
      '/panel/cola-espera',
      '/panel/pacientes',
      '/panel/caja',
      '/panel/reportes',
      '/panel/horarios',
      '/panel/configuracion',
    ]);

    const blocked = [
      '/panel/medico',
      '/panel/historia-clinica',
      '/panel/diagnosticos',
      '/panel/recetas',
      '/panel/laboratorio',
      '/panel/imagenes',
      '/panel/auxiliares',
      '/panel/documentos',
      '/panel/medicos',
      '/panel/especialidades',
      '/panel/usuarios',
      '/panel/roles',
    ];
    for (const path of blocked) {
      expect(canAccessPanelPath(path, RECEPCION_PERMISSIONS)).toBe(false);
    }
  });

  it('restricts AUXILIAR to triage/ancillary/documents and blocks reception/doctor/cash/admin routes', () => {
    const hrefs = getAuthorizedNavItems(AUXILIAR_PERMISSIONS).map((i) => i.href);
    expect(hrefs).toEqual([
      '/panel/triaje',
      '/panel/laboratorio',
      '/panel/imagenes',
      '/panel/dashboard',
      '/panel/cola-espera',
      '/panel/pacientes',
      '/panel/documentos',
      '/panel/configuracion',
    ]);

    expect(canAccessPanelPath('/panel/auxiliares', AUXILIAR_PERMISSIONS)).toBe(true);
    expect(canAccessPanelPath('/panel/laboratorio/order-123', AUXILIAR_PERMISSIONS)).toBe(true);
    expect(canAccessPanelPath('/panel/imagenes/order-456', AUXILIAR_PERMISSIONS)).toBe(true);

    const blocked = [
      '/panel/recepcion',
      '/panel/agenda',
      '/panel/medico',
      '/panel/historia-clinica',
      '/panel/diagnosticos',
      '/panel/recetas',
      '/panel/caja',
      '/panel/reportes',
      '/panel/medicos',
      '/panel/especialidades',
      '/panel/horarios',
      '/panel/usuarios',
      '/panel/roles',
    ];
    for (const path of blocked) {
      expect(canAccessPanelPath(path, AUXILIAR_PERMISSIONS)).toBe(false);
    }
  });

  it('grants ADMIN all 20 modules with Administración -> Configuración preserved', () => {
    const items = getAuthorizedNavItems(ADMIN_PERMISSIONS);
    expect(items).toHaveLength(ALL_NAV_ITEMS.length);
    for (const item of ALL_NAV_ITEMS) {
      expect(canAccessPanelPath(item.href, ADMIN_PERMISSIONS)).toBe(true);
    }
    const adminGroup = getAuthorizedNavGroups(ADMIN_PERMISSIONS).find((g) => g.id === 'admin');
    expect(adminGroup?.label).toBe('Administración');
    expect(findNavItemByPath('/panel/configuracion', ADMIN_PERMISSIONS)?.label).toBe(
      'Configuración',
    );
    expect(canAccessPanelPath('/panel/ruta-inexistente', ADMIN_PERMISSIONS)).toBe(false);
  });

  it('restricts FARMACIA to pharmacy dispensing and blocks cash/clinical/admin routes', () => {
    const FARMACIA_PERMISSIONS = ['pharmacy.dispense', 'patients.read', 'documents.read'];
    const hrefs = getAuthorizedNavItems(FARMACIA_PERMISSIONS).map((i) => i.href);
    expect(hrefs).toEqual(['/panel/farmacia', '/panel/configuracion']);
    expect(canAccessPanelPath('/panel/farmacia', FARMACIA_PERMISSIONS)).toBe(true);
    expect(canAccessPanelPath('/panel/caja', FARMACIA_PERMISSIONS)).toBe(false);
    expect(canAccessPanelPath('/panel/medico', FARMACIA_PERMISSIONS)).toBe(false);
    expect(canAccessPanelPath('/panel/laboratorio', FARMACIA_PERMISSIONS)).toBe(false);
  });
});
