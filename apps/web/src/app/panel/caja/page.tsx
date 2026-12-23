'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, ReceiptText, Scale } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
  type CashRegisterItem,
  type DoctorRecord,
  type DoctorSettlementItem,
  type FinancialObligationItem,
  type PatientRecord,
  type PaymentMethodItem,
  type PaymentRecordItem,
  type TariffServiceItem,
  clinicalApi,
} from '@/lib/clinical-api';
import { CashShiftCard } from './components/CashShiftCard';
import { CheckoutWorkspace } from './components/CheckoutWorkspace';
import { FinancialReportsTab } from './components/FinancialReportsTab';
import { TariffAndSettlementsTab } from './components/TariffAndSettlementsTab';

type ActiveTab = 'checkout' | 'reports' | 'tariff';

function CashPageContent(): React.JSX.Element {
  const searchParams = useSearchParams();
  const initialLookupCode = searchParams.get('code') ?? '';
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });
  const perms = meQuery.data?.permissions ?? [];
  const canManagePayments = perms.includes('payments.manage');
  const canManageSettlements = perms.includes('settlements.manage');

  const [activeTab, setActiveTab] = React.useState<ActiveTab>('checkout');
  const [error, setError] = React.useState<string | null>(null);

  const [registers, setRegisters] = React.useState<CashRegisterItem[]>([]);
  const [paymentMethods, setPaymentMethods] = React.useState<PaymentMethodItem[]>([]);
  const [tariff, setTariff] = React.useState<TariffServiceItem[]>([]);
  const [patients, setPatients] = React.useState<PatientRecord[]>([]);
  const [doctors, setDoctors] = React.useState<DoctorRecord[]>([]);
  const [obligations, setObligations] = React.useState<FinancialObligationItem[]>([]);
  const [payments, setPayments] = React.useState<PaymentRecordItem[]>([]);
  const [settlements, setSettlements] = React.useState<DoctorSettlementItem[]>([]);

  const loadAll = React.useCallback(async () => {
    const [regRes, pmRes, tarRes, patRes, docRes, oblRes, payRes, setRes] = await Promise.all([
      clinicalApi.listCashRegisters(),
      clinicalApi.listPaymentMethods(),
      clinicalApi.listTariff(),
      clinicalApi.listPatients(new URLSearchParams()),
      clinicalApi.listDoctors(),
      clinicalApi.listObligations(),
      clinicalApi.listPayments(),
      clinicalApi.listDoctorSettlements(),
    ]);

    if (!regRes.ok) {
      setError(regRes.error ?? 'No se pudo cargar el módulo de caja.');
      return;
    }
    setError(null);
    if (regRes.data) setRegisters(regRes.data.items);
    if (pmRes.ok && pmRes.data) setPaymentMethods(pmRes.data.items);
    if (tarRes.ok && tarRes.data) setTariff(tarRes.data.items);
    if (patRes.ok && patRes.data) setPatients(patRes.data.items);
    if (docRes.ok && docRes.data) setDoctors(docRes.data.items);
    if (oblRes.ok && oblRes.data) setObligations(oblRes.data.items);
    if (payRes.ok && payRes.data) setPayments(payRes.data.items);
    if (setRes.ok && setRes.data) setSettlements(setRes.data.items);
  }, []);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadAll();
    })();
    return () => {
      active = false;
    };
  }, [loadAll]);

  const activeClosureId = registers.find((r) => r.activeClosure)?.activeClosure?.id ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operación Financiera (PEN)"
        title="Caja"
        description="Apertura y cierre inmutable de caja, cobros completos/parciales/combinados (Efectivo, Yape, Plin, POS, Transferencia), devoluciones, tarifario y liquidación médica."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/panel/reportes">
              <BarChart3 className="h-4 w-4" />
              Ir a Reportes con Gráficos
            </Link>
          </Button>
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <CashShiftCard registers={registers} onRefresh={loadAll} />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={activeTab === 'checkout' ? 'default' : 'outline'}
          onClick={() => setActiveTab('checkout')}
        >
          <ReceiptText className="mr-1.5 h-4 w-4" />
          Cobros, Ventas y Devoluciones
        </Button>
        <Button
          type="button"
          variant={activeTab === 'reports' ? 'default' : 'outline'}
          onClick={() => setActiveTab('reports')}
        >
          <BarChart3 className="mr-1.5 h-4 w-4" />
          Reportes Financieros (8)
        </Button>
        <Button
          type="button"
          variant={activeTab === 'tariff' ? 'default' : 'outline'}
          onClick={() => setActiveTab('tariff')}
        >
          <Scale className="mr-1.5 h-4 w-4" />
          {canManageSettlements ? 'Tarifario y Liquidaciones' : 'Tarifario Clínico'}
        </Button>
      </div>

      {activeTab === 'checkout' ? (
        <CheckoutWorkspace
          initialLookupCode={initialLookupCode}
          activeClosureId={activeClosureId}
          paymentMethods={paymentMethods}
          tariff={tariff}
          patients={patients}
          doctors={doctors}
          obligations={obligations}
          payments={payments}
          onRefresh={loadAll}
        />
      ) : null}

      {activeTab === 'reports' ? <FinancialReportsTab doctors={doctors} /> : null}

      {activeTab === 'tariff' ? (
        <TariffAndSettlementsTab
          tariff={tariff}
          doctors={doctors}
          settlements={settlements}
          canManagePayments={canManagePayments}
          canManageSettlements={canManageSettlements}
          onRefresh={loadAll}
        />
      ) : null}
    </div>
  );
}

export default function CashPage(): React.JSX.Element {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <CashPageContent />
    </React.Suspense>
  );
}
