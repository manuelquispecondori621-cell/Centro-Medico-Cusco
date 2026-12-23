import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditOutcome,
  DoctorAvailabilityMode,
  Prisma,
  ProfessionalLicenseType,
  UserStatus,
} from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PasswordHasherService } from '../auth/password-hasher.service';
import type {
  CreateDoctorDto,
  QueryDoctorsDto,
  UpdateDoctorDto,
  UpdateDoctorSpecialtiesDto,
  UpdateDoctorStatusDto,
} from './dto/doctors.dto';

const DOCTOR_INCLUDE = {
  user: {
    select: {
      id: true,
      username: true,
      email: true,
      firstName: true,
      lastName: true,
      secondLastName: true,
      phone: true,
      status: true,
    },
  },
  doctorSpecialties: {
    where: { isActive: true, specialty: { deletedAt: null } },
    include: {
      specialty: {
        select: { id: true, code: true, name: true, isActive: true },
      },
    },
  },
} satisfies Prisma.DoctorInclude;

type DoctorWithDetails = Prisma.DoctorGetPayload<{ include: typeof DOCTOR_INCLUDE }>;

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly auditService: AuditService,
  ) {}

  private serializeDoctor(doctor: DoctorWithDetails) {
    const fullName = [doctor.user.firstName, doctor.user.lastName, doctor.user.secondLastName]
      .filter(Boolean)
      .join(' ');

    return {
      id: doctor.id,
      userId: doctor.userId,
      shortCode: doctor.shortCode,
      cmpNumber: doctor.cmpNumber,
      rneNumber: doctor.rneNumber,
      professionalLicenseType: doctor.professionalLicenseType,
      availabilityMode: doctor.availabilityMode,
      defaultSlotDurationMin: doctor.defaultSlotDurationMin,
      signatureFileId: doctor.signatureFileId,
      signatureText: doctor.signatureText,
      isActive: doctor.isActive,
      fullName,
      firstName: doctor.user.firstName,
      lastName: doctor.user.lastName,
      secondLastName: doctor.user.secondLastName,
      contact: {
        email: doctor.user.email,
        phone: doctor.user.phone,
      },
      accountStatus: doctor.user.status,
      specialties: doctor.doctorSpecialties.map((ds) => ({
        specialtyId: ds.specialtyId,
        code: ds.specialty.code,
        name: ds.specialty.name,
        isSpecialtyActive: ds.specialty.isActive,
        specialtyRegistryCode: ds.specialtyRegistryCode,
        isPrimary: ds.isPrimary,
      })),
      createdAt: doctor.createdAt,
      updatedAt: doctor.updatedAt,
    };
  }

  async list(query: QueryDoctorsDto) {
    const search = query.q?.trim();
    const where: Prisma.DoctorWhereInput = {
      deletedAt: null,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.specialtyId
        ? {
            doctorSpecialties: {
              some: { specialtyId: query.specialtyId, isActive: true },
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { shortCode: { contains: search, mode: 'insensitive' } },
              { cmpNumber: { contains: search, mode: 'insensitive' } },
              { rneNumber: { contains: search, mode: 'insensitive' } },
              { user: { firstName: { contains: search, mode: 'insensitive' } } },
              { user: { lastName: { contains: search, mode: 'insensitive' } } },
              { user: { secondLastName: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.doctor.findMany({
        where,
        include: DOCTOR_INCLUDE,
        orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.doctor.count({ where }),
    ]);

    return {
      items: items.map((d) => this.serializeDoctor(d)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
      },
    };
  }

  async getById(id: string) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, deletedAt: null },
      include: DOCTOR_INCLUDE,
    });
    if (!doctor) {
      throw new NotFoundException('Médico no encontrado');
    }
    return this.serializeDoctor(doctor);
  }

  async create(dto: CreateDoctorDto, actor: AuthenticatedPrincipal, request: Request) {
    const shortCode = dto.shortCode.trim().toUpperCase();
    const cmpNumber = dto.cmpNumber.trim().toUpperCase();

    const dupDoctor = await this.prisma.doctor.findFirst({
      where: { OR: [{ shortCode }, { cmpNumber }] },
      select: { shortCode: true, cmpNumber: true },
    });
    if (dupDoctor) {
      throw new ConflictException({
        error: 'DUPLICATE_DOCTOR_CODE',
        message:
          dupDoctor.shortCode === shortCode
            ? `El código corto '${shortCode}' ya está asignado a otro médico`
            : `El número CMP '${cmpNumber}' ya está registrado`,
      });
    }

    const specialtyInputs = dto.specialties ?? [];
    const uniqueSpecialtyIds = Array.from(new Set(specialtyInputs.map((s) => s.specialtyId)));
    if (uniqueSpecialtyIds.length !== specialtyInputs.length) {
      throw new BadRequestException('No se pueden repetir especialidades en la misma solicitud');
    }
    if (specialtyInputs.filter((s) => s.isPrimary).length > 1) {
      throw new BadRequestException('Solo puede marcar una especialidad como principal');
    }

    if (uniqueSpecialtyIds.length > 0) {
      const activeSpecialties = await this.prisma.specialty.findMany({
        where: { id: { in: uniqueSpecialtyIds }, isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (activeSpecialties.length !== uniqueSpecialtyIds.length) {
        throw new BadRequestException(
          'Una o más especialidades seleccionadas no existen o están inactivas',
        );
      }
    }

    let resolvedUserId = dto.userId;
    if (resolvedUserId) {
      const existingUser = await this.prisma.user.findFirst({
        where: { id: resolvedUserId, deletedAt: null },
        include: { doctorProfile: { select: { id: true } } },
      });
      if (!existingUser) {
        throw new NotFoundException('Usuario vinculado no encontrado');
      }
      if (existingUser.doctorProfile) {
        throw new ConflictException('El usuario seleccionado ya tiene un perfil médico asociado');
      }
    } else {
      if (
        !dto.username ||
        !dto.temporaryPassword ||
        !dto.firstName ||
        !dto.lastName ||
        !dto.email
      ) {
        throw new BadRequestException(
          'Debe indicar userId o completar username, temporaryPassword, firstName, lastName y email para crear la cuenta del médico',
        );
      }

      const dupUser = await this.prisma.user.findFirst({
        where: {
          OR: [{ username: dto.username.trim() }, { email: dto.email.trim().toLowerCase() }],
        },
        select: { id: true },
      });
      if (dupUser) {
        throw new ConflictException('Ya existe un usuario con ese nombre de usuario o correo');
      }
    }

    const passwordHash =
      !resolvedUserId && dto.temporaryPassword
        ? await this.passwordHasher.hash(dto.temporaryPassword)
        : null;

    const medicoRole = await this.prisma.role.findUnique({
      where: { code: 'MEDICO' },
      select: { id: true },
    });

    const createdDoctor = await this.prisma.$transaction(async (tx) => {
      if (!resolvedUserId) {
        const newUser = await tx.user.create({
          data: {
            username: dto.username!.trim(),
            email: dto.email!.trim().toLowerCase(),
            passwordHash: passwordHash!,
            firstName: dto.firstName!.trim(),
            lastName: dto.lastName!.trim(),
            secondLastName: dto.secondLastName?.trim() ?? null,
            phone: dto.phone?.trim() ?? null,
            status: UserStatus.PENDING_PASSWORD_CHANGE,
            mustChangePassword: true,
            createdByUserId: actor.userId,
          },
        });
        resolvedUserId = newUser.id;
      }

      if (medicoRole) {
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: resolvedUserId, roleId: medicoRole.id } },
          update: { revokedAt: null },
          create: {
            userId: resolvedUserId,
            roleId: medicoRole.id,
            assignedByUserId: actor.userId,
          },
        });
      }

      const doctor = await tx.doctor.create({
        data: {
          userId: resolvedUserId,
          shortCode,
          cmpNumber,
          rneNumber: dto.rneNumber?.trim() ?? null,
          professionalLicenseType: dto.professionalLicenseType ?? ProfessionalLicenseType.CMP,
          availabilityMode: dto.availabilityMode ?? DoctorAvailabilityMode.FIXED,
          defaultSlotDurationMin: dto.defaultSlotDurationMin ?? 20,
          signatureText: dto.signatureText?.trim() ?? null,
          isActive: true,
          createdByUserId: actor.userId,
        },
      });

      const hasPrimary = specialtyInputs.some((s) => s.isPrimary);
      for (let idx = 0; idx < specialtyInputs.length; idx += 1) {
        const spec = specialtyInputs[idx]!;
        await tx.doctorSpecialty.create({
          data: {
            doctorId: doctor.id,
            specialtyId: spec.specialtyId,
            specialtyRegistryCode: spec.specialtyRegistryCode?.trim() ?? null,
            isPrimary: spec.isPrimary ?? (!hasPrimary && idx === 0),
            isActive: true,
            createdByUserId: actor.userId,
          },
        });
      }

      return tx.doctor.findUniqueOrThrow({
        where: { id: doctor.id },
        include: DOCTOR_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCTOR_CREATED',
      entityName: 'doctors',
      entityId: createdDoctor.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        shortCode: createdDoctor.shortCode,
        cmpNumber: createdDoctor.cmpNumber,
        rneNumber: createdDoctor.rneNumber,
        specialtyIds: uniqueSpecialtyIds,
      },
    });

    return this.serializeDoctor(createdDoctor);
  }

  async update(id: string, dto: UpdateDoctorDto, actor: AuthenticatedPrincipal, request: Request) {
    const existing = await this.prisma.doctor.findFirst({
      where: { id, deletedAt: null },
      include: DOCTOR_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Médico no encontrado');
    }

    const nextShortCode = dto.shortCode?.trim().toUpperCase();
    const nextCmp = dto.cmpNumber?.trim().toUpperCase();

    if (nextShortCode || nextCmp) {
      const dup = await this.prisma.doctor.findFirst({
        where: {
          id: { not: id },
          OR: [
            ...(nextShortCode ? [{ shortCode: nextShortCode }] : []),
            ...(nextCmp ? [{ cmpNumber: nextCmp }] : []),
          ],
        },
        select: { shortCode: true, cmpNumber: true },
      });
      if (dup) {
        throw new ConflictException({
          error: 'DUPLICATE_DOCTOR_CODE',
          message: 'El código corto o número CMP ya pertenece a otro médico',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        dto.firstName !== undefined ||
        dto.lastName !== undefined ||
        dto.secondLastName !== undefined ||
        dto.email !== undefined ||
        dto.phone !== undefined
      ) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
            ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
            ...(dto.secondLastName !== undefined
              ? { secondLastName: dto.secondLastName.trim() }
              : {}),
            ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
            ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
            updatedByUserId: actor.userId,
          },
        });
      }

      return tx.doctor.update({
        where: { id },
        data: {
          ...(nextShortCode !== undefined ? { shortCode: nextShortCode } : {}),
          ...(nextCmp !== undefined ? { cmpNumber: nextCmp } : {}),
          ...(dto.rneNumber !== undefined ? { rneNumber: dto.rneNumber.trim() } : {}),
          ...(dto.professionalLicenseType !== undefined
            ? { professionalLicenseType: dto.professionalLicenseType }
            : {}),
          ...(dto.availabilityMode !== undefined
            ? { availabilityMode: dto.availabilityMode }
            : {}),
          ...(dto.defaultSlotDurationMin !== undefined
            ? { defaultSlotDurationMin: dto.defaultSlotDurationMin }
            : {}),
          ...(dto.signatureText !== undefined ? { signatureText: dto.signatureText.trim() } : {}),
          updatedByUserId: actor.userId,
        },
        include: DOCTOR_INCLUDE,
      });
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCTOR_UPDATED',
      entityName: 'doctors',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: {
        shortCode: existing.shortCode,
        cmpNumber: existing.cmpNumber,
        rneNumber: existing.rneNumber,
      },
      newValues: {
        shortCode: updated.shortCode,
        cmpNumber: updated.cmpNumber,
        rneNumber: updated.rneNumber,
      },
    });

    return this.serializeDoctor(updated);
  }

  async updateSpecialties(
    id: string,
    dto: UpdateDoctorSpecialtiesDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const doctor = await this.prisma.doctor.findFirst({
      where: { id, deletedAt: null },
      include: { doctorSpecialties: { where: { isActive: true } } },
    });
    if (!doctor) {
      throw new NotFoundException('Médico no encontrado');
    }

    const nextIds = Array.from(new Set(dto.specialties.map((s) => s.specialtyId)));
    if (nextIds.length !== dto.specialties.length) {
      throw new BadRequestException('No se pueden repetir especialidades');
    }
    if (dto.specialties.filter((s) => s.isPrimary).length > 1) {
      throw new BadRequestException('Solo una especialidad puede ser principal');
    }

    if (nextIds.length > 0) {
      const validSpecs = await this.prisma.specialty.findMany({
        where: { id: { in: nextIds }, isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (validSpecs.length !== nextIds.length) {
        throw new ConflictException(
          'Una o más especialidades seleccionadas no existen o están inactivas',
        );
      }
    }

    const removedSpecIds = doctor.doctorSpecialties
      .map((ds) => ds.specialtyId)
      .filter((specId) => !nextIds.includes(specId));

    if (removedSpecIds.length > 0) {
      const activeSchedules = await this.prisma.doctorSchedule.count({
        where: {
          doctorId: id,
          specialtyId: { in: removedSpecIds },
          isActive: true,
        },
      });
      if (activeSchedules > 0) {
        throw new ConflictException({
          error: 'ACTIVE_SCHEDULES_DEPENDENCY',
          message:
            'No se puede retirar una especialidad mientras el médico tenga horarios activos en ella',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (removedSpecIds.length > 0) {
        await tx.doctorSpecialty.updateMany({
          where: { doctorId: id, specialtyId: { in: removedSpecIds } },
          data: { isActive: false, isPrimary: false },
        });
      }

      const hasPrimary = dto.specialties.some((s) => s.isPrimary);
      for (let i = 0; i < dto.specialties.length; i += 1) {
        const spec = dto.specialties[i]!;
        await tx.doctorSpecialty.upsert({
          where: { doctorId_specialtyId: { doctorId: id, specialtyId: spec.specialtyId } },
          update: {
            isActive: true,
            specialtyRegistryCode: spec.specialtyRegistryCode?.trim() ?? null,
            isPrimary: spec.isPrimary ?? (!hasPrimary && i === 0),
          },
          create: {
            doctorId: id,
            specialtyId: spec.specialtyId,
            specialtyRegistryCode: spec.specialtyRegistryCode?.trim() ?? null,
            isPrimary: spec.isPrimary ?? (!hasPrimary && i === 0),
            isActive: true,
            createdByUserId: actor.userId,
          },
        });
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCTOR_SPECIALTIES_UPDATED',
      entityName: 'doctors',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { specialtyIds: doctor.doctorSpecialties.map((s) => s.specialtyId) },
      newValues: { specialtyIds: nextIds },
    });

    return this.getById(id);
  }

  async updateStatus(
    id: string,
    dto: UpdateDoctorStatusDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const existing = await this.prisma.doctor.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException('Médico no encontrado');
    }

    if (!dto.isActive) {
      const activeSchedules = await this.prisma.doctorSchedule.count({
        where: { doctorId: id, isActive: true },
      });
      if (activeSchedules > 0) {
        throw new ConflictException({
          error: 'ACTIVE_SCHEDULES_DEPENDENCY',
          message: `No se puede desactivar el médico porque mantiene ${activeSchedules} horario(s) activo(s)`,
        });
      }
    }

    const updated = await this.prisma.doctor.update({
      where: { id },
      data: {
        isActive: dto.isActive,
        updatedByUserId: actor.userId,
      },
      include: DOCTOR_INCLUDE,
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'DOCTOR_STATUS_CHANGED',
      entityName: 'doctors',
      entityId: id,
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: { isActive: existing.isActive },
      newValues: { isActive: updated.isActive },
    });

    return this.serializeDoctor(updated);
  }
}
