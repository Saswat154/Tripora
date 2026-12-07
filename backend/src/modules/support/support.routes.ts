import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { Prisma, TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize, hasAdminAccess } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { generateReferenceCode } from '../../utils/crypto';
import { ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { Permission, UserRole } from '../roles/role.types';

const createTicketSchema = z.object({
  subject: z.string().min(4).max(200),
  category: z.nativeEnum(TicketCategory).default(TicketCategory.GENERAL),
  priority: z.nativeEnum(TicketPriority).default(TicketPriority.MEDIUM),
  bookingId: z.string().optional(),
  message: z.string().min(5).max(2000),
});

const replyTicketSchema = z.object({
  body: z.string().min(2).max(2000),
  status: z.nativeEnum(TicketStatus).optional(),
});

const router = Router();
router.use(authenticate);

router.post(
  '/',
  validate({ body: createTicketSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const ticket = await prisma.supportTicket.create({
      data: {
        ticketReference: generateReferenceCode('SUP'),
        userId: req.user!.id,
        bookingId: req.body.bookingId || null,
        subject: req.body.subject,
        category: req.body.category,
        priority: req.body.priority,
        messages: [
          {
            senderId: req.user!.id,
            senderRole: req.user!.role,
            body: req.body.message,
            createdAt: new Date().toISOString(),
          },
        ] as Prisma.InputJsonValue,
      },
    });
    res.status(201).json({ success: true, data: ticket });
  })
);

router.get(
  '/mine',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const [items, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where: { userId: req.user!.id },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.supportTicket.count({ where: { userId: req.user!.id } }),
    ]);
    res.json({ success: true, data: items, meta: buildPaginationMeta(total, page, limit) });
  })
);

router.get(
  '/admin/all',
  authorize(
    [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.SUPPORT_AGENT],
    [Permission.MANAGE_SUPPORT]
  ),
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const where: Prisma.SupportTicketWhereInput = {};
    if (req.query.status) where.status = req.query.status as TicketStatus;

    const [rows, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.supportTicket.count({ where }),
    ]);
    const items = rows.map(({ user, ...t }) => ({ ...t, userId: user }));
    res.json({ success: true, data: items, meta: buildPaginationMeta(total, page, limit) });
  })
);

router.post(
  '/:id/reply',
  validate({ body: replyTicketSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundError('Support ticket not found');

    const isSupportStaff =
      hasAdminAccess(req.user, Permission.MANAGE_SUPPORT) ||
      req.user!.role === UserRole.SUPPORT_AGENT;

    if (!isSupportStaff && ticket.userId !== req.user!.id) {
      throw new ForbiddenError('Access denied to this support ticket');
    }

    const existingMessages = Array.isArray(ticket.messages)
      ? (ticket.messages as Record<string, unknown>[])
      : [];
    const nextMessages = [
      ...existingMessages,
      {
        senderId: req.user!.id,
        senderRole: req.user!.role,
        body: req.body.body,
        createdAt: new Date().toISOString(),
      },
    ];

    const updated = await prisma.supportTicket.update({
      where: { id },
      data: {
        messages: nextMessages as Prisma.InputJsonValue,
        ...(req.body.status && isSupportStaff
          ? { status: req.body.status, assignedTo: req.user!.id }
          : {}),
      },
    });
    res.json({ success: true, data: updated });
  })
);

export default router;
