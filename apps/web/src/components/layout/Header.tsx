'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BellRing, Menu, Search, Settings } from 'lucide-react';
import { BrandSymbol } from '@/components/brand';
import type { NavItemConfig } from '@/components/layout/navigation-config';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { type AuthUserProfile, clinicalApi } from '@/lib/clinical-api';

export interface HeaderProps {
  clinicName: string;
  currentNav?: NavItemConfig;
  todayLabel: string;
  user: AuthUserProfile | null;
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
}

export function Header({
  clinicName,
  currentNav,
  todayLabel,
  user,
  onOpenMobileMenu,
  onOpenSearch,
}: HeaderProps): React.JSX.Element {
  const canCharge = Boolean(
    user?.permissions?.includes('payments.manage') ||
      user?.permissions?.includes('cash.open_close'),
  );

  const readyToChargeQuery = useQuery({
    queryKey: ['cash', 'ready-to-charge-header'],
    enabled: canCharge,
    queryFn: async () => {
      const res = await clinicalApi.listReadyToCharge();
      return res.ok && res.data ? res.data.items : [];
    },
    refetchInterval: 8_000,
  });

  const readyItems = readyToChargeQuery.data ?? [];
  const firstReadyCode = readyItems[0]?.appointmentCode ?? '';

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-white/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/90 md:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="lg:hidden"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menú de navegación"
        >
          <Menu className="h-4 w-4" />
        </Button>

        <div className="flex min-w-0 items-center gap-2.5">
          <span className="lg:hidden">
            <BrandSymbol size={26} theme="color" title={clinicName} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="hidden font-medium text-[#239E9C] sm:inline">{clinicName}</span>
              <span className="hidden sm:inline">/</span>
              <span className="hidden md:inline">{currentNav?.group ?? 'Panel Clínico'}</span>
              <span className="hidden md:inline">/</span>
              <span className="truncate font-semibold text-[#123D67]">
                {currentNav?.label ?? 'Inicio'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {canCharge && readyItems.length > 0 ? (
          <Link
            href={
              firstReadyCode
                ? `/panel/caja?code=${encodeURIComponent(firstReadyCode)}`
                : '/panel/caja'
            }
            className="inline-flex h-9 animate-pulse items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3 text-xs font-bold text-amber-950 shadow-sm transition-colors hover:bg-amber-200"
            title="Pacientes con consulta finalizada o receta lista para cobrar en Caja"
          >
            <BellRing className="h-3.5 w-3.5 text-amber-700" />
            <span>
              Cobrar ({readyItems.length}): {readyItems[0]?.patientFullName}
            </span>
          </Link>
        ) : null}

        {user ? (
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-9 items-center gap-2 rounded-lg border border-input bg-[#F5F7F8] px-3 text-xs text-muted-foreground transition-colors hover:border-[#239E9C] hover:bg-[#EAF6F6] hover:text-[#123D67]"
            aria-label="Búsqueda rápida"
          >
            <Search className="h-3.5 w-3.5 text-[#239E9C]" />
            <span className="hidden sm:inline">Búsqueda rápida...</span>
            <kbd className="hidden rounded border border-border bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground md:inline">
              Ctrl+K
            </kbd>
          </button>
        ) : null}

        <Badge
          variant="outline"
          className="hidden border-[#E2E9ED] bg-[#F5F7F8] capitalize text-[#245B85] md:inline-flex"
        >
          {todayLabel}
        </Badge>

        {user ? (
          <Link
            href="/panel/configuracion"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-white px-2.5 text-xs font-medium text-foreground transition-colors hover:border-[#239E9C]/60 hover:bg-[#EAF6F6]/60"
            title="Configuración y cuenta"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#123D67] text-[11px] font-bold text-white">
              {user.firstName.slice(0, 1)}
              {user.lastName.slice(0, 1)}
            </span>
            <span className="hidden max-w-[120px] truncate xl:inline">{user.firstName}</span>
            <Settings className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
