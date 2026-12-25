export type IdentityLookupProviderName =
  | 'apisnetpe'
  | 'decolecta'
  | 'factiliza'
  | 'apisperu'
  | 'migo'
  | 'custom';

export interface NormalizedDniData {
  dni: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  nombreCompleto: string;
  fechaNacimiento: string | null;
  sexo: 'MALE' | 'FEMALE' | null;
}

export interface NormalizedRucData {
  ruc: string;
  razonSocial: string;
  nombreComercial: string | null;
  direccion: string;
  ubigeo: string | null;
  departamento: string | null;
  provincia: string | null;
  distrito: string | null;
  estado: string;
  condicion: string;
}

export interface DniLookupResponse {
  found: boolean;
  source: 'local_patient' | 'cache' | 'reniec_api';
  existsAsPatient: boolean;
  patientId: string | null;
  data: NormalizedDniData | null;
}

export interface RucLookupResponse {
  found: boolean;
  source: 'cache' | 'sunat_api';
  data: NormalizedRucData | null;
}

export interface AdapterDniResult {
  found: boolean;
  raw: Record<string, unknown>;
  normalized: NormalizedDniData | null;
}

export interface AdapterRucResult {
  found: boolean;
  raw: Record<string, unknown>;
  normalized: NormalizedRucData | null;
}

export interface IdentityLookupAdapterConfig {
  provider: IdentityLookupProviderName;
  token: string;
  dniUrl?: string;
  rucUrl?: string;
  timeoutMs: number;
}

export interface IdentityLookupAdapter {
  readonly providerName: string;
  lookupDni(dni: string): Promise<AdapterDniResult>;
  lookupRuc(ruc: string): Promise<AdapterRucResult>;
}
