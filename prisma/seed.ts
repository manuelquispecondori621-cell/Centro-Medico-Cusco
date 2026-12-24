import fs from 'fs';
import path from 'path';
import argon2 from 'argon2';
import { PrismaClient, UserStatus } from '@prisma/client';
import { CIE10_COMMON } from './seed-data/cie10-common';
import { PERU_SPECIALTIES } from './seed-data/specialties-peru';
import { BASE_MEDICATIONS } from './seed-data/medications-base';
import { MEDICATION_GROUP_SEEDS } from './seed-data/medication-groups';
import { STUDY_SEEDS, PANEL_SEEDS } from './seed-data/lab-studies';
import { CLINICAL_PROTOCOL_SEEDS } from './seed-data/clinical-protocols';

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
  {
    code: 'FARMACIA',
    name: 'Farmacia y Dispensación',
    description:
      'Entrega de medicamentos de recetas ya cobradas en caja (sin acceso a cobros ni dinero)',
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
    code: 'pharmacy.dispense',
    module: 'medications',
    action: 'dispense',
    description: 'Ver recetas pagadas y dispensar medicamentos en farmacia (sin cobrar)',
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
    'ancillary_orders.read',
    'cash.open_close',
    'payments.manage',
    'documents.read',
    'documents.manage',
  ],
  MEDICO: [
    'doctors.read',
    'patients.read',
    'appointments.read',
    'queue.manage',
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
  FARMACIA: ['pharmacy.dispense', 'patients.read', 'documents.read'],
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

  // -------------------------------------------------------------------------
  // Catálogo completo de especialidades médicas del Perú (CMP / RNE)
  // -------------------------------------------------------------------------
  await prisma.specialty.createMany({
    data: PERU_SPECIALTIES.map((sp) => ({
      code: sp.code,
      name: sp.name,
      description: sp.description,
      defaultDurationMin: sp.defaultDurationMin,
      isActive: true,
      createdByUserId: adminUser.id,
      updatedByUserId: adminUser.id,
    })),
    skipDuplicates: true,
  });

  // -------------------------------------------------------------------------
  // Catálogos clínicos base y Base de Conocimientos (idempotente)
  // -------------------------------------------------------------------------
  await prisma.cie10Catalog.createMany({
    data: CIE10_COMMON.map((c) => ({
      code: c.code,
      description: c.description,
      chapter: c.chapter ?? null,
      sexRestriction: c.sexRestriction ?? null,
      catalogVersion: 'CIE10-PERU-BASE',
      isSelectable: true,
      isActive: true,
    })),
    skipDuplicates: true,
  });

  // Cargar catálogo completo CIE-10 en español (~12,600 códigos OMS/OPS)
  const cie10CompletePath = path.join(__dirname, 'seed-data', 'cie10-complete.json');
  if (fs.existsSync(cie10CompletePath)) {
    const fullCie10 = JSON.parse(
      fs.readFileSync(cie10CompletePath, 'utf8'),
    ) as Array<[string, string, string | null]>;
    const batchSize = 1000;
    for (let i = 0; i < fullCie10.length; i += batchSize) {
      const slice = fullCie10.slice(i, i + batchSize);
      await prisma.cie10Catalog.createMany({
        data: slice.map(([code, description, chapter]) => ({
          code: code.slice(0, 10),
          description: description.slice(0, 400),
          chapter: chapter ? chapter.slice(0, 10) : null,
          catalogVersion: 'CIE10-ES-OFICIAL',
          isSelectable: true,
          isActive: true,
        })),
        skipDuplicates: true,
      });
    }
  }

  for (const med of BASE_MEDICATIONS) {
    await prisma.medication.upsert({
      where: { code: med.code },
      update: {
        therapeuticClass: med.therapeuticClass,
        requiresPrescription: med.requiresPrescription ?? true,
        updatedByUserId: adminUser.id,
      },
      create: {
        code: med.code,
        genericName: med.genericName,
        commercialName: med.commercialName ?? null,
        presentation: med.presentation ?? null,
        concentration: med.concentration,
        pharmaceuticalForm: med.pharmaceuticalForm,
        administrationRoute: med.administrationRoute,
        therapeuticClass: med.therapeuticClass,
        requiresPrescription: med.requiresPrescription ?? true,
        isControlled: med.isControlled ?? false,
        isActive: true,
        createdByUserId: adminUser.id,
      },
    });
  }

  // Cargar catálogo real completo de medicamentos/productos (Excel Botica Cusco — ~1,028 ítems)
  const boticaMedsPath = path.join(__dirname, 'seed-data', 'medications-botica-cusco.json');
  if (fs.existsSync(boticaMedsPath)) {
    const boticaMeds = JSON.parse(fs.readFileSync(boticaMedsPath, 'utf8')) as Array<{
      code: string;
      genericName: string;
      commercialName: string | null;
      presentation: string | null;
      concentration: string;
      pharmaceuticalForm: string;
      administrationRoute: string;
      therapeuticClass: string | null;
      isControlled: boolean;
      requiresPrescription: boolean;
      barcode: string | null;
    }>;
    const batchSize = 250;
    for (let i = 0; i < boticaMeds.length; i += batchSize) {
      const slice = boticaMeds.slice(i, i + batchSize);
      await prisma.medication.createMany({
        data: slice.map((m) => ({
          code: m.code.slice(0, 40),
          genericName: m.genericName.slice(0, 200),
          commercialName: m.commercialName ? m.commercialName.slice(0, 200) : null,
          presentation: m.presentation ? m.presentation.slice(0, 150) : null,
          concentration: m.concentration.slice(0, 100),
          pharmaceuticalForm: m.pharmaceuticalForm.slice(0, 100),
          administrationRoute: m.administrationRoute.slice(0, 80),
          therapeuticClass: m.therapeuticClass ? m.therapeuticClass.slice(0, 120) : null,
          isControlled: Boolean(m.isControlled),
          requiresPrescription: Boolean(m.requiresPrescription),
          barcode: m.barcode ? m.barcode.slice(0, 40) : null,
          isActive: true,
          createdByUserId: adminUser.id,
        })),
        skipDuplicates: true,
      });
    }
  }

  // Mapa rápido por nombre genérico (minúsculas sin tildes) para enlazar grupos con medicamentos base
  const allMeds = await prisma.medication.findMany({
    where: { deletedAt: null },
    select: { id: true, genericName: true, concentration: true },
  });
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  for (const group of MEDICATION_GROUP_SEEDS) {
    const existingGroup = await prisma.medicationGroup.findUnique({
      where: { code: group.code },
      select: { id: true, source: true },
    });
    if (existingGroup && existingGroup.source !== 'SEED') {
      continue; // Respetar grupos editados por médicos de la clínica
    }

    const savedGroup = await prisma.medicationGroup.upsert({
      where: { code: group.code },
      update: {
        name: group.name,
        description: group.description,
        indication: group.indication,
        population: group.population,
        keywords: group.keywords,
      },
      create: {
        code: group.code,
        name: group.name,
        description: group.description,
        indication: group.indication,
        population: group.population,
        keywords: group.keywords,
        source: 'SEED',
        isClinicallyReviewed: false,
        isActive: true,
        createdByUserId: adminUser.id,
      },
    });

    const itemCount = await prisma.medicationGroupItem.count({
      where: { groupId: savedGroup.id },
    });
    if (itemCount === 0) {
      await prisma.medicationGroupItem.createMany({
        data: group.items.map((it, idx) => {
          const targetGen = norm(it.genericName);
          const targetConc = it.concentration ? norm(it.concentration) : '';
          const matched =
            allMeds.find(
              (m) =>
                norm(m.genericName) === targetGen &&
                (!targetConc || norm(m.concentration) === targetConc),
            ) ?? allMeds.find((m) => norm(m.genericName) === targetGen);
          return {
            groupId: savedGroup.id,
            genericName: it.genericName,
            concentration: it.concentration ?? null,
            pharmaceuticalForm: it.pharmaceuticalForm ?? null,
            medicationId: matched?.id ?? null,
            dose: it.dose,
            frequency: it.frequency,
            duration: it.duration,
            administrationRoute: it.administrationRoute ?? 'Oral',
            totalQuantity: it.totalQuantity,
            quantityUnit: it.quantityUnit,
            instructions: it.instructions ?? null,
            isOptional: it.isOptional ?? false,
            sortOrder: idx + 1,
          };
        }),
      });
    }
  }

  const studyIdByCode = new Map<string, string>();
  for (const st of STUDY_SEEDS) {
    const saved = await prisma.ancillaryStudy.upsert({
      where: { code: st.code },
      update: {
        name: st.name,
        ancillaryType: st.ancillaryType,
        section: st.section,
        sectionLabel: st.sectionLabel,
        specimen: st.specimen ?? null,
        preparation: st.preparation ?? null,
        requiresFasting: st.requiresFasting ?? false,
        isCommon: st.isCommon ?? false,
        keywords: st.keywords ?? [],
        sortOrder: st.sortOrder ?? 100,
      },
      create: {
        code: st.code,
        name: st.name,
        ancillaryType: st.ancillaryType,
        section: st.section,
        sectionLabel: st.sectionLabel,
        specimen: st.specimen ?? null,
        preparation: st.preparation ?? null,
        requiresFasting: st.requiresFasting ?? false,
        isCommon: st.isCommon ?? false,
        keywords: st.keywords ?? [],
        sortOrder: st.sortOrder ?? 100,
        isActive: true,
      },
    });
    studyIdByCode.set(st.code, saved.id);
  }

  for (let pIdx = 0; pIdx < PANEL_SEEDS.length; pIdx++) {
    const panel = PANEL_SEEDS[pIdx]!;
    const savedPanel = await prisma.ancillaryStudyPanel.upsert({
      where: { code: panel.code },
      update: {
        name: panel.name,
        description: panel.description ?? null,
        ancillaryType: panel.ancillaryType,
        keywords: panel.keywords ?? [],
        sortOrder: pIdx + 1,
      },
      create: {
        code: panel.code,
        name: panel.name,
        description: panel.description ?? null,
        ancillaryType: panel.ancillaryType,
        keywords: panel.keywords ?? [],
        sortOrder: pIdx + 1,
        isActive: true,
      },
    });
    for (let sIdx = 0; sIdx < panel.studyCodes.length; sIdx++) {
      const studyId = studyIdByCode.get(panel.studyCodes[sIdx]!);
      if (!studyId) continue;
      await prisma.ancillaryStudyPanelItem.upsert({
        where: { panelId_studyId: { panelId: savedPanel.id, studyId } },
        update: { sortOrder: sIdx + 1 },
        create: { panelId: savedPanel.id, studyId, sortOrder: sIdx + 1 },
      });
    }
  }

  for (const proto of CLINICAL_PROTOCOL_SEEDS) {
    const existingProto = await prisma.clinicalProtocol.findUnique({
      where: { code: proto.code },
      select: { id: true, source: true },
    });
    if (existingProto && existingProto.source !== 'SEED') {
      continue;
    }
    await prisma.clinicalProtocol.upsert({
      where: { code: proto.code },
      update: {
        name: proto.name,
        chiefComplaintText: proto.chiefComplaintText,
        keywords: proto.keywords,
        illnessDuration: proto.illnessDuration ?? null,
        anamnesis: proto.anamnesis,
        physicalExam: proto.physicalExam,
        assessment: proto.assessment,
        clinicalPlan: proto.clinicalPlan,
        recommendations: proto.recommendations,
        warningSigns: proto.warningSigns,
        nextControlDays: proto.nextControlDays ?? null,
        suggestedDiagnoses: proto.diagnoses as unknown as object,
        medicationGroupCodes: proto.medicationGroupCodes ?? [],
        studyPanelCodes: proto.studyPanelCodes ?? [],
        studyCodes: proto.studyCodes ?? [],
        updatedByUserId: adminUser.id,
      },
      create: {
        code: proto.code,
        name: proto.name,
        chiefComplaintText: proto.chiefComplaintText,
        keywords: proto.keywords,
        illnessDuration: proto.illnessDuration ?? null,
        anamnesis: proto.anamnesis,
        physicalExam: proto.physicalExam,
        assessment: proto.assessment,
        clinicalPlan: proto.clinicalPlan,
        recommendations: proto.recommendations,
        warningSigns: proto.warningSigns,
        nextControlDays: proto.nextControlDays ?? null,
        suggestedDiagnoses: proto.diagnoses as unknown as object,
        medicationGroupCodes: proto.medicationGroupCodes ?? [],
        studyPanelCodes: proto.studyPanelCodes ?? [],
        studyCodes: proto.studyCodes ?? [],
        source: 'SEED',
        isClinicallyReviewed: false,
        isActive: true,
        createdByUserId: adminUser.id,
      },
    });
  }
  // Servicios base de Laboratorio y Farmacia para cobro rápido en Caja
  const extraTariffItems = [
    {
      code: 'LAB-EXA',
      name: 'Exámenes de Laboratorio Clínico',
      serviceType: 'LABORATORY' as const,
      basePricePen: '35.00',
    },
    {
      code: 'FARM-REC',
      name: 'Medicamentos de Receta (Farmacia)',
      serviceType: 'ANCILLARY_OTHER' as const,
      basePricePen: '25.00',
    },
  ];
  for (const svc of extraTariffItems) {
    await prisma.serviceCatalog.upsert({
      where: { code: svc.code },
      update: { isActive: true, deletedAt: null },
      create: {
        code: svc.code,
        name: svc.name,
        serviceType: svc.serviceType,
        basePricePen: svc.basePricePen,
        isActive: true,
        createdByUserId: adminUser.id,
      },
    });
  }

  // Usuario de prueba para Farmacia (sin eliminar ningún usuario existente)
  const farmaciaRole = await prisma.role.findUnique({ where: { code: 'FARMACIA' } });
  if (farmaciaRole) {
    const farmaciaHash = await argon2.hash('farmacia123', {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    const farmaciaUser = await prisma.user.upsert({
      where: { username: 'farmacia.prueba' },
      update: {},
      create: {
        username: 'farmacia.prueba',
        email: 'farmacia.prueba@centromedicocusco.pe',
        firstName: 'Farmacia',
        lastName: 'Prueba',
        passwordHash: farmaciaHash,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: farmaciaUser.id, roleId: farmaciaRole.id } },
      update: {},
      create: {
        userId: farmaciaUser.id,
        roleId: farmaciaRole.id,
        assignedByUserId: adminUser.id,
      },
    });
  }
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
