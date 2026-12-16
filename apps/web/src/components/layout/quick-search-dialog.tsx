'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Stethoscope, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { type AuthUserProfile, clinicalApi } from '@/lib/clinical-api';
import { canAccessPanelPath, getAuthorizedNavItems } from './navigation-config';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AuthUserProfile;
}

function norm(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function QuickSearchDialog({ open, onOpenChange, user }: Props): React.JSX.Element {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const debouncedQuery = useDebouncedValue(query, 250);
  const trimmed = query.trim();
  const debouncedTrimmed = debouncedQuery.trim();

  const canReadPatients = user.permissions.includes('patients.read');
  const canAccessPatients = canAccessPanelPath('/panel/pacientes', user.permissions);
  const canManageDoctors = user.permissions.includes('doctors.manage');
  const canReadHce = user.permissions.includes('consultations.read');
  const canSearchPatients = canReadPatients && (canReadHce || canAccessPatients);

  const authorizedScreens = React.useMemo(() => {
    const allowed = getAuthorizedNavItems(user.permissions);
    if (!trimmed) return allowed.slice(0, 8);
    const q = norm(trimmed);
    return allowed.filter(
      (item) =>
        norm(item.label).includes(q) ||
        norm(item.group).includes(q) ||
        item.keywords.some((k) => norm(k).includes(q)),
    );
  }, [trimmed, user.permissions]);

  const { data: patients = [] } = useQuery({
    queryKey: ['quick-search', 'patients', debouncedTrimmed],
    placeholderData: keepPreviousData,
    enabled: open && canSearchPatients && debouncedTrimmed.length >= 2,
    queryFn: async () => {
      const res = await clinicalApi.listPatients(
        new URLSearchParams({ q: debouncedTrimmed, page: '1', pageSize: '5' }),
      );
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const { data: doctors = [] } = useQuery({
    queryKey: ['quick-search', 'doctors', debouncedTrimmed],
    placeholderData: keepPreviousData,
    enabled: open && canManageDoctors && debouncedTrimmed.length >= 2,
    queryFn: async () => {
      const res = await clinicalApi.listDoctors(new URLSearchParams({ q: debouncedTrimmed }));
      return res.ok && res.data ? res.data.items.slice(0, 5) : [];
    },
  });

  function navigateTo(href: string): void {
    onOpenChange(false);
    setQuery('');
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        <DialogHeader className="border-b border-border px-4 py-3">
          <DialogTitle className="text-sm font-semibold">Búsqueda rápida clínica</DialogTitle>
          <DialogDescription className="text-xs">
            Navegue a cualquier módulo autorizado o busque pacientes y médicos en PostgreSQL.
          </DialogDescription>
        </DialogHeader>

        <div className="border-b border-border px-4 py-2.5">
          <SearchInput
            autoFocus
            value={query}
            onChange={setQuery}
            loading={trimmed !== debouncedTrimmed}
            placeholder="Escriba nombre de módulo, paciente (DNI o apellido) o médico..."
          />
        </div>

        <div className="max-h-96 space-y-4 overflow-y-auto p-4">
          {/* Módulos */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Pantallas y Módulos
            </p>
            {authorizedScreens.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">Sin módulos coincidentes.</p>
            ) : (
              <div className="space-y-1">
                {authorizedScreens.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => navigateTo(item.href)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-primary" />
                        <span className="font-medium text-foreground">{item.label}</span>
                        <span className="text-xs text-muted-foreground">· {item.group}</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pacientes en vivo */}
          {debouncedTrimmed.length >= 2 && canSearchPatients ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Pacientes en PostgreSQL
              </p>
              {patients.length === 0 ? (
                <p className="py-1 text-xs text-muted-foreground">
                  Sin pacientes para &quot;{trimmed}&quot;.
                </p>
              ) : (
                <div className="space-y-1">
                  {patients.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        navigateTo(
                          canReadHce
                            ? `/panel/historia-clinica?patientId=${p.id}`
                            : `/panel/pacientes`,
                        )
                      }
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                    >
                      <span className="flex items-center gap-2.5">
                        <User className="h-4 w-4 text-teal-600" />
                        <span className="font-medium">{p.fullName}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {p.medicalRecordNumber}
                        </Badge>
                      </span>
                      <span className="text-xs text-primary">
                        {canReadHce ? 'Ver HCE' : 'Ir a Pacientes'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* Médicos en vivo */}
          {trimmed.length >= 2 && canManageDoctors && doctors.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Staff Médico
              </p>
              <div className="space-y-1">
                {doctors.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => navigateTo('/panel/medicos')}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                  >
                    <span className="flex items-center gap-2.5">
                      <Stethoscope className="h-4 w-4 text-primary" />
                      <span className="font-medium">{d.fullName}</span>
                      <Badge variant="secondary" className="text-[10px]">
                        CMP {d.cmpNumber}
                      </Badge>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
