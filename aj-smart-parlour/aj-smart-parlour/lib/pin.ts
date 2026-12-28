import crypto from 'crypto';

export function hashPin(pin: string, phone: string) {
  return crypto
    .createHash('sha256')
    .update(`${phone}:${pin}:${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
    .digest('hex');
}
