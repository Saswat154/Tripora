import Razorpay from 'razorpay';
import { env } from './env';

export function isRazorpayConfigured(): boolean {
  return (
    Boolean(env.RAZORPAY_KEY_ID) &&
    !env.RAZORPAY_KEY_ID.includes('placeholder') &&
    Boolean(env.RAZORPAY_KEY_SECRET) &&
    !env.RAZORPAY_KEY_SECRET.includes('placeholder')
  );
}

let razorpayInstance: Razorpay | null = null;

export function getRazorpayClient(): Razorpay {
  if (!razorpayInstance) {
    razorpayInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayInstance;
}
