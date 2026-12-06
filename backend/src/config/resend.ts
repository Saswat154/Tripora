import { Resend } from 'resend';
import { env } from './env';

export function isResendConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY) && !env.RESEND_API_KEY.startsWith('re_placeholder');
}

export const resendClient = new Resend(env.RESEND_API_KEY);
