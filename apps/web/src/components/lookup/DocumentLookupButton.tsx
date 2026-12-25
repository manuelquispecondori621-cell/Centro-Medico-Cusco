'use client';

import * as React from 'react';
import { Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  type DniLookupResult,
  type RucLookupResult,
  clinicalApi,
} from '@/lib/clinical-api';

interface BaseProps {
  value: string;
  disabled?: boolean;
  label?: string;
  className?: string;
  onStatusMessage?: (msg: { variant: 'info' | 'success' | 'warning'; text: string } | null) => void;
}

interface DniProps extends BaseProps {
  mode: 'DNI';
  onResult: (result: DniLookupResult) => void;
}

interface RucProps extends BaseProps {
  mode: 'RUC';
  onResult: (result: RucLookupResult) => void;
}

export type DocumentLookupButtonProps = DniProps | RucProps;

export function DocumentLookupButton(props: DocumentLookupButtonProps): React.JSX.Element {
  const { mode, value, disabled, label, className, onStatusMessage } = props;
  const [loading, setLoading] = React.useState(false);

  const expectedLength = mode === 'DNI' ? 8 : 11;
  const cleanValue = value.trim();
  const isValidLength =
    mode === 'DNI'
      ? /^\d{8}$/.test(cleanValue)
      : /^(10|15|17|20)\d{9}$/.test(cleanValue);

  async function handleLookup(): Promise<void> {
    if (!isValidLength) {
      onStatusMessage?.({
        variant: 'warning',
        text:
          mode === 'DNI'
            ? 'Ingrese exactamente 8 dígitos numéricos para consultar RENIEC.'
            : 'Ingrese un RUC válido de 11 dígitos (inicia con 10, 15, 17 o 20) para consultar SUNAT.',
      });
      return;
    }

    setLoading(true);
    onStatusMessage?.(null);

    try {
      if (mode === 'DNI') {
        const res = await clinicalApi.lookupDni(cleanValue);
        setLoading(false);
        if (!res.ok || !res.data) {
          onStatusMessage?.({
            variant: 'warning',
            text:
              res.error ??
              'Consulta RENIEC no disponible en este momento; puede ingresar los datos manualmente.',
          });
          return;
        }
        props.onResult(res.data);
        if (!res.data.found) {
          onStatusMessage?.({
            variant: 'warning',
            text: `No se encontraron registros para el DNI ${cleanValue}. Complete los datos manualmente.`,
          });
        } else if (res.data.existsAsPatient) {
          onStatusMessage?.({
            variant: 'warning',
            text: `Este DNI ya está registrado como paciente (${res.data.data?.nombreCompleto ?? cleanValue}).`,
          });
        } else {
          onStatusMessage?.({
            variant: 'success',
            text:
              res.data.source === 'cache'
                ? 'Datos recuperados de caché RENIEC local.'
                : 'Datos autocompletados desde RENIEC.',
          });
        }
      } else {
        const res = await clinicalApi.lookupRuc(cleanValue);
        setLoading(false);
        if (!res.ok || !res.data) {
          onStatusMessage?.({
            variant: 'warning',
            text:
              res.error ??
              'Consulta SUNAT no disponible en este momento; puede ingresar los datos manualmente.',
          });
          return;
        }
        props.onResult(res.data);
        if (!res.data.found) {
          onStatusMessage?.({
            variant: 'warning',
            text: `No se encontraron registros para el RUC ${cleanValue}. Complete los datos manualmente.`,
          });
        } else {
          onStatusMessage?.({
            variant: 'success',
            text:
              res.data.source === 'cache'
                ? 'Datos recuperados de caché SUNAT local.'
                : 'Datos fiscales autocompletados desde SUNAT.',
          });
        }
      }
    } catch {
      setLoading(false);
      onStatusMessage?.({
        variant: 'warning',
        text: `Error de conexión al consultar ${mode === 'DNI' ? 'RENIEC' : 'SUNAT'}. Ingrese los datos manualmente.`,
      });
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || loading || cleanValue.length < expectedLength}
      onClick={() => void handleLookup()}
      title={mode === 'DNI' ? 'Buscar DNI en RENIEC' : 'Buscar RUC en SUNAT'}
      className={className}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Search className="h-3.5 w-3.5" />
      )}
      <span>{label ?? (mode === 'DNI' ? 'Buscar RENIEC' : 'Buscar SUNAT')}</span>
    </Button>
  );
}
