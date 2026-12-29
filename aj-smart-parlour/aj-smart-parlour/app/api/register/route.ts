import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/supabase-admin';
import { hashSecret, memberCode, newSecret, validIndianMobile } from '@/lib/security';
import { hashPin } from '@/lib/pin';

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  mobile: z.string().trim().transform((v) => v.replace(/\D/g, '')),
  pin: z.string().trim().regex(/^\d{4}$/, 'PIN must be exactly 4 digits.'),
});

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Enter a valid name, 10-digit Indian mobile number, and 4-digit PIN.' },
        { status: 400 }
      );
    }

    const { name, mobile, pin } = parsed.data;
    if (!validIndianMobile(mobile)) {
      return NextResponse.json(
        { error: 'Enter a valid 10-digit Indian mobile number.' },
        { status: 400 }
      );
    }

    const db = adminDb();
    const token = newSecret();

    const { data, error } = await db.rpc('register_member', {
      p_name: name,
      p_mobile: mobile,
      p_member_code: memberCode(),
      p_token_hash: hashSecret(token),
    });

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'This mobile number is already registered. Please use member access.' },
          { status: 409 }
        );
      }
      throw error;
    }
// Save the hashed 4-digit PIN and permanent access token on the new member row
    const { error: pinError } = await db
      .from('members')
      .update({
        pin_hash: hashPin(pin, mobile),
        access_token: token,
      })
      .eq('mobile_number', mobile);

    if (pinError) throw pinError;

    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    return NextResponse.json(
      { url: `${origin}/member/${token}`, memberCode: data?.member_code },
      { status: 201 }
    );
  } catch (e) {
    console.error('registration error', e);
    return NextResponse.json(
      { error: 'Registration is temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
