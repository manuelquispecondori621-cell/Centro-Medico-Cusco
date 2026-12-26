import type { Metadata } from 'next';
import type * as React from 'react';
import { SYSTEM_LOCALE } from '@clinica/shared';
import { QueryProvider } from '@/components/providers/query-provider';
import { FloatingSupportWidget } from '@/components/support/FloatingSupportWidget';
import './globals.css';

export const metadata: Metadata = {
  title: 'Centro Médico Cusco — Plataforma Integral de Gestión Clínica',
  description:
    'Plataforma integral de gestión médica de Centro Médico Cusco: admisión, agenda, historia clínica electrónica, recetas, laboratorio, imágenes, caja y reportes.',
  icons: {
    icon: '/brand/favicon.svg',
    shortcut: '/brand/favicon.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang={SYSTEM_LOCALE}>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <QueryProvider>
          {children}
          <FloatingSupportWidget />
        </QueryProvider>
      </body>
    </html>
  );
}
