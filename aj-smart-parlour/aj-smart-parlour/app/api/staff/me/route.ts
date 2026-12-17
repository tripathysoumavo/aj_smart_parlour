import {NextResponse} from 'next/server';import {requireStaff} from '@/lib/staff';
export async function GET(){const auth=await requireStaff();if('error'in auth)return NextResponse.json({error:auth.error},{status:auth.error==='UNAUTHENTICATED'?401:403});return NextResponse.json({profile:auth.profile},{headers:{'Cache-Control':'private, no-store'}})}
