import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BiologicalSex,
  DocumentLookupType,
  IdentityDocumentType,
  type Prisma,
} from '@prisma/client';
import type { ApiEnv } from '@clinica/validations';
import { PrismaService } from '../../core/database/prisma.service';
import { createIdentityLookupAdapter } from './adapters/identity-lookup.adapters';
import type {
  DniLookupResponse,
  IdentityLookupAdapter,
  IdentityLookupProviderName,
  NormalizedDniData,
  NormalizedRucData,
  RucLookupResponse,
} from './identity-lookup.types';

const DNI_REGEX = /^\d{8}$/;
const RUC_REGEX = /^(10|15|17|20)\d{9}$/;
const DNI_CACHE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 días
const RUC_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export interface IdentityLookupDiagnosticStatus {
  enabled: boolean;
  configured: boolean;
  provider: IdentityLookupProviderName;
  timeoutMs: number;
  missingVariables: string[];
}

@Injectable()
export class IdentityLookupService {
  private readonly logger = new Logger(IdentityLookupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<ApiEnv, true>,
  ) {}

  getDiagnosticStatus(): IdentityLookupDiagnosticStatus {
    const enabled = this.configService.get('IDENTITY_LOOKUP_ENABLED', { infer: true });
    const provider = this.configService.get('IDENTITY_LOOKUP_PROVIDER', { infer: true });
    const token = (this.configService.get('IDENTITY_LOOKUP_API_TOKEN', { infer: true }) ?? '').trim();
    const dniUrl = (this.configService.get('IDENTITY_LOOKUP_DNI_URL', { infer: true }) ?? '').trim();
    const rucUrl = (this.configService.get('IDENTITY_LOOKUP_RUC_URL', { infer: true }) ?? '').trim();
    const timeoutMs = this.configService.get('IDENTITY_LOOKUP_TIMEOUT_MS', { infer: true });

    const missingVariables: string[] = [];
    if (!token) {
      missingVariables.push('IDENTITY_LOOKUP_API_TOKEN');
    }
    if (provider === 'custom') {
      if (!dniUrl) missingVariables.push('IDENTITY_LOOKUP_DNI_URL');
      if (!rucUrl) missingVariables.push('IDENTITY_LOOKUP_RUC_URL');
    }

    return {
      enabled,
      configured: enabled && missingVariables.length === 0,
      provider,
      timeoutMs,
      missingVariables,
    };
  }

  protected buildAdapter(): IdentityLookupAdapter {
    const provider = this.configService.get('IDENTITY_LOOKUP_PROVIDER', { infer: true });
    const token = (this.configService.get('IDENTITY_LOOKUP_API_TOKEN', { infer: true }) ?? '').trim();
    const dniUrl = (this.configService.get('IDENTITY_LOOKUP_DNI_URL', { infer: true }) ?? '').trim();
    const rucUrl = (this.configService.get('IDENTITY_LOOKUP_RUC_URL', { infer: true }) ?? '').trim();
    const timeoutMs = this.configService.get('IDENTITY_LOOKUP_TIMEOUT_MS', { infer: true });

    return createIdentityLookupAdapter({
      provider,
      token,
      dniUrl,
      rucUrl,
      timeoutMs,
    });
  }

  async lookupDni(rawDni: string): Promise<DniLookupResponse> {
    const dni = rawDni.trim();
    if (!DNI_REGEX.test(dni)) {
      throw new BadRequestException({
        code: 'INVALID_DNI_FORMAT',
        message: 'El DNI debe contener exactamente 8 dígitos numéricos.',
      });
    }

    // 1. Buscar primero en la tabla local de pacientes
    const existingIdentifier = await this.prisma.patientIdentifier.findFirst({
      where: {
        identifierType: IdentityDocumentType.DNI,
        identifierNumber: dni,
        deletedAt: null,
        patient: { deletedAt: null },
      },
      include: {
        patient: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            secondLastName: true,
            birthDate: true,
            biologicalSex: true,
          },
        },
      },
    });

    if (existingIdentifier?.patient) {
      const p = existingIdentifier.patient;
      const fullName = [p.firstName, p.lastName, p.secondLastName].filter(Boolean).join(' ').trim();
      const sexo: 'MALE' | 'FEMALE' | null =
        p.biologicalSex === BiologicalSex.MALE
          ? 'MALE'
          : p.biologicalSex === BiologicalSex.FEMALE
            ? 'FEMALE'
            : null;
      return {
        found: true,
        source: 'local_patient',
        existsAsPatient: true,
        patientId: p.id,
        data: {
          dni,
          nombres: p.firstName,
          apellidoPaterno: p.lastName,
          apellidoMaterno: p.secondLastName ?? '',
          nombreCompleto: fullName,
          fechaNacimiento: p.birthDate ? p.birthDate.toISOString().slice(0, 10) : null,
          sexo,
        },
      };
    }

    // 2. Buscar en caché local vigente (document_lookup_cache)
    const now = new Date();
    const cached = await this.prisma.documentLookupCache.findUnique({
      where: {
        documentType_documentNumber: {
          documentType: DocumentLookupType.DNI,
          documentNumber: dni,
        },
      },
    });

    if (cached && cached.expiresAt > now) {
      return {
        found: true,
        source: 'cache',
        existsAsPatient: false,
        patientId: null,
        data: cached.normalizedPayload as unknown as NormalizedDniData,
      };
    }

    // 3. Verificar configuración de API externa
    const status = this.getDiagnosticStatus();
    if (!status.configured) {
      throw new ServiceUnavailableException({
        code: 'LOOKUP_NOT_CONFIGURED',
        message: 'Consulta RENIEC pendiente de configuración; ingrese los datos manualmente',
      });
    }

    // 4. Consultar proveedor externo
    const adapter = this.buildAdapter();
    let result;
    try {
      result = await adapter.lookupDni(dni);
    } catch (error) {
      this.logger.warn(
        `Error consultando DNI ${dni} en ${adapter.providerName}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadGatewayException({
        code: 'LOOKUP_PROVIDER_ERROR',
        message:
          'No se pudo consultar RENIEC en este momento (timeout o red). Puede ingresar los datos manualmente.',
      });
    }

    if (!result.found || !result.normalized) {
      return {
        found: false,
        source: 'reniec_api',
        existsAsPatient: false,
        patientId: null,
        data: null,
      };
    }

    // 5. Guardar en caché local (90 días)
    const expiresAt = new Date(now.getTime() + DNI_CACHE_TTL_MS);
    await this.prisma.documentLookupCache.upsert({
      where: {
        documentType_documentNumber: {
          documentType: DocumentLookupType.DNI,
          documentNumber: dni,
        },
      },
      update: {
        rawPayload: result.raw as Prisma.InputJsonValue,
        normalizedPayload: result.normalized as unknown as Prisma.InputJsonValue,
        provider: adapter.providerName,
        fetchedAt: now,
        expiresAt,
      },
      create: {
        documentType: DocumentLookupType.DNI,
        documentNumber: dni,
        rawPayload: result.raw as Prisma.InputJsonValue,
        normalizedPayload: result.normalized as unknown as Prisma.InputJsonValue,
        provider: adapter.providerName,
        fetchedAt: now,
        expiresAt,
      },
    });

    return {
      found: true,
      source: 'reniec_api',
      existsAsPatient: false,
      patientId: null,
      data: result.normalized,
    };
  }

  async lookupRuc(rawRuc: string): Promise<RucLookupResponse> {
    const ruc = rawRuc.trim();
    if (!RUC_REGEX.test(ruc)) {
      throw new BadRequestException({
        code: 'INVALID_RUC_FORMAT',
        message: 'El RUC debe contener 11 dígitos numéricos e iniciar con 10, 15, 17 o 20.',
      });
    }

    // 1. Caché local vigente
    const now = new Date();
    const cached = await this.prisma.documentLookupCache.findUnique({
      where: {
        documentType_documentNumber: {
          documentType: DocumentLookupType.RUC,
          documentNumber: ruc,
        },
      },
    });

    if (cached && cached.expiresAt > now) {
      return {
        found: true,
        source: 'cache',
        data: cached.normalizedPayload as unknown as NormalizedRucData,
      };
    }

    // 2. Verificar configuración
    const status = this.getDiagnosticStatus();
    if (!status.configured) {
      throw new ServiceUnavailableException({
        code: 'LOOKUP_NOT_CONFIGURED',
        message: 'Consulta SUNAT pendiente de configuración; ingrese los datos manualmente',
      });
    }

    // 3. Consultar proveedor externo
    const adapter = this.buildAdapter();
    let result;
    try {
      result = await adapter.lookupRuc(ruc);
    } catch (error) {
      this.logger.warn(
        `Error consultando RUC ${ruc} en ${adapter.providerName}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadGatewayException({
        code: 'LOOKUP_PROVIDER_ERROR',
        message:
          'No se pudo consultar SUNAT en este momento (timeout o red). Puede ingresar los datos manualmente.',
      });
    }

    if (!result.found || !result.normalized) {
      return {
        found: false,
        source: 'sunat_api',
        data: null,
      };
    }

    // 4. Guardar en caché local (7 días)
    const expiresAt = new Date(now.getTime() + RUC_CACHE_TTL_MS);
    await this.prisma.documentLookupCache.upsert({
      where: {
        documentType_documentNumber: {
          documentType: DocumentLookupType.RUC,
          documentNumber: ruc,
        },
      },
      update: {
        rawPayload: result.raw as Prisma.InputJsonValue,
        normalizedPayload: result.normalized as unknown as Prisma.InputJsonValue,
        provider: adapter.providerName,
        fetchedAt: now,
        expiresAt,
      },
      create: {
        documentType: DocumentLookupType.RUC,
        documentNumber: ruc,
        rawPayload: result.raw as Prisma.InputJsonValue,
        normalizedPayload: result.normalized as unknown as Prisma.InputJsonValue,
        provider: adapter.providerName,
        fetchedAt: now,
        expiresAt,
      },
    });

    return {
      found: true,
      source: 'sunat_api',
      data: result.normalized,
    };
  }
}
