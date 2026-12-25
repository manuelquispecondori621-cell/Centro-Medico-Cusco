import type {
  AdapterDniResult,
  AdapterRucResult,
  IdentityLookupAdapter,
  IdentityLookupAdapterConfig,
  NormalizedDniData,
  NormalizedRucData,
} from '../identity-lookup.types';

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

function pickNullableString(obj: Record<string, unknown>, keys: string[]): string | null {
  const val = pickString(obj, keys);
  return val.length > 0 ? val : null;
}

function normalizeSex(raw: string | null): 'MALE' | 'FEMALE' | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (upper === 'M' || upper === 'MASCULINO' || upper === 'MALE' || upper === '1') {
    return 'MALE';
  }
  if (upper === 'F' || upper === 'FEMENINO' || upper === 'FEMALE' || upper === '2') {
    return 'FEMALE';
  }
  return null;
}

function normalizeBirthDate(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  return null;
}

function unwrapDataObject(payload: Record<string, unknown>): Record<string, unknown> {
  if (
    payload['data'] &&
    typeof payload['data'] === 'object' &&
    !Array.isArray(payload['data'])
  ) {
    return payload['data'] as Record<string, unknown>;
  }
  return payload;
}

export function normalizeDniPayload(
  dni: string,
  rawPayload: Record<string, unknown>,
): NormalizedDniData | null {
  const src = unwrapDataObject(rawPayload);
  const nombres = pickString(src, ['nombres', 'first_name', 'firstName', 'nombre']);
  const apellidoPaterno = pickString(src, [
    'apellidoPaterno',
    'apellido_paterno',
    'first_last_name',
    'lastName',
  ]);
  const apellidoMaterno = pickString(src, [
    'apellidoMaterno',
    'apellido_materno',
    'second_last_name',
    'secondLastName',
  ]);

  let nombreCompleto = pickString(src, [
    'nombreCompleto',
    'nombre_completo',
    'full_name',
    'fullName',
  ]);

  if (!nombreCompleto) {
    nombreCompleto = [nombres, apellidoPaterno, apellidoMaterno].filter(Boolean).join(' ').trim();
  }

  if (!nombres && !apellidoPaterno && !nombreCompleto) {
    return null;
  }

  const fechaNacimiento = normalizeBirthDate(
    pickNullableString(src, ['fechaNacimiento', 'fecha_nacimiento', 'birthDate', 'birth_date']),
  );
  const sexo = normalizeSex(pickNullableString(src, ['sexo', 'genero', 'gender', 'sex']));

  return {
    dni,
    nombres,
    apellidoPaterno,
    apellidoMaterno,
    nombreCompleto,
    fechaNacimiento,
    sexo,
  };
}

export function normalizeRucPayload(
  ruc: string,
  rawPayload: Record<string, unknown>,
): NormalizedRucData | null {
  const src = unwrapDataObject(rawPayload);
  const razonSocial = pickString(src, [
    'razonSocial',
    'razon_social',
    'nombre',
    'nombre_o_razon_social',
    'legalName',
  ]);
  if (!razonSocial) {
    return null;
  }

  const direccion = pickString(src, [
    'direccion',
    'direccion_completa',
    'domicilio_fiscal',
    'address',
  ]);
  const nombreComercial = pickNullableString(src, ['nombreComercial', 'nombre_comercial']);
  const ubigeo = pickNullableString(src, ['ubigeo', 'codigo_ubigeo']);
  const departamento = pickNullableString(src, ['departamento']);
  const provincia = pickNullableString(src, ['provincia']);
  const distrito = pickNullableString(src, ['distrito']);
  const estado = pickString(src, ['estado', 'estado_del_contribuyente']) || 'ACTIVO';
  const condicion = pickString(src, ['condicion', 'condicion_de_domicilio']) || 'HABIDO';

  return {
    ruc,
    razonSocial,
    nombreComercial,
    direccion,
    ubigeo,
    departamento,
    provincia,
    distrito,
    estado: estado.toUpperCase(),
    condicion: condicion.toUpperCase(),
  };
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; ok: boolean; body: Record<string, unknown> }> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text.trim().length > 0) {
    try {
      const json = JSON.parse(text) as unknown;
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        parsed = json as Record<string, unknown>;
      } else {
        parsed = { raw: json };
      }
    } catch {
      parsed = { rawText: text };
    }
  }
  return { status: response.status, ok: response.ok, body: parsed };
}

/**
 * Adaptador para api.apis.net.pe v2 y Decolecta (mismo contrato REST).
 */
export class ApisNetPeAdapter implements IdentityLookupAdapter {
  readonly providerName: string;

  constructor(private readonly config: IdentityLookupAdapterConfig) {
    this.providerName = config.provider;
  }

  private getBaseUrl(): string {
    return this.config.provider === 'decolecta'
      ? 'https://api.decolecta.com/v1'
      : 'https://api.apis.net.pe/v2';
  }

  async lookupDni(dni: string): Promise<AdapterDniResult> {
    const url =
      this.config.provider === 'decolecta'
        ? `${this.getBaseUrl()}/reniec/dni?numero=${encodeURIComponent(dni)}`
        : `${this.getBaseUrl()}/reniec/dni?numero=${encodeURIComponent(dni)}`;

    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.token}`,
        },
      },
      this.config.timeoutMs,
    );

    if (res.status === 404 || res.status === 422) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde ${this.providerName}`);
    }

    const normalized = normalizeDniPayload(dni, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }

  async lookupRuc(ruc: string): Promise<AdapterRucResult> {
    const url =
      this.config.provider === 'decolecta'
        ? `${this.getBaseUrl()}/sunat/ruc/full?numero=${encodeURIComponent(ruc)}`
        : `${this.getBaseUrl()}/sunat/ruc/full?numero=${encodeURIComponent(ruc)}`;

    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.token}`,
        },
      },
      this.config.timeoutMs,
    );

    if (res.status === 404 || res.status === 422) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde ${this.providerName}`);
    }

    const normalized = normalizeRucPayload(ruc, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }
}

/**
 * Adaptador para Factiliza (https://api.factiliza.com/v1/dni/info/:dni y /ruc/info/:ruc).
 */
export class FactilizaAdapter implements IdentityLookupAdapter {
  readonly providerName = 'factiliza';

  constructor(private readonly config: IdentityLookupAdapterConfig) {}

  async lookupDni(dni: string): Promise<AdapterDniResult> {
    const url = `https://api.factiliza.com/v1/dni/info/${encodeURIComponent(dni)}`;
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.token}`,
        },
      },
      this.config.timeoutMs,
    );

    if (res.status === 404 || res.body['success'] === false) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde factiliza`);
    }
    const normalized = normalizeDniPayload(dni, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }

  async lookupRuc(ruc: string): Promise<AdapterRucResult> {
    const url = `https://api.factiliza.com/v1/ruc/info/${encodeURIComponent(ruc)}`;
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.config.token}`,
        },
      },
      this.config.timeoutMs,
    );

    if (res.status === 404 || res.body['success'] === false) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde factiliza`);
    }
    const normalized = normalizeRucPayload(ruc, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }
}

/**
 * Adaptador para ApisPeru (https://dniruc.apisperu.com/api/v1/dni/:dni?token=...).
 */
export class ApisPeruAdapter implements IdentityLookupAdapter {
  readonly providerName = 'apisperu';

  constructor(private readonly config: IdentityLookupAdapterConfig) {}

  async lookupDni(dni: string): Promise<AdapterDniResult> {
    const url = `https://dniruc.apisperu.com/api/v1/dni/${encodeURIComponent(dni)}?token=${encodeURIComponent(this.config.token)}`;
    const res = await fetchJsonWithTimeout(
      url,
      { method: 'GET', headers: { Accept: 'application/json' } },
      this.config.timeoutMs,
    );
    if (res.status === 404 || res.body['success'] === false) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde apisperu`);
    }
    const normalized = normalizeDniPayload(dni, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }

  async lookupRuc(ruc: string): Promise<AdapterRucResult> {
    const url = `https://dniruc.apisperu.com/api/v1/ruc/${encodeURIComponent(ruc)}?token=${encodeURIComponent(this.config.token)}`;
    const res = await fetchJsonWithTimeout(
      url,
      { method: 'GET', headers: { Accept: 'application/json' } },
      this.config.timeoutMs,
    );
    if (res.status === 404 || res.body['success'] === false) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde apisperu`);
    }
    const normalized = normalizeRucPayload(ruc, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }
}

/**
 * Adaptador para Migo.pe (POST https://api.migo.pe/api/v1/dni y /ruc).
 */
export class MigoAdapter implements IdentityLookupAdapter {
  readonly providerName = 'migo';

  constructor(private readonly config: IdentityLookupAdapterConfig) {}

  async lookupDni(dni: string): Promise<AdapterDniResult> {
    const res = await fetchJsonWithTimeout(
      'https://api.migo.pe/api/v1/dni',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: this.config.token, dni }),
      },
      this.config.timeoutMs,
    );
    if (res.status === 404 || res.body['success'] === false) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde migo`);
    }
    const normalized = normalizeDniPayload(dni, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }

  async lookupRuc(ruc: string): Promise<AdapterRucResult> {
    const res = await fetchJsonWithTimeout(
      'https://api.migo.pe/api/v1/ruc',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token: this.config.token, ruc }),
      },
      this.config.timeoutMs,
    );
    if (res.status === 404 || res.body['success'] === false) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde migo`);
    }
    const normalized = normalizeRucPayload(ruc, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }
}

/**
 * Adaptador genérico configurable mediante IDENTITY_LOOKUP_DNI_URL y IDENTITY_LOOKUP_RUC_URL
 * (soporta placeholder {numero}).
 */
export class CustomIdentityLookupAdapter implements IdentityLookupAdapter {
  readonly providerName = 'custom';

  constructor(private readonly config: IdentityLookupAdapterConfig) {}

  async lookupDni(dni: string): Promise<AdapterDniResult> {
    const template = this.config.dniUrl?.trim();
    if (!template) {
      throw new Error('IDENTITY_LOOKUP_DNI_URL no configurada para proveedor custom');
    }
    const url = template.replace(/\{numero\}/g, encodeURIComponent(dni));
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(this.config.token ? { Authorization: `Bearer ${this.config.token}` } : {}),
        },
      },
      this.config.timeoutMs,
    );
    if (res.status === 404) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde proveedor custom DNI`);
    }
    const normalized = normalizeDniPayload(dni, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }

  async lookupRuc(ruc: string): Promise<AdapterRucResult> {
    const template = this.config.rucUrl?.trim();
    if (!template) {
      throw new Error('IDENTITY_LOOKUP_RUC_URL no configurada para proveedor custom');
    }
    const url = template.replace(/\{numero\}/g, encodeURIComponent(ruc));
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(this.config.token ? { Authorization: `Bearer ${this.config.token}` } : {}),
        },
      },
      this.config.timeoutMs,
    );
    if (res.status === 404) {
      return { found: false, raw: res.body, normalized: null };
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} desde proveedor custom RUC`);
    }
    const normalized = normalizeRucPayload(ruc, res.body);
    return { found: Boolean(normalized), raw: res.body, normalized };
  }
}

export function createIdentityLookupAdapter(
  config: IdentityLookupAdapterConfig,
): IdentityLookupAdapter {
  switch (config.provider) {
    case 'factiliza':
      return new FactilizaAdapter(config);
    case 'apisperu':
      return new ApisPeruAdapter(config);
    case 'migo':
      return new MigoAdapter(config);
    case 'custom':
      return new CustomIdentityLookupAdapter(config);
    case 'decolecta':
    case 'apisnetpe':
    default:
      return new ApisNetPeAdapter(config);
  }
}
