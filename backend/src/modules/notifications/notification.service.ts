import { isResendConfigured, resendClient } from '../../config/resend';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { NotificationModel, NotificationType } from './notification.model';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { NotFoundError } from '../../utils/errors';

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
    return NotificationModel.create(params);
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
    const filter: Record<string, unknown> = { userId };
    if (query.unreadOnly === 'true') filter.isRead = false;

    const [items, total, unreadCount] = await Promise.all([
      NotificationModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      NotificationModel.countDocuments(filter),
      NotificationModel.countDocuments({ userId, isRead: false }),
    ]);

    return { items, unreadCount, meta: buildPaginationMeta(total, page, limit) };
  }

  async markAsRead(userId: string, notificationId: string) {
    const updated = await NotificationModel.findOneAndUpdate(
      { _id: notificationId, userId },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!updated) throw new NotFoundError('Notification not found');
    return updated;
  }

  async markAllAsRead(userId: string) {
    await NotificationModel.updateMany(
      { userId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return { success: true };
  }
}

export const notificationService = new NotificationService();
