import { Prisma, NotificationType } from '@prisma/client';
import { isResendConfigured, resendClient } from '../../config/resend';
import { env } from '../../config/env';
import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { NotFoundError } from '../../utils/errors';

export { NotificationType };

export class NotificationService {
  async sendEmail(params: { to: string; subject: string; html: string }): Promise<void> {
    if (!isResendConfigured()) {
      logger.info('Email dispatch skipped (Resend placeholder key)', {
        to: params.to,
        subject: params.subject,
      });
      return;
    }
    try {
      await resendClient.emails.send({
        from: env.EMAIL_FROM,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
    } catch (err) {
      logger.warn('Failed to send email via Resend', {
        to: params.to,
        subject: params.subject,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async createInApp(params: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    metadata?: Record<string, unknown>;
  }) {
    return prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        link: params.link,
        metadata: params.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async notifyUser(params: {
    userId: string;
    email?: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
    emailHtml?: string;
    metadata?: Record<string, unknown>;
  }) {
    const notification = await this.createInApp({
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link,
      metadata: params.metadata,
    });

    if (params.email) {
      await this.sendEmail({
        to: params.email,
        subject: params.title,
        html:
          params.emailHtml ??
          `<div style="font-family:sans-serif;max-width:560px;margin:auto;"><h2>${params.title}</h2><p>${params.message}</p></div>`,
      });
    }

    return notification;
  }

  async listForUser(userId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.NotificationWhereInput = { userId };
    if (query.unreadOnly === 'true') where.isRead = false;

    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return { items, unreadCount, meta: buildPaginationMeta(total, page, limit) };
  }

  async markAsRead(userId: string, notificationId: string) {
    const existing = await prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!existing) throw new NotFoundError('Notification not found');

    return prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllAsRead(userId: string) {
    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { success: true };
  }
}

export const notificationService = new NotificationService();
