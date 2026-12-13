import argon2 from 'argon2';
import { PrismaClient, UserStatus } from '@prisma/client';

const SYSTEM_ROLES = [
  {
    code: 'ADMIN',
    name: 'Administrador del Sistema Clínico',
    description: 'Administración integral de seguridad, usuarios, roles, permisos y auditoría',
  },
  {
    code: 'RECEPCION',
    name: 'Recepción, Admisión y Caja',
    description: 'Gestión de pacientes, agenda de citas, cola de espera y cobros en PEN',
  },
  {
    code: 'MEDICO',
    name: 'Médico Tratante',
    description:
      'Atención ambulatoria, historia clínica, recetas, órdenes y validación de resultados',
  },
  {
    code: 'AUXILIAR',
    name: 'Personal Auxiliar Clínico y Diagnóstico',
    description:
      'Triaje, signos vitales, soporte en cola de espera y carga de resultados auxiliares',
  },
] as const;

const SYSTEM_PERMISSIONS = [
  // Seguridad y Administración
  {
    code: 'users.read',
    module: 'users',
    action: 'read',
    description: 'Consultar usuarios del sistema',
  },
  {
    code: 'users.manage',
    module: 'users',
    action: 'manage',
    description: 'Crear, editar y cambiar estado de usuarios',
  },
  {
    code: 'users.recover',
    module: 'users',
    action: 'recover',
    description: 'Emitir códigos locales de recuperación administrada de acceso',
  },
  {
    code: 'roles.read',
    module: 'roles',
    action: 'read',
    description: 'Consultar catálogo de roles',
  },
  {
    code: 'roles.manage',
    module: 'roles',
    action: 'manage',
    description: 'Crear y editar roles personalizados',
  },
  {
    code: 'roles.assign',
    module: 'roles',
    action: 'assign',
    description: 'Asignar y revocar roles a usuarios',
  },
  {
    code: 'permissions.read',
    module: 'permissions',
    action: 'read',
    description: 'Consultar permisos registrados',
  },
  {
    code: 'permissions.manage',
    module: 'permissions',
    action: 'manage',
    description: 'Administrar permisos y asignarlos a roles',
  },
  {
    code: 'sessions.manage_any',
    module: 'auth',
    action: 'sessions_manage_any',
    description: 'Consultar y revocar sesiones de cualquier usuario',
  },
  {
    code: 'audit.read',
    module: 'audit',
    action: 'read',
    description: 'Consultar bitácora inmutable de auditoría',
  },
  // Operación Clínica y Administrativa (permisos base para módulos futuros)
  {
    code: 'doctors.read',
    module: 'doctors',
    action: 'read',
    description: 'Consultar médicos y especialidades',
  },
  {
    code: 'doctors.manage',
    module: 'doctors',
    action: 'manage',
    description: 'Administrar médicos y consultorios',
  },
  {
    code: 'schedules.manage',
    module: 'doctors',
    action: 'schedules_manage',
    description: 'Administrar horarios médicos',
  },
  { code: 'patients.read', module: 'patients', action: 'read', description: 'Consultar pacientes' },
  {
    code: 'patients.manage',
    module: 'patients',
    action: 'manage',
    description: 'Registrar y actualizar pacientes',
  },
  {
    code: 'appointments.read',
    module: 'agenda',
    action: 'read',
    description: 'Consultar citas médicas',
  },
  {
    code: 'appointments.manage',
    module: 'agenda',
    action: 'manage',
    description: 'Reservar y gestionar citas',
  },
  {
    code: 'queue.manage',
    module: 'agenda',
    action: 'queue_manage',
    description: 'Gestionar cola de espera',
  },
  {
    code: 'consultations.read',
    module: 'clinical',
    action: 'read',
    description: 'Consultar historia clínica',
  },
  {
    code: 'consultations.write',
    module: 'clinical',
    action: 'write',
    description: 'Registrar atención clínica',
  },
  {
    code: 'consultations.sign',
    module: 'clinical',
    action: 'sign',
    description: 'Firmar y cerrar consultas',
  },
  {
    code: 'vital_signs.write',
    module: 'clinical',
    action: 'vital_signs_write',
    description: 'Registrar signos vitales',
  },
  {
    code: 'prescriptions.manage',
    module: 'medications',
    action: 'manage',
    description: 'Emitir recetas médicas',
  },
  {
    code: 'ancillary_orders.read',
    module: 'ancillary',
    action: 'orders_read',
    description: 'Consultar órdenes auxiliares',
  },
  {
    code: 'ancillary_orders.manage',
    module: 'ancillary',
    action: 'orders_manage',
    description: 'Emitir y gestionar órdenes auxiliares',
  },
  {
    code: 'ancillary_results.read',
    module: 'ancillary',
    action: 'results_read',
    description: 'Consultar resultados auxiliares',
  },
  {
    code: 'ancillary_results.write',
    module: 'ancillary',
    action: 'results_write',
    description: 'Cargar resultados auxiliares',
  },
  {
    code: 'ancillary_results.validate',
    module: 'ancillary',
    action: 'results_validate',
    description: 'Validar clínicamente resultados auxiliares',
  },
  {
    code: 'cash.open_close',
    module: 'cash',
    action: 'open_close',
    description: 'Abrir y cerrar cajas registradoras',
  },
  {
    code: 'payments.manage',
    module: 'cash',
    action: 'payments_manage',
    description: 'Registrar cobros en PEN',
  },
  {
    code: 'settlements.manage',
    module: 'cash',
    action: 'settlements_manage',
    description: 'Gestionar liquidaciones médicas',
  },
  {
    code: 'documents.read',
    module: 'documents',
    action: 'read',
    description: 'Consultar documentos privados',
  },
  {
    code: 'documents.manage',
    module: 'documents',
    action: 'manage',
    description: 'Cargar y versionar documentos privados',
  },
] as const;

const ROLE_PERMISSION_MATRIX: Record<(typeof SYSTEM_ROLES)[number]['code'], string[]> = {
  ADMIN: SYSTEM_PERMISSIONS.map((p) => p.code),
  RECEPCION: [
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
  ],
  MEDICO: [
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
  ],
  AUXILIAR: [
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
  ],
};

const BASE_PAYMENT_METHODS = [
  {
    code: 'CASH',
    name: 'Efectivo (PEN)',
    requiresReference: false,
    isCashPhysical: true,
  },
  {
    code: 'YAPE',
    name: 'Yape',
    requiresReference: false,
    isCashPhysical: false,
  },
  {
    code: 'PLIN',
    name: 'Plin',
    requiresReference: false,
    isCashPhysical: false,
  },
  {
    code: 'CARD_POS',
    name: 'Tarjeta Débito / Crédito (POS)',
    requiresReference: true,
    isCashPhysical: false,
  },
  {
    code: 'BANK_TRANSFER',
    name: 'Transferencia Bancaria',
    requiresReference: true,
    isCashPhysical: false,
  },
] as const;

export async function hashPasswordArgon2id(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

/**
 * Seed técnico e idempotente de arranque.
 * NO inserta pacientes, médicos, citas, historias clínicas ni catálogos oficiales
 * (cie10_catalog y medications permanecen vacíos hasta la carga oficial).
 */
export async function runSeed(prisma: PrismaClient): Promise<void> {
  const metadataEntries = [
    {
      key: 'schema_version',
      value: '20261213040000_cash_obligations_combined_payments_refunds_and_immutability',
      description: 'Versión actual del esquema relacional PostgreSQL + Prisma',
    },
    {
      key: 'regional_timezone',
      value: 'America/Lima',
      description: 'Zona horaria operativa y de presentación clínica',
    },
    {
      key: 'regional_currency',
      value: 'PEN',
      description: 'Moneda operativa principal (Sol peruano)',
    },
    {
      key: 'regional_locale',
      value: 'es-PE',
      description: 'Configuración regional de Perú',
    },
  ];

  for (const item of metadataEntries) {
    await prisma.systemMetadata.upsert({
      where: { key: item.key },
      update: { value: item.value, description: item.description },
      create: item,
    });
  }

  const initialPassword = process.env['SEED_ADMIN_INITIAL_PASSWORD'] ?? 'ChangeMeOnFirstLogin!2026';

  const existingAdmin = await prisma.user.findUnique({ where: { username: 'admin' } });
  const adminUser =
    existingAdmin ??
    (await prisma.user.create({
      data: {
        username: 'admin',
        email: 'admin@clinica.local',
        passwordHash: await hashPasswordArgon2id(initialPassword),
        firstName: 'Administrador',
        lastName: 'Sistema',
        status: UserStatus.PENDING_PASSWORD_CHANGE,
        mustChangePassword: true,
      },
    }));

  const roleMap = new Map<string, string>();
  for (const role of SYSTEM_ROLES) {
    const saved = await prisma.role.upsert({
      where: { code: role.code },
      update: {
        name: role.name,
        description: role.description,
        isSystem: true,
        isActive: true,
        updatedByUserId: adminUser.id,
      },
      create: {
        code: role.code,
        name: role.name,
        description: role.description,
        isSystem: true,
        isActive: true,
        createdByUserId: adminUser.id,
      },
    });
    roleMap.set(role.code, saved.id);
  }

  const permissionMap = new Map<string, string>();
  for (const perm of SYSTEM_PERMISSIONS) {
    const saved = await prisma.permission.upsert({
      where: { code: perm.code },
      update: {
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
      create: {
        code: perm.code,
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
    });
    permissionMap.set(perm.code, saved.id);
  }

  for (const [roleCode, permissionCodes] of Object.entries(ROLE_PERMISSION_MATRIX)) {
    const roleId = roleMap.get(roleCode);
    if (!roleId) continue;

    for (const permCode of permissionCodes) {
      const permissionId = permissionMap.get(permCode);
      if (!permissionId) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId,
          permissionId,
          grantedByUserId: adminUser.id,
        },
      });
    }
  }

  const adminRoleId = roleMap.get('ADMIN');
  if (adminRoleId) {
    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: adminUser.id,
          roleId: adminRoleId,
        },
      },
      update: { revokedAt: null },
      create: {
        userId: adminUser.id,
        roleId: adminRoleId,
        assignedByUserId: adminUser.id,
      },
    });
  }

  for (const method of BASE_PAYMENT_METHODS) {
    await prisma.paymentMethod.upsert({
      where: { code: method.code },
      update: {
        name: method.name,
        requiresReference: method.requiresReference,
        isCashPhysical: method.isCashPhysical,
        updatedByUserId: adminUser.id,
      },
      create: {
        code: method.code,
        name: method.name,
        requiresReference: method.requiresReference,
        isCashPhysical: method.isCashPhysical,
        createdByUserId: adminUser.id,
      },
    });
  }

  await prisma.cashRegister.upsert({
    where: { code: 'CAJA-01' },
    update: {
      updatedByUserId: adminUser.id,
    },
    create: {
      code: 'CAJA-01',
      name: 'Caja Principal',
      location: 'Admisión / Recepción',
      createdByUserId: adminUser.id,
    },
  });
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await runSeed(prisma);
    console.log(
      '[OK] Seed inicial técnico completado (Argon2id + roles ADMIN, RECEPCION, MEDICO, AUXILIAR).',
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error('[ERROR] Error ejecutando seed inicial:', error);
    process.exit(1);
  });
}
