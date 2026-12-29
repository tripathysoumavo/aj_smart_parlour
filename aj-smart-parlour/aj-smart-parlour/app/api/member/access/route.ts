import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/supabase-admin';
import { hashSecret, newSecret, validIndianMobile } from '@/lib/security';
import { hashPin } from '@/lib/pin';

const schema = z.object({
  mobile: z.string().trim().transform((v) => v.replace(/\D/g, '')),
  pin: z.string().trim().regex(/^\d{4}$/),
});

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success || !validIndianMobile(parsed.data.mobile)) {
      return NextResponse.json(
        { error: 'Enter a valid 10-digit mobile number and 4-digit PIN.' },
        { status: 400 }
      );
    }

    const { mobile, pin } = parsed.data;
    const db = adminDb();

    const { data: member, error } = await db
      .from('members')
      .select('id, pin_hash, access_token')
      .eq('mobile_number', mobile)
      .maybeSingle();

    if (error) throw error;

    if (!member) {
      return NextResponse.json(
        { error: 'No membership found for this mobile number.' },
        { status: 404 }
      );
    }

    if (!member.pin_hash || member.pin_hash !== hashPin(pin, mobile)) {
      return NextResponse.json(
        { error: 'Incorrect 4-digit PIN. Please try again.' },
        { status: 401 }
      );
    }

    let token = member.access_token;
    if (!token) {
      token = newSecret();
      const { error: updateError } = await db
        .from('members')
        .update({
          access_token: token,
          access_token_hash: hashSecret(token),
        })
        .eq('id', member.id);

      if (updateError) throw updateError;
    }

    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    return NextResponse.json({ url: `${origin}/member/${token}` });
  } catch (e) {
    console.error('member access error', e);
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
