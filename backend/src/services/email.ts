import { getConfig } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<void> {
  const config = getConfig();
  if (!config.EMAIL_PROVIDER_API_KEY || !config.EMAIL_FROM) {
    throw new AppError(503, 'EMAIL_NOT_CONFIGURED', 'Password reset email delivery is not configured');
  }

  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.EMAIL_PROVIDER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.EMAIL_FROM,
        to,
        subject: 'Reset your VOTOI password',
        text: `Use this link within 30 minutes to reset your VOTOI password: ${resetUrl}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error('Password reset email request failed', { errorName: error instanceof Error ? error.name : 'UnknownError' });
    throw new AppError(502, 'EMAIL_DELIVERY_FAILED', 'The password reset email could not be sent');
  }

  if (!response.ok) {
    console.error('Password reset email provider rejected the request', { status: response.status });
    throw new AppError(502, 'EMAIL_DELIVERY_FAILED', 'The password reset email could not be sent');
  }
}
