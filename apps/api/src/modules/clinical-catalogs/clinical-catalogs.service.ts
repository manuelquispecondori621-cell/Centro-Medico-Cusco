import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditOutcome, Prisma } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  Cie10ImportItemDto,
  QueryCie10Dto,
  QueryMedicationsDto,
  UpsertMedicationDto,
} from './dto/clinical-catalogs.dto';
import {
  buildCie10TemplateWorkbook,
  buildMedicationsTemplateWorkbook,
  type CatalogImportRowError,
  parseCie10WorkbookOrCsv,
  type ParsedCie10Row,
  parseMedicationsWorkbook,
} from './excel-catalog.util';

@Injectable()
export class ClinicalCatalogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ==================== CIE-10 ====================

  async searchCie10(query: QueryCie10Dto) {
    const search = query.q?.trim();
    const onlySelectable = query.onlySelectable !== false;
    const chapter = query.chapter?.trim().toUpperCase() || null;

    let items;
    if (search) {
      const normalized = search
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const tokens = normalized.split(/\s+/).filter((t) => t.length > 0);
      const codePattern = `%${normalized}%`;
      const descConditions = tokens.map(
        (token) =>
          Prisma.sql`translate(lower("description"), 'áéíóúü', 'aeiouu') LIKE ${`%${token}%`}`,
      );
      const combinedDesc =
        descConditions.length > 0
          ? Prisma.sql`(${Prisma.join(descConditions, ' AND ')})`
          : Prisma.sql`TRUE`;

      const matchingIds = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "cie10_catalog"
        WHERE "is_active" = true
          ${onlySelectable ? Prisma.sql`AND "is_selectable" = true` : Prisma.empty}
          ${chapter ? Prisma.sql`AND upper("chapter") = ${chapter}` : Prisma.empty}
          AND (
            lower("code") LIKE ${codePattern}
            OR ${combinedDesc}
          )
        ORDER BY
          CASE
            WHEN lower("code") = ${normalized} THEN 0
            WHEN lower("code") LIKE ${`${normalized}%`} THEN 1
            ELSE 2
          END,
          "code" ASC
        LIMIT ${query.limit}
      `;

      const ids = matchingIds.map((r) => r.id);
      const found =
        ids.length > 0
          ? await this.prisma.cie10Catalog.findMany({ where: { id: { in: ids } } })
          : [];
      const orderMap = new Map(ids.map((id, idx) => [id, idx]));
      items = found.sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));
    } else {
      items = await this.prisma.cie10Catalog.findMany({
        where: {
          isActive: true,
          ...(onlySelectable ? { isSelectable: true } : {}),
          ...(chapter ? { chapter } : {}),
        },
        orderBy: [{ code: 'asc' }],
        take: query.limit,
      });
    }

    const totalCatalogCount = await this.prisma.cie10Catalog.count({ where: { isActive: true } });
    return { items, totalCatalogCount };
  }

  async importCie10(
    params: {
      file?: { buffer: Buffer; originalname: string };
      items?: Cie10ImportItemDto[];
    },
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    let parsedRows: ParsedCie10Row[] = [];
    let errors: CatalogImportRowError[] = [];

    if (params.file) {
      const result = await parseCie10WorkbookOrCsv(params.file.buffer, params.file.originalname);
      parsedRows = result.rows;
      errors = result.errors;
    } else if (params.items && params.items.length > 0) {
      parsedRows = params.items.map((item) => ({
        code: item.code.trim().toUpperCase(),
        description: item.description.trim(),
        chapter: item.chapter?.trim() || null,
        parentCode: item.parentCode?.trim().toUpperCase() || null,
        catalogVersion: item.catalogVersion?.trim() || null,
        isSelectable: item.isSelectable ?? true,
      }));
    } else {
      throw new BadRequestException(
        'Debe adjuntar un archivo Excel (.xlsx) / CSV (.csv) o enviar una lista de ítems CIE-10',
      );
    }

    if (parsedRows.length === 0) {
      throw new BadRequestException({
        error: 'EMPTY_CATALOG_IMPORT',
        message: 'No se encontraron filas válidas para importar al catálogo CIE-10',
        details: errors,
      });
    }

    // Deduplicate by code keeping last row in file
    const dedupedMap = new Map<string, ParsedCie10Row>();
    for (const row of parsedRows) {
      dedupedMap.set(row.code, row);
    }
    const rowsToPersist = Array.from(dedupedMap.values());

    let imported = 0;
    let updated = 0;

    await this.prisma.$transaction(async (tx) => {
      const existingCodes = new Set(
        (
          await tx.cie10Catalog.findMany({
            where: { code: { in: rowsToPersist.map((r) => r.code) } },
            select: { code: true },
          })
        ).map((e) => e.code),
      );

      for (const row of rowsToPersist) {
        await tx.cie10Catalog.upsert({
          where: { code: row.code },
          update: {
            description: row.description,
            chapter: row.chapter,
            parentCode: row.parentCode,
            catalogVersion: row.catalogVersion,
            isSelectable: row.isSelectable,
            isActive: true,
          },
          create: {
            code: row.code,
            description: row.description,
            chapter: row.chapter,
            parentCode: row.parentCode,
            catalogVersion: row.catalogVersion,
            isSelectable: row.isSelectable,
            isActive: true,
          },
        });
        if (existingCodes.has(row.code)) {
          updated += 1;
        } else {
          imported += 1;
        }
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'CIE10_CATALOG_IMPORTED',
      entityName: 'cie10_catalog',
      entityId: null,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: {
        filename: params.file?.originalname ?? 'json-payload',
        imported,
        updated,
        errorsCount: errors.length,
      },
    });

    return {
      imported,
      updated,
      totalProcessed: rowsToPersist.length,
      errors,
    };
  }

  async getCie10Template(): Promise<Buffer> {
    return buildCie10TemplateWorkbook();
  }

  // ==================== MEDICATIONS ====================

  async searchMedications(query: QueryMedicationsDto) {
    const search = query.q?.trim();
    const isActiveFilter = query.isActive !== undefined ? query.isActive : true;

    let items;
    if (search) {
      const normalized = search
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const pattern = `%${normalized}%`;

      const matchingIds = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "medications"
        WHERE "deleted_at" IS NULL
          AND "is_active" = ${isActiveFilter}
          AND (
            lower("code") LIKE ${pattern}
            OR translate(lower("generic_name"), 'áéíóúü', 'aeiouu') LIKE ${pattern}
            OR translate(lower(COALESCE("commercial_name", '')), 'áéíóúü', 'aeiouu') LIKE ${pattern}
            OR translate(lower(COALESCE("presentation", '')), 'áéíóúü', 'aeiouu') LIKE ${pattern}
            OR translate(lower("concentration"), 'áéíóúü', 'aeiouu') LIKE ${pattern}
            OR translate(lower("pharmaceutical_form"), 'áéíóúü', 'aeiouu') LIKE ${pattern}
          )
        ORDER BY "generic_name" ASC, "concentration" ASC
        LIMIT ${query.limit}
      `;
      const ids = matchingIds.map((r) => r.id);
      items =
        ids.length > 0
          ? await this.prisma.medication.findMany({
              where: { id: { in: ids } },
              orderBy: [{ genericName: 'asc' }, { concentration: 'asc' }],
            })
          : [];
    } else {
      items = await this.prisma.medication.findMany({
        where: { deletedAt: null, isActive: isActiveFilter },
        orderBy: [{ genericName: 'asc' }, { concentration: 'asc' }],
        take: query.limit,
      });
    }

    const totalCatalogCount = await this.prisma.medication.count({
      where: { deletedAt: null, isActive: true },
    });

    return { items, totalCatalogCount };
  }

  async upsertMedication(
    dto: UpsertMedicationDto,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    const code = dto.code.trim().toUpperCase();
    const saved = await this.prisma.medication.upsert({
      where: { code },
      update: {
        genericName: dto.genericName.trim(),
        commercialName: dto.commercialName?.trim() || null,
        presentation: dto.presentation?.trim() || null,
        concentration: dto.concentration.trim(),
        pharmaceuticalForm: dto.pharmaceuticalForm.trim(),
        administrationRoute: dto.administrationRoute.trim(),
        isControlled: dto.isControlled ?? false,
        isActive: dto.isActive ?? true,
        deletedAt: null,
        updatedByUserId: actor.userId,
      },
      create: {
        code,
        genericName: dto.genericName.trim(),
        commercialName: dto.commercialName?.trim() || null,
        presentation: dto.presentation?.trim() || null,
        concentration: dto.concentration.trim(),
        pharmaceuticalForm: dto.pharmaceuticalForm.trim(),
        administrationRoute: dto.administrationRoute.trim(),
        isControlled: dto.isControlled ?? false,
        isActive: dto.isActive ?? true,
        createdByUserId: actor.userId,
      },
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'MEDICATION_UPSERTED',
      entityName: 'medications',
      entityId: saved.id,
      outcome: AuditOutcome.SUCCESS,
      request,
      newValues: {
        code: saved.code,
        genericName: saved.genericName,
        presentation: saved.presentation,
        concentration: saved.concentration,
      },
    });

    return saved;
  }

  async importMedicationsExcel(
    file: { buffer: Buffer; originalname: string } | undefined,
    actor: AuthenticatedPrincipal,
    request: Request,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException(
        'Debe adjuntar un archivo Excel (.xlsx) válido para importar el catálogo de medicamentos',
      );
    }

    const { rows, errors } = await parseMedicationsWorkbook(file.buffer);
    if (rows.length === 0) {
      throw new BadRequestException({
        error: 'EMPTY_CATALOG_IMPORT',
        message: 'No se encontraron medicamentos válidos en el archivo Excel proporcionado',
        details: errors,
      });
    }

    const dedupedMap = new Map(rows.map((r) => [r.code, r]));
    const rowsToPersist = Array.from(dedupedMap.values());

    let imported = 0;
    let updated = 0;

    await this.prisma.$transaction(async (tx) => {
      const existingCodes = new Set(
        (
          await tx.medication.findMany({
            where: { code: { in: rowsToPersist.map((r) => r.code) } },
            select: { code: true },
          })
        ).map((e) => e.code),
      );

      for (const row of rowsToPersist) {
        await tx.medication.upsert({
          where: { code: row.code },
          update: {
            genericName: row.genericName,
            commercialName: row.commercialName,
            presentation: row.presentation,
            concentration: row.concentration,
            pharmaceuticalForm: row.pharmaceuticalForm,
            administrationRoute: row.administrationRoute,
            isControlled: row.isControlled,
            isActive: true,
            deletedAt: null,
            updatedByUserId: actor.userId,
          },
          create: {
            code: row.code,
            genericName: row.genericName,
            commercialName: row.commercialName,
            presentation: row.presentation,
            concentration: row.concentration,
            pharmaceuticalForm: row.pharmaceuticalForm,
            administrationRoute: row.administrationRoute,
            isControlled: row.isControlled,
            isActive: true,
            createdByUserId: actor.userId,
          },
        });

        if (existingCodes.has(row.code)) {
          updated += 1;
        } else {
          imported += 1;
        }
      }
    });

    await this.auditService.record({
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      action: 'MEDICATIONS_CATALOG_IMPORTED',
      entityName: 'medications',
      entityId: null,
      outcome: AuditOutcome.SUCCESS,
      request,
      metadata: {
        filename: file.originalname,
        imported,
        updated,
        errorsCount: errors.length,
      },
    });

    return {
      imported,
      updated,
      totalProcessed: rowsToPersist.length,
      errors,
    };
  }

  async getMedicationsTemplate(): Promise<Buffer> {
    return buildMedicationsTemplateWorkbook();
  }
}
