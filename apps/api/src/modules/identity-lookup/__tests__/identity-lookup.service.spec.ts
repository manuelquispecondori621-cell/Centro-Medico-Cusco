import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { BiologicalSex } from '@prisma/client';
import type { ApiEnv } from '@clinica/validations';
import type { PrismaService } from '../../../core/database/prisma.service';
import {
  normalizeDniPayload,
  normalizeRucPayload,
} from '../adapters/identity-lookup.adapters';
import { IdentityLookupService } from '../identity-lookup.service';

function makeConfig(overrides: Partial<Record<keyof ApiEnv, unknown>> = {}): ConfigService<ApiEnv, true> {
  const defaults: Record<string, unknown> = {
    IDENTITY_LOOKUP_ENABLED: true,
    IDENTITY_LOOKUP_PROVIDER: 'apisnetpe',
    IDENTITY_LOOKUP_API_TOKEN: 'test-token-123',
    IDENTITY_LOOKUP_DNI_URL: '',
    IDENTITY_LOOKUP_RUC_URL: '',
    IDENTITY_LOOKUP_TIMEOUT_MS: 5000,
    ...overrides,
  };
  return {
    get: (key: string) => defaults[key],
  } as unknown as ConfigService<ApiEnv, true>;
}

describe('IdentityLookupService & Payload Normalization', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('normalizes DNI payloads from apis.net.pe and nested Factiliza formats', () => {
    const apisNet = normalizeDniPayload('44359645', {
      nombres: 'JUAN CARLOS',
      apellidoPaterno: 'QUISPE',
      apellidoMaterno: 'HUAMAN',
      fechaNacimiento: '15/04/1990',
      sexo: 'M',
    });

    expect(apisNet).toEqual({
      dni: '44359645',
      nombres: 'JUAN CARLOS',
      apellidoPaterno: 'QUISPE',
      apellidoMaterno: 'HUAMAN',
      nombreCompleto: 'JUAN CARLOS QUISPE HUAMAN',
      fechaNacimiento: '1990-04-15',
      sexo: 'MALE',
    });

    const factiliza = normalizeDniPayload('44359645', {
      success: true,
      data: {
        nombres: 'MARIA',
        apellido_paterno: 'LOPEZ',
        apellido_materno: 'DIAZ',
        sexo: 'FEMENINO',
      },
    });

    expect(factiliza?.nombreCompleto).toBe('MARIA LOPEZ DIAZ');
    expect(factiliza?.sexo).toBe('FEMALE');
  });

  it('normalizes RUC payloads with estado and condicion uppercased', () => {
    const ruc = normalizeRucPayload('20604209987', {
      razonSocial: 'CLINICA CUSCO S.A.C.',
      nombreComercial: 'CENTRO MEDICO CUSCO',
      direccion: 'AV. LA CULTURA 1234',
      ubigeo: '080101',
      departamento: 'CUSCO',
      provincia: 'CUSCO',
      distrito: 'WANCHAQ',
      estado: 'activo',
      condicion: 'habido',
    });

    expect(ruc).toEqual({
      ruc: '20604209987',
      razonSocial: 'CLINICA CUSCO S.A.C.',
      nombreComercial: 'CENTRO MEDICO CUSCO',
      direccion: 'AV. LA CULTURA 1234',
      ubigeo: '080101',
      departamento: 'CUSCO',
      provincia: 'CUSCO',
      distrito: 'WANCHAQ',
      estado: 'ACTIVO',
      condicion: 'HABIDO',
    });
  });

  it('validates DNI and RUC formats strictly', async () => {
    const prisma = {} as PrismaService;
    const service = new IdentityLookupService(prisma, makeConfig());

    await expect(service.lookupDni('1234')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.lookupRuc('30604209987')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns local_patient with existsAsPatient=true when DNI exists in patients', async () => {
    const prisma = {
      patientIdentifier: {
        findFirst: jest.fn().mockResolvedValue({
          patient: {
            id: 'pat-uuid-1',
            firstName: 'Ana',
            lastName: 'Torres',
            secondLastName: 'Vega',
            birthDate: new Date('1992-05-10T00:00:00.000Z'),
            biologicalSex: BiologicalSex.FEMALE,
          },
        }),
      },
      documentLookupCache: { findUnique: jest.fn() },
    } as unknown as PrismaService;

    const service = new IdentityLookupService(prisma, makeConfig({ IDENTITY_LOOKUP_API_TOKEN: '' }));
    const res = await service.lookupDni('44359645');

    expect(res).toEqual({
      found: true,
      source: 'local_patient',
      existsAsPatient: true,
      patientId: 'pat-uuid-1',
      data: {
        dni: '44359645',
        nombres: 'Ana',
        apellidoPaterno: 'Torres',
        apellidoMaterno: 'Vega',
        nombreCompleto: 'Ana Torres Vega',
        fechaNacimiento: '1992-05-10',
        sexo: 'FEMALE',
      },
    });
  });

  it('returns cached DNI without calling external HTTP when cache is valid', async () => {
    const future = new Date(Date.now() + 86_400_000);
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const prisma = {
      patientIdentifier: { findFirst: jest.fn().mockResolvedValue(null) },
      documentLookupCache: {
        findUnique: jest.fn().mockResolvedValue({
          expiresAt: future,
          normalizedPayload: {
            dni: '44359645',
            nombres: 'LUIS',
            apellidoPaterno: 'PEREZ',
            apellidoMaterno: 'ROJAS',
            nombreCompleto: 'LUIS PEREZ ROJAS',
            fechaNacimiento: null,
            sexo: null,
          },
        }),
      },
    } as unknown as PrismaService;

    const service = new IdentityLookupService(prisma, makeConfig());
    const res = await service.lookupDni('44359645');

    expect(res.source).toBe('cache');
    expect(res.found).toBe(true);
    expect(res.data?.nombreCompleto).toBe('LUIS PEREZ ROJAS');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls external RENIEC API on cache miss and stores normalized result in cache', async () => {
    const upsertMock = jest.fn().mockResolvedValue({});
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          nombres: 'CARLOS',
          apellidoPaterno: 'MENDOZA',
          apellidoMaterno: 'CRUZ',
        }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const prisma = {
      patientIdentifier: { findFirst: jest.fn().mockResolvedValue(null) },
      documentLookupCache: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: upsertMock,
      },
    } as unknown as PrismaService;

    const service = new IdentityLookupService(prisma, makeConfig());
    const res = await service.lookupDni('44359645');

    expect(res.source).toBe('reniec_api');
    expect(res.data?.nombreCompleto).toBe('CARLOS MENDOZA CRUZ');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).toHaveBeenCalledTimes(1);
  });

  it('throws 503 LOOKUP_NOT_CONFIGURED when token is missing and not in cache', async () => {
    const prisma = {
      patientIdentifier: { findFirst: jest.fn().mockResolvedValue(null) },
      documentLookupCache: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new IdentityLookupService(
      prisma,
      makeConfig({ IDENTITY_LOOKUP_API_TOKEN: '' }),
    );

    await expect(service.lookupDni('44359645')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.lookupRuc('20604209987')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
