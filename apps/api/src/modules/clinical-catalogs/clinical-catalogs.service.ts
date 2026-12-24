import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditOutcome, Prisma } from '@prisma/client';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  Cie10ImportItemDto,
  CreateProtocolDto,
  QueryAncillaryStudiesDto,
  QueryCie10Dto,
  QueryMedicationGroupsDto,
  QueryMedicationsDto,
  QueryProtocolsDto,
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
      const cleaned = normalized.replace(/[^a-z0-9.\s]/g, ' ');
      const stopwords = new Set([
        'de',
        'del',
        'la',
        'el',
        'en',
        'con',
        'por',
        'para',
        'al',
        'un',
        'una',
        'los',
        'las',
        'y',
        'o',
        'sin',
      ]);
      const rawTokens = cleaned.split(/\s+/).filter((t) => t.length > 0);
      const meaningfulTokens = rawTokens.filter((t) => t.length >= 2 && !stopwords.has(t));
      const tokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;
      const codePattern = `%${normalized.replace(/\s+/g, '')}%`;
      const descConditions = tokens.map(
        (token) =>
          Prisma.sql`translate(lower("description"), 'áéíóúü', 'aeiouu') LIKE ${`%${token}%`}`,
      );
      const combinedDesc =
        descConditions.length > 0
          ? Prisma.sql`(${Prisma.join(descConditions, ' AND ')})`
          : Prisma.sql`TRUE`;

      let matchingIds = await this.prisma.$queryRaw<Array<{ id: string }>>`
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

      // Si el médico escribió varios síntomas juntos (ej. "garganta tos fiebre") y ningún código
      // contiene todas las palabras a la vez, buscar los que coincidan con la mayor cantidad de términos.
      if (matchingIds.length === 0 && tokens.length > 1) {
        const orDesc = Prisma.sql`(${Prisma.join(descConditions, ' OR ')})`;
        const scoreExpr = Prisma.join(
          tokens.map(
            (token) =>
              Prisma.sql`CASE WHEN translate(lower("description"), 'áéíóúü', 'aeiouu') LIKE ${`%${token}%`} THEN 1 ELSE 0 END`,
          ),
          ' + ',
        );
        matchingIds = await this.prisma.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "cie10_catalog"
          WHERE "is_active" = true
            ${onlySelectable ? Prisma.sql`AND "is_selectable" = true` : Prisma.empty}
            ${chapter ? Prisma.sql`AND upper("chapter") = ${chapter}` : Prisma.empty}
            AND ${orDesc}
          ORDER BY (${scoreExpr}) DESC, "code" ASC
          LIMIT ${query.limit}
        `;
      }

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
            ...(row.unitPricePen !== null ? { unitPricePen: row.unitPricePen } : {}),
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
            ...(row.unitPricePen !== null ? { unitPricePen: row.unitPricePen } : {}),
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

  // ==================== BASE DE CONOCIMIENTOS (PROTOCOLOS) ====================

  private normalizeText(raw: string): string {
    return raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  async searchProtocols(query: QueryProtocolsDto) {
    const rawQ = query.q?.trim() ?? '';
    const normQ = this.normalizeText(rawQ).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const stopwords = new Set([
      'de',
      'del',
      'la',
      'el',
      'en',
      'con',
      'por',
      'para',
      'al',
      'un',
      'una',
      'los',
      'las',
      'que',
      'y',
      'o',
      'hace',
      'dia',
      'dias',
      'tiene',
      'presenta',
      'paciente',
      'desde',
      'hace',
      'muy',
      'poco',
      'mucho',
    ]);
    // Palabras demasiado genéricas que por sí solas no deben sugerir patologías ajenas (ej. "dolor" -> Lumbalgia)
    const genericWords = new Set(['dolor', 'molestia', 'malestar', 'control', 'agudo', 'aguda']);
    const tokens = normQ.split(/\s+/).filter((t) => t.length >= 3 && !stopwords.has(t));
    const specificTokens = tokens.filter((t) => !genericWords.has(t));

    const all = await this.prisma.clinicalProtocol.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ usageCount: 'desc' }, { name: 'asc' }],
    });

    const scored = all
      .map((p) => {
        if (!normQ) return { proto: p, score: 1 + p.usageCount * 0.01 };
        const nameN = this.normalizeText(p.name).replace(/[^a-z0-9\s]/g, ' ');
        const chiefN = this.normalizeText(p.chiefComplaintText).replace(/[^a-z0-9\s]/g, ' ');
        const kwN = p.keywords.map((k) => this.normalizeText(k).replace(/[^a-z0-9\s]/g, ' '));
        const bodyN = this.normalizeText(`${p.anamnesis ?? ''} ${p.assessment ?? ''}`).replace(
          /[^a-z0-9\s]/g,
          ' ',
        );

        let score = 0;
        let specificHits = 0;

        if (chiefN.includes(normQ)) {
          score += 14;
          specificHits += 1;
        }
        if (nameN.includes(normQ)) {
          score += 12;
          specificHits += 1;
        }

        for (const k of kwN) {
          if (k === normQ) {
            score += 16;
            specificHits += 2;
          } else if (k.length >= 4 && (normQ.includes(k) || (normQ.length >= 5 && k.includes(normQ)))) {
            score += 10;
            specificHits += 1;
          }
        }

        for (const tok of specificTokens) {
          const wordRe = new RegExp(`\\b${tok}`, 'i');
          if (kwN.some((k) => wordRe.test(k))) {
            score += 6;
            specificHits += 1;
          } else if (chiefN && wordRe.test(chiefN)) {
            score += 5;
            specificHits += 1;
          } else if (wordRe.test(nameN)) {
            score += 4;
            specificHits += 1;
          } else if (wordRe.test(bodyN)) {
            score += 1.5;
          }
        }

        // Si el usuario escribió síntomas específicos (ej. "garganta", "tos", "fiebre"),
        // descartar protocolos que no tuvieron NINGUNA coincidencia específica (evita falsos positivos como Lumbalgia).
        if (specificTokens.length > 0 && specificHits === 0) {
          return { proto: p, score: 0 };
        }

        return { proto: p, score };
      })
      .filter((x) => x.score >= (normQ ? 4 : 0.1))
      .sort((a, b) => b.score - a.score || b.proto.usageCount - a.proto.usageCount)
      .slice(0, query.limit);

    // Resolver CIE-10 sugeridos en una sola consulta
    const allCieCodes = new Set<string>();
    for (const { proto } of scored) {
      const list = Array.isArray(proto.suggestedDiagnoses)
        ? (proto.suggestedDiagnoses as Array<{ code?: string }>)
        : [];
      for (const d of list) {
        if (d.code) allCieCodes.add(d.code.toUpperCase());
      }
    }

    const cieRows =
      allCieCodes.size > 0
        ? await this.prisma.cie10Catalog.findMany({
            where: { code: { in: Array.from(allCieCodes) }, isActive: true },
            select: { id: true, code: true, description: true, chapter: true },
          })
        : [];
    const cieByCode = new Map(cieRows.map((c) => [c.code.toUpperCase(), c]));

    return {
      items: scored.map(({ proto }) => {
        const rawDx = Array.isArray(proto.suggestedDiagnoses)
          ? (proto.suggestedDiagnoses as Array<{
              code?: string;
              diagnosisType?: string;
              isPrimary?: boolean;
            }>)
          : [];
        const resolvedDiagnoses = rawDx
          .map((d) => {
            const found = d.code ? cieByCode.get(d.code.toUpperCase()) : undefined;
            if (!found) return null;
            return {
              cie10Id: found.id,
              code: found.code,
              description: found.description,
              diagnosisType: d.diagnosisType ?? 'PRESUNTIVO',
              isPrimary: Boolean(d.isPrimary),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

        return {
          id: proto.id,
          code: proto.code,
          name: proto.name,
          chiefComplaintText: proto.chiefComplaintText,
          keywords: proto.keywords,
          illnessDuration: proto.illnessDuration,
          anamnesis: proto.anamnesis,
          physicalExam: proto.physicalExam,
          assessment: proto.assessment,
          clinicalPlan: proto.clinicalPlan,
          recommendations: proto.recommendations,
          warningSigns: proto.warningSigns,
          nextControlDays: proto.nextControlDays,
          suggestedDiagnoses: resolvedDiagnoses,
          medicationGroupCodes: proto.medicationGroupCodes,
          studyPanelCodes: proto.studyPanelCodes,
          studyCodes: proto.studyCodes,
          source: proto.source,
          isClinicallyReviewed: proto.isClinicallyReviewed,
          usageCount: proto.usageCount,
        };
      }),
    };
  }

  async createProtocol(dto: CreateProtocolDto, actor: AuthenticatedPrincipal) {
    const slug = this.normalizeText(dto.name)
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 42)
      .toUpperCase();
    const code = `CUSTOM_${slug || 'PROTO'}_${Date.now().toString(36).toUpperCase()}`;

    const autoKeywords = Array.from(
      new Set([
        ...(dto.keywords ?? []).map((k) => this.normalizeText(k)).filter(Boolean),
        ...this.normalizeText(dto.chiefComplaintText)
          .split(/\s+/)
          .filter((w) => w.length >= 3),
        ...this.normalizeText(dto.name)
          .split(/\s+/)
          .filter((w) => w.length >= 3),
      ]),
    );

    const created = await this.prisma.clinicalProtocol.create({
      data: {
        code,
        name: dto.name.trim(),
        chiefComplaintText: dto.chiefComplaintText.trim(),
        keywords: autoKeywords,
        illnessDuration: dto.illnessDuration?.trim() || null,
        anamnesis: dto.anamnesis?.trim() || null,
        physicalExam: dto.physicalExam?.trim() || null,
        assessment: dto.assessment?.trim() || null,
        clinicalPlan: dto.clinicalPlan?.trim() || null,
        recommendations: dto.recommendations?.trim() || null,
        warningSigns: dto.warningSigns?.trim() || null,
        nextControlDays: dto.nextControlDays ?? null,
        suggestedDiagnoses: (dto.suggestedDiagnoses ?? []) as unknown as Prisma.InputJsonValue,
        medicationGroupCodes: dto.medicationGroupCodes ?? [],
        studyPanelCodes: dto.studyPanelCodes ?? [],
        studyCodes: [],
        source: 'CLINIC',
        ownerDoctorId: actor.doctorId ?? null,
        isClinicallyReviewed: true,
        reviewedByUserId: actor.userId,
        reviewedAt: new Date(),
        createdByUserId: actor.userId,
      },
    });

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      chiefComplaintText: created.chiefComplaintText,
    };
  }

  async markProtocolUsed(id: string) {
    await this.prisma.clinicalProtocol.updateMany({
      where: { id, deletedAt: null },
      data: { usageCount: { increment: 1 } },
    });
    return { ok: true };
  }

  // ==================== GRUPOS DE MEDICAMENTOS ====================

  async searchMedicationGroups(query: QueryMedicationGroupsDto) {
    const rawQ = query.q?.trim() ?? '';
    const normQ = this.normalizeText(rawQ);
    const tokens = normQ.split(/\s+/).filter((t) => t.length >= 2);
    const pop = query.population?.trim().toUpperCase();

    const groups = await this.prisma.medicationGroup.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        ...(pop && pop !== 'ALL' ? { population: { in: [pop, 'ALL'] } } : {}),
      },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            medication: {
              select: {
                id: true,
                code: true,
                genericName: true,
                commercialName: true,
                presentation: true,
                concentration: true,
                pharmaceuticalForm: true,
                administrationRoute: true,
                therapeuticClass: true,
              },
            },
          },
        },
      },
      orderBy: [{ name: 'asc' }],
    });

    const filtered = groups
      .filter((g) => {
        if (!normQ) return true;
        const hay = this.normalizeText(
          `${g.code} ${g.name} ${g.indication ?? ''} ${g.description ?? ''} ${g.keywords.join(' ')} ${g.items.map((i) => i.genericName).join(' ')}`,
        );
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, query.limit);

    return {
      items: filtered.map((g) => ({
        id: g.id,
        code: g.code,
        name: g.name,
        description: g.description,
        indication: g.indication,
        population: g.population,
        keywords: g.keywords,
        isClinicallyReviewed: g.isClinicallyReviewed,
        items: g.items.map((it) => ({
          id: it.id,
          medicationId: it.medication?.id ?? it.medicationId ?? null,
          genericName: it.medication?.genericName ?? it.genericName,
          commercialName: it.medication?.commercialName ?? null,
          presentation: it.medication?.presentation ?? null,
          concentration: it.medication?.concentration ?? it.concentration ?? '',
          pharmaceuticalForm: it.medication?.pharmaceuticalForm ?? it.pharmaceuticalForm ?? 'Tableta',
          administrationRoute: it.medication?.administrationRoute ?? it.administrationRoute,
          dose: it.dose,
          frequency: it.frequency,
          duration: it.duration,
          totalQuantity: Number(it.totalQuantity),
          quantityUnit: it.quantityUnit,
          instructions: it.instructions,
          isOptional: it.isOptional,
        })),
      })),
    };
  }

  // ==================== CATÁLOGO DE ESTUDIOS AUXILIARES Y PANELES ====================

  async getAncillaryStudyCatalog(query: QueryAncillaryStudiesDto) {
    const rawType = query.ancillaryType?.trim().toUpperCase();
    const normQ = this.normalizeText(query.q ?? '');
    const tokens = normQ.split(/\s+/).filter((t) => t.length >= 2);

    const [studies, panels] = await Promise.all([
      this.prisma.ancillaryStudy.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          ...(rawType ? { ancillaryType: rawType } : {}),
        },
        orderBy: [{ section: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.ancillaryStudyPanel.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          ...(rawType ? { ancillaryType: rawType } : {}),
        },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' },
            include: {
              study: { select: { id: true, code: true, name: true, sectionLabel: true } },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const filteredStudies = studies.filter((st) => {
      if (!normQ) return true;
      const hay = this.normalizeText(
        `${st.code} ${st.name} ${st.sectionLabel} ${st.specimen ?? ''} ${st.keywords.join(' ')}`,
      );
      return tokens.every((t) => hay.includes(t));
    });

    const sectionOrder = [
      'HEMATOLOGIA',
      'COAGULACION',
      'BIOQUIMICA',
      'LIPIDOS',
      'ELECTROLITOS',
      'ORINA',
      'PARASITOLOGIA',
      'SEROLOGIA',
      'HORMONAS',
      'VITAMINAS_HIERRO',
      'MARCADORES',
      'MICROBIOLOGIA',
      'TORAX',
      'CRANEO_CARA',
      'COLUMNA',
      'ABDOMEN',
      'EXTREMIDADES',
      'ABDOMEN_PELVIS',
      'OBSTETRICIA',
      'PARTES_BLANDAS',
      'VASCULAR',
      'CARDIOLOGIA',
      'NEUMOLOGIA',
    ];

    const sectionMap = new Map<
      string,
      {
        section: string;
        sectionLabel: string;
        studies: Array<{
          id: string;
          code: string;
          name: string;
          ancillaryType: string;
          section: string;
          sectionLabel: string;
          specimen: string | null;
          preparation: string | null;
          requiresFasting: boolean;
          isCommon: boolean;
        }>;
      }
    >();

    for (const st of filteredStudies) {
      let bucket = sectionMap.get(st.section);
      if (!bucket) {
        bucket = { section: st.section, sectionLabel: st.sectionLabel, studies: [] };
        sectionMap.set(st.section, bucket);
      }
      bucket.studies.push({
        id: st.id,
        code: st.code,
        name: st.name,
        ancillaryType: st.ancillaryType,
        section: st.section,
        sectionLabel: st.sectionLabel,
        specimen: st.specimen,
        preparation: st.preparation,
        requiresFasting: st.requiresFasting,
        isCommon: st.isCommon,
      });
    }

    const sections = Array.from(sectionMap.values()).sort((a, b) => {
      const ia = sectionOrder.indexOf(a.section);
      const ib = sectionOrder.indexOf(b.section);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    const filteredPanels = panels.filter((p) => {
      if (!normQ) return true;
      const hay = this.normalizeText(
        `${p.code} ${p.name} ${p.description ?? ''} ${p.keywords.join(' ')}`,
      );
      return tokens.every((t) => hay.includes(t));
    });

    return {
      sections,
      panels: filteredPanels.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        ancillaryType: p.ancillaryType,
        studyIds: p.items.map((i) => i.study.id),
        studyCodes: p.items.map((i) => i.study.code),
        studyNames: p.items.map((i) => i.study.name),
      })),
    };
  }
}
