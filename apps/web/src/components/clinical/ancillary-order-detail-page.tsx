'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { clinicalApi } from '@/lib/clinical-api';
import { OrderDetailWorkspace } from '@/app/panel/auxiliares/components/OrderDetailWorkspace';

interface Props {
  domain: 'LABORATORIO' | 'IMAGENES';
}

export function AncillaryOrderDetailPage({ domain }: Props): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const orderId = typeof params?.id === 'string' ? params.id : '';
  const queryClient = useQueryClient();
  const isLab = domain === 'LABORATORIO';
  const backHref = isLab ? '/panel/laboratorio' : '/panel/imagenes';
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });

  const orderQuery = useQuery({
    queryKey: ['ancillary', 'order', orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const res = await clinicalApi.getAncillaryOrder(orderId);
      if (!res.ok || !res.data) {
        throw new Error(res.error ?? 'No se pudo cargar el detalle de la orden');
      }
      return res.data;
    },
  });

  const perms = meQuery.data?.permissions ?? [];
  const canChangeStatus =
    perms.includes('ancillary_orders.manage') || perms.includes('ancillary_results.write');
  const canWriteResults =
    perms.includes('ancillary_results.write') || perms.includes('ancillary_results.validate');
  const canValidate = perms.includes('ancillary_results.validate');
  const canManageDocs = perms.includes('documents.manage');

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={isLab ? 'Laboratorio Clínico' : 'Diagnóstico por Imágenes'}
        title={
          orderQuery.data
            ? `Orden ${orderQuery.data.orderNumber} · ${orderQuery.data.patient.fullName}`
            : 'Detalle de Orden'
        }
        description="Revise los exámenes solicitados y suba directamente el archivo de resultados del equipo."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={backHref}>
                <ArrowLeft className="h-4 w-4" />
                Volver a {isLab ? 'Laboratorio' : 'Imágenes'}
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void orderQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </Button>
          </div>
        }
      />

      {errorMsg ? <Alert variant="error">{errorMsg}</Alert> : null}
      {orderQuery.error ? (
        <Alert variant="error">
          {orderQuery.error instanceof Error ? orderQuery.error.message : 'Error cargando orden'}
        </Alert>
      ) : null}

      {orderQuery.isLoading ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Cargando orden...
        </div>
      ) : orderQuery.data ? (
        <OrderDetailWorkspace
          key={orderQuery.data.id}
          order={orderQuery.data}
          canChangeStatus={canChangeStatus}
          canWriteResults={canWriteResults}
          canValidate={canValidate}
          canManageDocuments={canManageDocs}
          onUpdated={(updated) => {
            queryClient.setQueryData(['ancillary', 'order', orderId], updated);
            void queryClient.invalidateQueries({ queryKey: ['ancillary'] });
            void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          }}
          onOpenDocument={async (docId) => {
            setErrorMsg(null);
            const res = await clinicalApi.downloadDocument(docId);
            if (!res.ok || !res.data) {
              setErrorMsg(res.error ?? 'No se pudo descargar el documento.');
              return;
            }
            const url = URL.createObjectURL(res.data);
            window.open(url, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
          }}
        />
      ) : null}
    </div>
  );
}
