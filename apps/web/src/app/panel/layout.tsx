'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import {
  canAccessPanelPath,
  findNavItemByPath,
  getAuthorizedNavGroups,
} from '@/components/layout/navigation-config';
import { QuickSearchDialog } from '@/components/layout/quick-search-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingState } from '@/components/ui/loading-state';
import { clinicalApi } from '@/lib/clinical-api';
import { cn } from '@/lib/utils';

export default function PanelLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      if (res.ok && res.data) {
        return res.data.user;
      }
      if (res.status === 401 || res.status === 403) {
        return null;
      }
      // Errores transitorios (ej. 429 rate-limit o 5xx) no deben expulsar al usuario al login
      throw new Error(res.error ?? 'Error temporal al validar la sesión');
    },
    staleTime: 60_000,
    retry: (failureCount) => failureCount < 2,
    retryDelay: 1500,
  });

  const configQuery = useQuery({
    queryKey: ['system-config'],
    enabled: Boolean(meQuery.data),
    queryFn: async () => {
      const res = await clinicalApi.getSystemConfig();
      return res.ok && res.data ? res.data : null;
    },
    staleTime: 5 * 60_000,
  });

  const user = meQuery.data ?? null;

  React.useEffect(() => {
    if (meQuery.isLoading || meQuery.isError) return;
    if (!user || user.mustChangePassword) {
      router.replace('/login');
    }
  }, [meQuery.isLoading, meQuery.isError, user, router]);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  async function handleConfirmLogout(): Promise<void> {
    setLoggingOut(true);
    await clinicalApi.logout();
    queryClient.clear();
    setLoggingOut(false);
    setLogoutConfirmOpen(false);
    router.replace('/login');
  }

  const navGroups = React.useMemo(
    () => (user ? getAuthorizedNavGroups(user.permissions) : []),
    [user],
  );
  const currentNav = findNavItemByPath(pathname, user?.permissions);
  const isAuthorizedRoute = user ? canAccessPanelPath(pathname, user.permissions) : false;
  const clinicName = configQuery.data?.clinicName || 'Centro Médico Cusco';
  const todayLabel = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden shrink-0 border-r border-[#1B466E] transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen',
          collapsed ? 'w-[76px]' : 'w-64',
        )}
      >
        <Sidebar
          clinicName={clinicName}
          pathname={pathname}
          navGroups={navGroups}
          user={user}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onRequestLogout={() => setLogoutConfirmOpen(true)}
        />
      </aside>

      {/* Mobile / Tablet Slide-Over Sidebar */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0C2947]/65 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            <Sidebar
              clinicName={clinicName}
              pathname={pathname}
              navGroups={navGroups}
              user={user}
              collapsed={false}
              onToggleCollapse={() => setMobileOpen(false)}
              onCloseMobile={() => setMobileOpen(false)}
              onRequestLogout={() => setLogoutConfirmOpen(true)}
            />
          </aside>
        </div>
      ) : null}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          clinicName={clinicName}
          currentNav={currentNav}
          todayLabel={todayLabel}
          user={user}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 md:p-6">
          {meQuery.isLoading || !user ? (
            <LoadingState />
          ) : !isAuthorizedRoute ? (
            <Card className="mx-auto mt-10 max-w-xl border-[#E2E9ED] shadow-sm">
              <CardContent className="flex flex-col items-center p-8 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EAF6F6] text-[#123D67]">
                  <ShieldAlert className="h-7 w-7" />
                </div>
                <h1 className="text-lg font-bold text-[#123D67]">
                  Acceso restringido para su perfil
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  La cuenta <span className="font-mono font-semibold">@{user.username}</span> no
                  cuenta con permisos habilitados para ingresar al módulo{' '}
                  <strong className="text-foreground">{currentNav?.label ?? pathname}</strong>. Solo
                  se muestran y habilitan las herramientas correspondientes a su rol en la clínica.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                  <Button type="button" onClick={() => router.push('/panel/dashboard')}>
                    <ArrowLeft className="h-4 w-4" />
                    Ir al Dashboard
                  </Button>
                  {user.permissions.includes('consultations.read') ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => router.push('/panel/medico')}
                    >
                      Ir a Consultorio Médico
                    </Button>
                  ) : user.permissions.includes('appointments.manage') ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => router.push('/panel/recepcion')}
                    >
                      Ir a Recepción
                    </Button>
                  ) : user.permissions.includes('ancillary_results.write') ||
                    user.permissions.includes('ancillary_orders.read') ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => router.push('/panel/laboratorio')}
                    >
                      Ir a Laboratorio / Auxiliares
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : (
            children
          )}
        </main>
      </div>

      {user ? (
        <QuickSearchDialog open={searchOpen} onOpenChange={setSearchOpen} user={user} />
      ) : null}

      <ConfirmDialog
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        title="Cerrar sesión clínica"
        description="Se revocará su sesión activa en este equipo y deberá volver a autenticarse para acceder a los registros clínicos."
        confirmLabel="Cerrar sesión"
        variant="destructive"
        loading={loggingOut}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
