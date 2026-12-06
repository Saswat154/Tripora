import mongoose, { Document, Schema, Types } from 'mongoose';
import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize, hasAdminAccess } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { generateReferenceCode } from '../../utils/crypto';
import { ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { Permission, UserRole } from '../roles/role.types';

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export interface ISupportTicket extends Document {
  ticketReference: string;
  userId: Types.ObjectId;
  bookingId?: Types.ObjectId;
  subject: string;
  category: 'BOOKING' | 'PAYMENT' | 'REFUND' | 'VENDOR' | 'GENERAL';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: TicketStatus;
  assignedTo?: Types.ObjectId;
  messages: {
    senderId: Types.ObjectId;
    senderRole: UserRole;
    body: string;
    createdAt: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const supportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketReference: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
    subject: { type: String, required: true, maxlength: 200 },
    category: {
      type: String,
      enum: ['BOOKING', 'PAYMENT', 'REFUND', 'VENDOR', 'GENERAL'],
      default: 'GENERAL',
    },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    status: {
      type: String,
      enum: Object.values(TicketStatus),
      default: TicketStatus.OPEN,
      index: true,
    },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    messages: [
      {
        senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        senderRole: { type: String, enum: Object.values(UserRole), required: true },
        body: { type: String, required: true, maxlength: 2000 },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const SupportTicketModel = mongoose.model<ISupportTicket>(
  'SupportTicket',
  supportTicketSchema
);

const createTicketSchema = z.object({
  subject: z.string().min(4).max(200),
  category: z.enum(['BOOKING', 'PAYMENT', 'REFUND', 'VENDOR', 'GENERAL']).default('GENERAL'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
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
    const ticket = await SupportTicketModel.create({
      ticketReference: generateReferenceCode('SUP'),
      userId: req.user!.id,
      bookingId: req.body.bookingId || undefined,
      subject: req.body.subject,
      category: req.body.category,
      priority: req.body.priority,
      messages: [
        {
          senderId: req.user!.id,
          senderRole: req.user!.role,
          body: req.body.message,
          createdAt: new Date(),
        },
      ],
    });
    res.status(201).json({ success: true, data: ticket });
  })
);

router.get(
  '/mine',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const [items, total] = await Promise.all([
      SupportTicketModel.find({ userId: req.user!.id })
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SupportTicketModel.countDocuments({ userId: req.user!.id }),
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
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    const [items, total] = await Promise.all([
      SupportTicketModel.find(filter)
        .populate('userId', 'name email role')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SupportTicketModel.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, meta: buildPaginationMeta(total, page, limit) });
  })
);

router.post(
  '/:id/reply',
  validate({ body: replyTicketSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const ticket = await SupportTicketModel.findById(req.params.id);
    if (!ticket) throw new NotFoundError('Support ticket not found');

    const isSupportStaff =
      hasAdminAccess(req.user, Permission.MANAGE_SUPPORT) ||
      req.user!.role === UserRole.SUPPORT_AGENT;

    if (!isSupportStaff && ticket.userId.toString() !== req.user!.id) {
      throw new ForbiddenError('Access denied to this support ticket');
    }

    ticket.messages.push({
      senderId: req.user!.id as unknown as Types.ObjectId,
      senderRole: req.user!.role,
      body: req.body.body,
      createdAt: new Date(),
    });

    if (req.body.status && isSupportStaff) {
      ticket.status = req.body.status;
      ticket.assignedTo = req.user!.id as unknown as Types.ObjectId;
    }

    await ticket.save();
    res.json({ success: true, data: ticket });
  })
);

export default router;
