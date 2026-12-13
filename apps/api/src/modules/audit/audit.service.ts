import { Injectable } from '@nestjs/common';
import { AuditOutcome, Prisma } from '@prisma/client';
import type { Request } from 'express';
import { REQUEST_ID_HEADER } from '@clinica/shared';
import { redactSensitiveData } from '../../common/utils/redact-sensitive';
import { PrismaService } from '../../core/database/prisma.service';

export interface CreateAuditLogInput {
  actorUserId?: string | null;
  sessionId?: string | null;
  action: string;
  entityName: string;
  entityId?: string | null;
  outcome?: AuditOutcome;
  request?: Request;
  previousValues?: unknown;
  newValues?: unknown;
  metadata?: Record<string, unknown>;
}

export interface AuditLogQueryFilter {
  actorUserId?: string;
  entityName?: string;
  entityId?: string;
  action?: string;
  outcome?: AuditOutcome;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: CreateAuditLogInput): Promise<void> {
    const req = input.request;
    const rawReqId = req?.res?.getHeader(REQUEST_ID_HEADER) ?? req?.headers[REQUEST_ID_HEADER];
    const requestId = typeof rawReqId === 'string' ? rawReqId : undefined;
    const userAgentHeader = req?.headers['user-agent'];
    const userAgent =
      typeof userAgentHeader === 'string' ? userAgentHeader.slice(0, 500) : undefined;
    const ipAddress = req?.ip?.slice(0, 45);

    const sanitizedPrev =
      input.previousValues !== undefined
        ? (redactSensitiveData(input.previousValues) as Prisma.InputJsonValue)
        : undefined;
    const sanitizedNew =
      input.newValues !== undefined
        ? (redactSensitiveData(input.newValues) as Prisma.InputJsonValue)
        : undefined;
    const sanitizedMeta =
      input.metadata !== undefined
        ? (redactSensitiveData(input.metadata) as Prisma.InputJsonValue)
        : undefined;

    await this.prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        sessionId: input.sessionId ?? null,
        action: input.action,
        entityName: input.entityName,
        entityId: input.entityId ?? null,
        outcome: input.outcome ?? AuditOutcome.SUCCESS,
        requestId: requestId ?? null,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        ...(sanitizedPrev !== undefined ? { previousValues: sanitizedPrev } : {}),
        ...(sanitizedNew !== undefined ? { newValues: sanitizedNew } : {}),
        ...(sanitizedMeta !== undefined ? { metadata: sanitizedMeta } : {}),
      },
    });
  }

  async findMany(filter: AuditLogQueryFilter) {
    const where: Prisma.AuditLogWhereInput = {
      ...(filter.actorUserId ? { actorUserId: filter.actorUserId } : {}),
      ...(filter.entityName ? { entityName: filter.entityName } : {}),
      ...(filter.entityId ? { entityId: filter.entityId } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.outcome ? { outcome: filter.outcome } : {}),
      ...(filter.from || filter.to
        ? {
            occurredAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    };

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        include: {
          actorUser: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: filter.page,
        pageSize: filter.pageSize,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / filter.pageSize)),
      },
    };
  }

  async findById(id: string) {
    return this.prisma.auditLog.findUnique({
      where: { id },
      include: {
        actorUser: {
          select: {
            id: true,
            username: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  }
}
