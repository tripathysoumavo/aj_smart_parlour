import {supabaseServer} from './supabase-server';
export async function requireStaff(minRole:'staff'|'owner'='staff'){
 const supabase=await supabaseServer();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) return {error:'UNAUTHENTICATED' as const};
 const {data:profile}=await supabase.from('staff_profiles').select('id,full_name,role,status').eq('auth_user_id',user.id).maybeSingle();
 if(!profile||profile.status!=='active'||(minRole==='owner'&&profile.role!=='owner')) return {error:'FORBIDDEN' as const};
 return {supabase,user,profile};
}
