'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, LogOut, X } from 'lucide-react';
import { BrandLogo, BrandSymbol } from '@/components/brand';
import type { NavGroupConfig } from '@/components/layout/navigation-config';
import { Button } from '@/components/ui/button';
import type { AuthUserProfile } from '@/lib/clinical-api';
import { cn } from '@/lib/utils';

export interface SidebarProps {
  clinicName: string;
  pathname: string;
  navGroups: NavGroupConfig[];
  user: AuthUserProfile | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onCloseMobile?: () => void;
  onRequestLogout: () => void;
}

export function Sidebar({
  clinicName,
  pathname,
  navGroups,
  user,
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  onRequestLogout,
}: SidebarProps): React.JSX.Element {
  return (
    <div className="flex h-full flex-col bg-[#0C2947] text-[#F5F7F8]">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-[#1B466E] px-3.5">
        <Link
          href="/panel/dashboard"
          onClick={onCloseMobile}
          className="flex min-w-0 items-center overflow-hidden"
        >
          {collapsed ? (
            <BrandSymbol size={36} theme="dark" title={clinicName} />
          ) : (
            <BrandLogo orientation="compact" theme="dark" clinicName={clinicName} symbolSize={38} />
          )}
        </Link>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden rounded-lg p-1.5 text-[#9AB3C6] transition-colors hover:bg-[#123D67] hover:text-white lg:inline-flex"
          aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#9AB3C6] transition-colors hover:bg-[#123D67] hover:text-white lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Grouped RBAC Navigation */}
      <nav
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
        aria-label="Navegación clínica por roles"
      >
        {navGroups.map((group) => (
          <div key={group.id} className="space-y-1">
            {!collapsed ? (
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7DA4BE]">
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  onClick={onCloseMobile}
                  className={cn(
                    'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#123D67] text-white shadow-sm ring-1 ring-[#239E9C]/40'
                      : 'text-[#C7DAE6] hover:bg-[#123D67]/70 hover:text-white',
                    collapsed ? 'justify-center px-2' : '',
                  )}
                >
                  {isActive ? (
                    <span
                      className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#239E9C]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      isActive ? 'text-[#66C6C2]' : 'text-[#8BB0C8] group-hover:text-[#66C6C2]',
                    )}
                  />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar User Footer */}
      {user ? (
        <div className="border-t border-[#1B466E] p-3">
          {!collapsed ? (
            <div className="mb-2.5 rounded-lg border border-[#1B466E] bg-[#0A223B] p-2.5">
              <p className="truncate text-xs font-semibold text-white">
                {user.firstName} {user.lastName}
              </p>
              <p className="truncate text-[11px] text-[#9AB3C6]">@{user.username}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {user.roles.map((r) => (
                  <span
                    key={r}
                    className="rounded border border-[#D9B96C]/30 bg-[#123D67] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#E6C878]"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRequestLogout}
            className={cn(
              'w-full text-[#C7DAE6] hover:bg-[#123D67] hover:text-white',
              collapsed ? 'justify-center px-0' : 'justify-start',
            )}
          >
            <LogOut className="h-4 w-4 shrink-0 text-[#66C6C2]" />
            {!collapsed ? <span>Cerrar sesión</span> : null}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
