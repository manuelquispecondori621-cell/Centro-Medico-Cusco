import { Injectable } from '@nestjs/common';
import { AuditOutcome } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { ClinicTaglineVariant, UpdateSystemConfigDto } from './dto/system-config.dto';

const CONFIG_KEYS = [
  'clinic_name',
  'clinic_subtitle',
  'clinic_tagline_variant',
  'clinic_established_label',
  'clinic_ruc',
  'clinic_address',
  'clinic_phone',
  'clinic_whatsapp',
  'clinic_email',
  'clinic_bank_accounts',
  'clinic_receipt_footer',
  'receipt_series_nota_venta',
  'receipt_series_boleta',
  'receipt_series_factura',
  'regional_timezone',
  'regional_currency',
  'regional_locale',
  'schema_version',
] as const;

export interface SystemConfigResponse {
  clinicName: string;
  clinicSubtitle: string;
  clinicTaglineVariant: ClinicTaglineVariant;
  clinicEstablishedLabel: string;
  clinicRuc: string | null;
  clinicAddress: string | null;
  clinicPhone: string | null;
  clinicWhatsapp: string | null;
  clinicEmail: string | null;
  clinicBankAccounts: string | null;
  clinicReceiptFooter: string | null;
  receiptSeriesNotaVenta: string;
  receiptSeriesBoleta: string;
  receiptSeriesFactura: string;
  regionalTimezone: string;
  regionalCurrency: string;
  regionalLocale: string;
  schemaVersion: string;
  updatedAt: string | null;
}

function parseTaglineVariant(raw: string | undefined): ClinicTaglineVariant {
  if (raw === 'health' || raw === 'custom' || raw === 'tagline') {
    return raw;
  }
  return 'tagline';
}

@Injectable()
export class SystemConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getConfig(): Promise<SystemConfigResponse> {
    const rows = await this.prisma.systemMetadata.findMany({
      where: { key: { in: [...CONFIG_KEYS] } },
    });
    const map = new Map(rows.map((r) => [r.key, r]));
    const latestUpdate = rows.reduce<Date | null>(
      (acc, r) => (!acc || r.updatedAt > acc ? r.updatedAt : acc),
      null,
    );

    return {
      clinicName: map.get('clinic_name')?.value || 'Centro Médico Cusco',
      clinicSubtitle:
        map.get('clinic_subtitle')?.value ?? 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.',
      clinicTaglineVariant: parseTaglineVariant(map.get('clinic_tagline_variant')?.value),
      clinicEstablishedLabel: map.get('clinic_established_label')?.value ?? 'DESDE 2026',
      clinicRuc: map.get('clinic_ruc')?.value || null,
      clinicAddress: map.get('clinic_address')?.value || null,
      clinicPhone: map.get('clinic_phone')?.value || null,
      clinicWhatsapp: map.get('clinic_whatsapp')?.value || null,
      clinicEmail: map.get('clinic_email')?.value || null,
      clinicBankAccounts: map.get('clinic_bank_accounts')?.value || null,
      clinicReceiptFooter:
        map.get('clinic_receipt_footer')?.value ||
        'Documento interno de control de caja. Solicite su canje por comprobante electrónico si lo requiere.',
      receiptSeriesNotaVenta: map.get('receipt_series_nota_venta')?.value || 'NV01',
      receiptSeriesBoleta: map.get('receipt_series_boleta')?.value || 'B001',
      receiptSeriesFactura: map.get('receipt_series_factura')?.value || 'F001',
      regionalTimezone: map.get('regional_timezone')?.value ?? 'America/Lima',
      regionalCurrency: map.get('regional_currency')?.value ?? 'PEN',
      regionalLocale: map.get('regional_locale')?.value ?? 'es-PE',
      schemaVersion: map.get('schema_version')?.value ?? 'unknown',
      updatedAt: latestUpdate ? latestUpdate.toISOString() : null,
    };
  }

  async updateConfig(
    dto: UpdateSystemConfigDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ): Promise<SystemConfigResponse> {
    const previous = await this.getConfig();

    const entries: Array<{ key: string; value: string; description: string }> = [
      {
        key: 'clinic_name',
        value: dto.clinicName.trim(),
        description: 'Razón social o nombre comercial de la clínica',
      },
      {
        key: 'clinic_subtitle',
        value: (dto.clinicSubtitle ?? '').trim(),
        description: 'Lema o subtítulo institucional mostrado en panel y documentos',
      },
      {
        key: 'clinic_tagline_variant',
        value: dto.clinicTaglineVariant ?? previous.clinicTaglineVariant,
        description: 'Variante tipográfica secundaria del logotipo (tagline, health o custom)',
      },
      {
        key: 'clinic_established_label',
        value: (dto.clinicEstablishedLabel ?? previous.clinicEstablishedLabel).trim(),
        description: 'Etiqueta de año de fundación (ej. DESDE 2026)',
      },
      {
        key: 'clinic_ruc',
        value: (dto.clinicRuc ?? '').trim(),
        description: 'RUC institucional (SUNAT Perú)',
      },
      {
        key: 'clinic_address',
        value: (dto.clinicAddress ?? '').trim(),
        description: 'Dirección física de la sede clínica',
      },
      {
        key: 'clinic_phone',
        value: (dto.clinicPhone ?? '').trim(),
        description: 'Teléfono de central y admisión',
      },
      {
        key: 'clinic_whatsapp',
        value: (dto.clinicWhatsapp ?? '').trim(),
        description: 'Número de WhatsApp institucional para citas e informes',
      },
      {
        key: 'clinic_email',
        value: (dto.clinicEmail ?? '').trim(),
        description: 'Correo electrónico institucional de contacto',
      },
      {
        key: 'clinic_bank_accounts',
        value: (dto.clinicBankAccounts ?? previous.clinicBankAccounts ?? '').trim(),
        description: 'Cuentas bancarias (BCP, CCI, Yape/Plin) impresas al pie de comprobantes',
      },
      {
        key: 'clinic_receipt_footer',
        value: (dto.clinicReceiptFooter ?? previous.clinicReceiptFooter ?? '').trim(),
        description: 'Política o aviso legal impreso al pie de comprobantes de caja',
      },
      {
        key: 'receipt_series_nota_venta',
        value: (dto.receiptSeriesNotaVenta ?? previous.receiptSeriesNotaVenta).trim().toUpperCase() || 'NV01',
        description: 'Serie interna para Nota de Venta',
      },
      {
        key: 'receipt_series_boleta',
        value: (dto.receiptSeriesBoleta ?? previous.receiptSeriesBoleta).trim().toUpperCase() || 'B001',
        description: 'Serie interna para Boleta de Venta',
      },
      {
        key: 'receipt_series_factura',
        value: (dto.receiptSeriesFactura ?? previous.receiptSeriesFactura).trim().toUpperCase() || 'F001',
        description: 'Serie interna para Factura',
      },
    ];

    await this.prisma.$transaction(
      entries.map((item) =>
        this.prisma.systemMetadata.upsert({
          where: { key: item.key },
          update: { value: item.value, description: item.description },
          create: item,
        }),
      ),
    );

    const updated = await this.getConfig();

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'SYSTEM_CONFIG_UPDATED',
      entityName: 'system_metadata',
      entityId: 'clinic_identity',
      outcome: AuditOutcome.SUCCESS,
      request,
      previousValues: {
        clinicName: previous.clinicName,
        clinicTaglineVariant: previous.clinicTaglineVariant,
        clinicRuc: previous.clinicRuc,
        clinicAddress: previous.clinicAddress,
        clinicPhone: previous.clinicPhone,
        clinicWhatsapp: previous.clinicWhatsapp,
        clinicEmail: previous.clinicEmail,
      },
      newValues: {
        clinicName: updated.clinicName,
        clinicTaglineVariant: updated.clinicTaglineVariant,
        clinicRuc: updated.clinicRuc,
        clinicAddress: updated.clinicAddress,
        clinicPhone: updated.clinicPhone,
        clinicWhatsapp: updated.clinicWhatsapp,
        clinicEmail: updated.clinicEmail,
      },
    });

    return updated;
  }
}
