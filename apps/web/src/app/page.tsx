import Link from 'next/link';
import type * as React from 'react';
import { Database, HardDrive, Layers, LogIn, Server, ShieldCheck } from 'lucide-react';
import { SYSTEM_CURRENCY, SYSTEM_LOCALE, SYSTEM_TIMEZONE } from '@clinica/shared';
import { BrandLogo } from '@/components/brand';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function HomePage(): React.JSX.Element {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-6 py-10">
      <header className="overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-card)]">
        <div className="flex h-1.5 w-full">
          <div className="h-full w-3/5 bg-[#123D67]" />
          <div className="h-full w-[28%] bg-[#239E9C]" />
          <div className="h-full w-[12%] bg-[#D9B96C]" />
        </div>
        <div className="flex flex-col gap-5 p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BrandLogo
              orientation="horizontal"
              theme="light"
              secondaryVariant="tagline"
              symbolSize={64}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Red Local (LAN)</Badge>
              <Badge variant="outline">
                {SYSTEM_LOCALE} · {SYSTEM_TIMEZONE} · {SYSTEM_CURRENCY}
              </Badge>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <h1 className="font-brand text-2xl font-bold tracking-tight text-[#123D67] sm:text-3xl">
              Centro Médico Cusco — Sistema Integral de Gestión — Clínica Ambulatoria
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Plataforma clínica on-premise para admisión, agenda sin doble reserva, consultorio e
              historia clínica electrónica, recetas PDF, laboratorio e imágenes sobre almacenamiento
              privado y caja en Soles (PEN).
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button asChild className="bg-[#123D67] text-white hover:bg-[#245B85]">
              <Link href="/login">
                <LogIn className="h-4 w-4" />
                Iniciar Sesión
              </Link>
            </Button>
            <Button
              variant="outline"
              asChild
              className="border-[#CFDbe2] text-[#123D67] hover:border-[#239E9C] hover:bg-[#EAF6F6]"
            >
              <Link href="/panel/dashboard">Ir al Panel Clínico</Link>
            </Button>
          </div>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2" aria-label="Capas de la arquitectura base">
        <Card className="border-t-2 border-t-[#123D67]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-[#239E9C]" />
                Frontend Web
              </CardTitle>
              <Badge variant="success">Operativo</Badge>
            </div>
            <CardDescription>Next.js App Router + Tailwind CSS + shadcn/ui</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Capa de presentación desacoplada sin acceso directo a PostgreSQL ni a buckets privados
            de MinIO. Consume únicamente contratos HTTP del backend.
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-[#239E9C]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Server className="h-5 w-5 text-[#123D67]" />
                Backend Modular
              </CardTitle>
              <Badge variant="success">Operativo</Badge>
            </div>
            <CardDescription>NestJS + TypeScript estricto + Zod</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Núcleo de monolito modular con prefijo <code>/api/v1</code>, trazabilidad mediante{' '}
            <code>x-request-id</code> y endpoints de salud <code>/health/live</code> y{' '}
            <code>/health/ready</code>.
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-[#245B85]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5 text-[#123D67]" />
                Base de Datos Relacional
              </CardTitle>
              <Badge variant="outline">PostgreSQL 16 + Prisma</Badge>
            </div>
            <CardDescription>Persistencia mediante volumen Docker dedicado</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Configurado exclusivamente sobre PostgreSQL con zona horaria{' '}
            <code>{SYSTEM_TIMEZONE}</code> y esquema centralizado en{' '}
            <code>prisma/schema.prisma</code>.
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-[#D9B96C]">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-[#239E9C]" />
                Almacenamiento Privado
              </CardTitle>
              <Badge variant="outline">MinIO S3 Local</Badge>
            </div>
            <CardDescription>Buckets estrictamente privados sin exposición pública</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Almacenamiento de documentos clínicos y adjuntos en red local con política anónima
            deshabilitada y acceso mediado exclusivamente por el backend.
          </CardContent>
        </Card>
      </section>

      <footer className="flex items-center gap-2.5 rounded-xl border border-border bg-white px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#239E9C]" />
        <span>
          Centro Médico Cusco · Arquitectura on-premise en red local (LAN) sin dependencia de
          servicios cloud ni fuentes externas.
        </span>
      </footer>
    </main>
  );
}
