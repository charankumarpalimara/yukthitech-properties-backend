import Razorpay from 'razorpay';

let razorpayInstance: Razorpay | null = null;

/**
 * Lazy Razorpay client — avoids crashing at import when env keys are missing (dev/CI).
 */
export function getRazorpay(): Razorpay {
  if (razorpayInstance) return razorpayInstance;

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (!keyId || !keySecret) {
    throw new Error(
      'Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
    );
  }

  razorpayInstance = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });

  return razorpayInstance;
}

/** @deprecated Prefer getRazorpay() — kept for gradual migration of legacy requires */
export default getRazorpay;
