import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  type SupportTicket,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { ApiEnv } from '@clinica/validations';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import { sha256Hex } from '../../common/utils/crypto.util';
import { PrismaService } from '../../core/database/prisma.service';
import { ObjectStoragePort } from '../../core/storage/object-storage.port';

export interface UploadedSupportFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface CreateSupportTicketInput {
  description?: string;
  category?: string;
  priority?: string;
  pageUrl?: string;
  reporterName?: string;
  userAgent?: string;
}

export interface UpdateSupportTicketInput {
  status?: SupportTicketStatus;
  adminNotes?: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function extensionForMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStoragePort,
    private readonly configService: ConfigService<ApiEnv, true>,
  ) {}

  private async resolveOptionalSessionUser(request: Request): Promise<{
    userId: string;
    fullName: string;
    roleLabel: string;
  } | null> {
    if (request.user) {
      return {
        userId: request.user.userId,
        fullName: request.user.username,
        roleLabel: request.user.roles.join(', '),
      };
    }

    const cookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const cookies = (request.cookies ?? {}) as Record<string, unknown>;
    const rawToken = cookies[cookieName];
    if (typeof rawToken !== 'string' || rawToken.trim().length < 16) {
      return null;
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: {
          include: {
            userRoles: {
              where: { revokedAt: null, role: { isActive: true, deletedAt: null } },
              include: { role: { select: { code: true, name: true } } },
            },
          },
        },
      },
    });
    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      return null;
    }
    const u = session.user;
    return {
      userId: u.id,
      fullName: `${u.firstName} ${u.lastName}`.trim() || u.username,
      roleLabel: u.userRoles.map((ur) => ur.role.code).join(', ') || 'USUARIO',
    };
  }

  private mapTicket(ticket: SupportTicket) {
    return {
      id: ticket.id,
      ticketCode: ticket.ticketCode,
      reporterUserId: ticket.reporterUserId,
      reporterName: ticket.reporterName,
      reporterRole: ticket.reporterRole,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      pageUrl: ticket.pageUrl,
      userAgent: ticket.userAgent,
      description: ticket.description,
      hasScreenshot: Boolean(ticket.screenshotObjectKey),
      screenshotMimeType: ticket.screenshotMimeType,
      screenshotOriginalName: ticket.screenshotOriginalName,
      screenshotSizeBytes: ticket.screenshotSizeBytes,
      adminNotes: ticket.adminNotes,
      resolvedByUserId: ticket.resolvedByUserId,
      resolvedAt: ticket.resolvedAt?.toISOString() ?? null,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
    };
  }

  async createTicket(
    dto: CreateSupportTicketInput,
    file: UploadedSupportFile | undefined,
    request: Request,
  ) {
    const description = (dto.description ?? '').trim();
    if (description.length < 5) {
      throw new BadRequestException('Describe brevemente el problema o consulta (mínimo 5 caracteres).');
    }
    if (description.length > 4000) {
      throw new BadRequestException('La descripción no puede superar los 4000 caracteres.');
    }

    const sessionUser = await this.resolveOptionalSessionUser(request);

    const validCategories = Object.values(SupportTicketCategory) as string[];
    const category =
      dto.category && validCategories.includes(dto.category)
        ? (dto.category as SupportTicketCategory)
        : SupportTicketCategory.ERROR_SISTEMA;

    const validPriorities = Object.values(SupportTicketPriority) as string[];
    const priority =
      dto.priority && validPriorities.includes(dto.priority)
        ? (dto.priority as SupportTicketPriority)
        : SupportTicketPriority.MEDIA;

    const pageUrl = (dto.pageUrl ?? '').trim().slice(0, 500) || '/';
    const userAgent =
      (dto.userAgent ?? request.headers['user-agent'] ?? '').toString().trim().slice(0, 400) ||
      null;

    let screenshotBucket: string | null = null;
    let screenshotObjectKey: string | null = null;
    let screenshotMimeType: string | null = null;
    let screenshotOriginalName: string | null = null;
    let screenshotSizeBytes: number | null = null;

    if (file && file.buffer && file.buffer.length > 0) {
      if (file.size > 10 * 1024 * 1024) {
        throw new BadRequestException('La captura de pantalla no puede superar los 10 MB.');
      }
      const detectedMime = detectImageMime(file.buffer);
      if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
        throw new BadRequestException(
          'Formato de imagen no permitido. Sube una captura en PNG, JPG o WEBP.',
        );
      }

      const now = new Date();
      const yyyy = now.getUTCFullYear();
      const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
      const ext = extensionForMime(detectedMime);
      const objectKey = `support/${yyyy}/${mm}/${randomUUID()}.${ext}`;
      const bucket = this.storage.getAttachmentsBucket();

      const stored = await this.storage.putDocument({
        bucket,
        objectKey,
        buffer: file.buffer,
        mimeType: detectedMime,
      });

      screenshotBucket = stored.bucket;
      screenshotObjectKey = stored.objectKey;
      screenshotMimeType = detectedMime;
      screenshotOriginalName = (file.originalname || `captura.${ext}`).slice(0, 255);
      screenshotSizeBytes = file.size;
    }

    const year = new Date().getFullYear();
    const count = await this.prisma.supportTicket.count();
    const ticketCode = `SOP-${year}-${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.supportTicket.create({
      data: {
        ticketCode,
        reporterUserId: sessionUser?.userId ?? null,
        reporterName:
          sessionUser?.fullName ?? ((dto.reporterName ?? '').trim().slice(0, 160) || 'Usuario sin sesión'),
        reporterRole: sessionUser?.roleLabel ?? 'SIN_SESION',
        category,
        priority,
        status: SupportTicketStatus.OPEN,
        pageUrl,
        userAgent,
        description,
        screenshotBucket,
        screenshotObjectKey,
        screenshotMimeType,
        screenshotOriginalName,
        screenshotSizeBytes,
      },
    });

    return this.mapTicket(created);
  }

  async listTickets(query: { status?: string; search?: string }) {
    const validStatuses = Object.values(SupportTicketStatus) as string[];
    const statusFilter =
      query.status && validStatuses.includes(query.status)
        ? (query.status as SupportTicketStatus)
        : undefined;
    const search = (query.search ?? '').trim();

    const rows = await this.prisma.supportTicket.findMany({
      where: {
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search
          ? {
              OR: [
                { ticketCode: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { reporterName: { contains: search, mode: 'insensitive' } },
                { pageUrl: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
    });

    return { items: rows.map((r) => this.mapTicket(r)) };
  }

  async listMyTickets(actor: AuthenticatedPrincipal) {
    const rows = await this.prisma.supportTicket.findMany({
      where: { reporterUserId: actor.userId },
      orderBy: [{ createdAt: 'desc' }],
      take: 50,
    });
    return { items: rows.map((r) => this.mapTicket(r)) };
  }

  async getScreenshot(id: string, actor: AuthenticatedPrincipal) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) {
      throw new NotFoundException('Ticket de soporte no encontrado.');
    }

    const isAdmin =
      actor.permissions.includes('audit.read') ||
      actor.permissions.includes('users.manage') ||
      actor.permissions.includes('users.read');
    if (!isAdmin && ticket.reporterUserId !== actor.userId) {
      throw new ForbiddenException('No tienes permisos para ver esta captura.');
    }

    if (!ticket.screenshotObjectKey || !ticket.screenshotBucket) {
      throw new NotFoundException('Este ticket no tiene captura de pantalla adjunta.');
    }

    const buffer = await this.storage.getDocumentBuffer({
      bucket: ticket.screenshotBucket,
      objectKey: ticket.screenshotObjectKey,
    });

    return {
      buffer,
      mimeType: ticket.screenshotMimeType ?? 'image/png',
      filename: ticket.screenshotOriginalName ?? `${ticket.ticketCode}.png`,
    };
  }

  async updateTicket(id: string, dto: UpdateSupportTicketInput, actor: AuthenticatedPrincipal) {
    const existing = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Ticket de soporte no encontrado.');
    }

    const validStatuses = Object.values(SupportTicketStatus) as string[];
    const nextStatus =
      dto.status && validStatuses.includes(dto.status) ? dto.status : existing.status;

    const isResolved =
      nextStatus === SupportTicketStatus.RESOLVED || nextStatus === SupportTicketStatus.CLOSED;

    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(dto.adminNotes !== undefined ? { adminNotes: dto.adminNotes.trim() || null } : {}),
        ...(isResolved && !existing.resolvedAt
          ? { resolvedByUserId: actor.userId, resolvedAt: new Date() }
          : {}),
      },
    });

    return this.mapTicket(updated);
  }
}
