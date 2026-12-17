-- AJ SMART PARLOUR Digital Loyalty Club
-- Run in Supabase SQL Editor as project owner. Review before production.
create extension if not exists pgcrypto;

create table if not exists public.members(
 id uuid primary key default gen_random_uuid(), member_code text not null unique,
 full_name text not null check(length(full_name) between 2 and 80),
 mobile_number text not null unique check(mobile_number ~ '^[6-9][0-9]{9}$'),
 access_token_hash text not null unique, status text not null default 'active' check(status in ('active','blocked')),
 created_at timestamptz not null default now()
);
create table if not exists public.staff_profiles(
 id uuid primary key default gen_random_uuid(), auth_user_id uuid not null unique references auth.users(id) on delete cascade,
 full_name text not null, role text not null check(role in ('owner','staff')), status text not null default 'active' check(status in ('active','disabled')), created_at timestamptz not null default now()
);
create table if not exists public.reward_rules(
 id uuid primary key default gen_random_uuid(), version integer not null unique,
 required_visits integer not null check(required_visits between 1 and 100), reward_name text not null,
 reward_description text not null default '', validity_days integer check(validity_days is null or validity_days>0),
 active boolean not null default false, created_at timestamptz not null default now()
);
create unique index if not exists one_active_reward_rule on public.reward_rules(active) where active=true;
create table if not exists public.loyalty_cycles(
 id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id),
 rule_version_id uuid not null references public.reward_rules(id), paid_visit_count integer not null default 0 check(paid_visit_count>=0),
 status text not null default 'active' check(status in ('active','reward_available','completed','void')),
 created_at timestamptz not null default now(), completed_at timestamptz
);
create index if not exists cycles_member_idx on public.loyalty_cycles(member_id,created_at desc);
create table if not exists public.visit_transactions(
 id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id),
 staff_id uuid references public.staff_profiles(id), cycle_id uuid not null references public.loyalty_cycles(id),
 transaction_type text not null check(transaction_type in ('paid_visit','reward_redemption','visit_reversal')),
 transaction_status text not null default 'completed' check(transaction_status in ('completed','reversed')),
 idempotency_key uuid unique, notes text, created_at timestamptz not null default now()
);
create index if not exists visits_member_idx on public.visit_transactions(member_id,created_at desc);
create table if not exists public.rewards(
 id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id),
 cycle_id uuid not null unique references public.loyalty_cycles(id), reward_status text not null default 'available' check(reward_status in ('available','redeemed','expired','cancelled')),
 redeemed_by uuid references public.staff_profiles(id), redeemed_at timestamptz, created_at timestamptz not null default now()
);

insert into public.reward_rules(version,required_visits,reward_name,reward_description,active)
values(1,9,'One free haircut','Your 10th haircut is on us!',true) on conflict(version) do nothing;

-- No direct anonymous table access. All customer access is via narrowly scoped functions.
alter table public.members enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.loyalty_cycles enable row level security;
alter table public.visit_transactions enable row level security;
alter table public.rewards enable row level security;
alter table public.reward_rules enable row level security;
revoke all on public.members,public.staff_profiles,public.loyalty_cycles,public.visit_transactions,public.rewards,public.reward_rules from anon,authenticated;
grant select on public.staff_profiles to authenticated;
create policy staff_read_own_profile on public.staff_profiles for select to authenticated using(auth_user_id=auth.uid());

create or replace function public.is_active_staff() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.staff_profiles where auth_user_id=auth.uid() and status='active'); $$;
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.staff_profiles where auth_user_id=auth.uid() and status='active' and role='owner'); $$;

create or replace function public.register_member(p_name text,p_mobile text,p_member_code text,p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare m public.members; r public.reward_rules; c public.loyalty_cycles;
begin
 if length(trim(p_name))<2 or length(trim(p_name))>80 or p_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'invalid registration'; end if;
 insert into public.members(member_code,full_name,mobile_number,access_token_hash) values(p_member_code,trim(p_name),p_mobile,p_token_hash) returning * into m;
 select * into r from public.reward_rules where active=true limit 1;
 if r.id is null then raise exception 'no active reward rule'; end if;
 insert into public.loyalty_cycles(member_id,rule_version_id) values(m.id,r.id) returning * into c;
 return jsonb_build_object('member_code',m.member_code);
end $$;

create or replace function public.get_member_portal(p_token_hash text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare m public.members; c public.loyalty_cycles; rw public.rewards; hist jsonb;
begin
 select * into m from public.members where access_token_hash=p_token_hash and status='active';
 if m.id is null then return null; end if;
 select * into c from public.loyalty_cycles where member_id=m.id and status in ('active','reward_available') order by created_at desc limit 1;
 select * into rw from public.rewards where cycle_id=c.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'transaction_type',v.transaction_type,'created_at',v.created_at) order by v.created_at desc),'[]'::jsonb) into hist from public.visit_transactions v where v.member_id=m.id and v.transaction_status='completed';
 return jsonb_build_object('member',jsonb_build_object('full_name',m.full_name,'member_code',m.member_code,'status',m.status),'cycle',jsonb_build_object('paid_visit_count',c.paid_visit_count),'reward',case when rw.id is null then null else jsonb_build_object('status',rw.reward_status) end,'history',hist);
end $$;

create or replace function public.staff_lookup_member(p_token_hash text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare m public.members; c public.loyalty_cycles; rw public.rewards;
begin
 if not public.is_active_staff() then raise exception 'forbidden'; end if;
 select * into m from public.members where access_token_hash=p_token_hash and status='active'; if m.id is null then return null; end if;
 select * into c from public.loyalty_cycles where member_id=m.id and status in ('active','reward_available') order by created_at desc limit 1;
 select * into rw from public.rewards where cycle_id=c.id;
 return jsonb_build_object('id',m.id,'full_name',m.full_name,'member_code',m.member_code,'mobile_number',m.mobile_number,'paid_visit_count',c.paid_visit_count,'reward_status',coalesce(rw.reward_status,'not_unlocked'));
end $$;

create or replace function public.staff_member_directory() returns setof jsonb
language plpgsql security definer set search_path=public as $$
begin
 if not public.is_active_staff() then raise exception 'forbidden'; end if;
 return query select jsonb_build_object('id',m.id,'full_name',m.full_name,'mobile_number',m.mobile_number,'member_code',m.member_code,'created_at',m.created_at,'paid_visit_count',coalesce(c.paid_visit_count,0),'reward_status',coalesce(r.reward_status,'not_unlocked'))
 from public.members m left join lateral(select * from public.loyalty_cycles x where x.member_id=m.id and x.status in ('active','reward_available') order by x.created_at desc limit 1)c on true left join public.rewards r on r.cycle_id=c.id order by m.created_at desc;
end $$;

create or replace function public.award_paid_visit(p_member_id uuid,p_staff_id uuid,p_idempotency_key uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c public.loyalty_cycles; rule public.reward_rules; m public.members;
begin
 if not exists(select 1 from public.staff_profiles where id=p_staff_id and auth_user_id=auth.uid() and status='active') then raise exception 'forbidden'; end if;
 if exists(select 1 from public.visit_transactions where idempotency_key=p_idempotency_key) then raise exception 'duplicate transaction'; end if;
 select * into m from public.members where id=p_member_id and status='active' for update; if m.id is null then raise exception 'member unavailable'; end if;
 select * into c from public.loyalty_cycles where member_id=m.id and status='active' order by created_at desc limit 1 for update; if c.id is null then raise exception 'reward must be redeemed first'; end if;
 select * into rule from public.reward_rules where id=c.rule_version_id;
 if c.paid_visit_count>=rule.required_visits then raise exception 'reward must be redeemed first'; end if;
 update public.loyalty_cycles set paid_visit_count=paid_visit_count+1,status=case when paid_visit_count+1>=rule.required_visits then 'reward_available' else 'active' end where id=c.id returning * into c;
 insert into public.visit_transactions(member_id,staff_id,cycle_id,transaction_type,idempotency_key) values(m.id,p_staff_id,c.id,'paid_visit',p_idempotency_key);
 if c.paid_visit_count>=rule.required_visits then insert into public.rewards(member_id,cycle_id) values(m.id,c.id); end if;
 return jsonb_build_object('member_id',m.id,'paid_visit_count',c.paid_visit_count,'reward_available',c.status='reward_available');
end $$;

create or replace function public.redeem_member_reward(p_member_id uuid,p_staff_id uuid,p_idempotency_key uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c public.loyalty_cycles; rw public.rewards; m public.members; rule public.reward_rules; nr public.reward_rules;
begin
 if not exists(select 1 from public.staff_profiles where id=p_staff_id and auth_user_id=auth.uid() and status='active') then raise exception 'forbidden'; end if;
 if exists(select 1 from public.visit_transactions where idempotency_key=p_idempotency_key) then raise exception 'duplicate transaction'; end if;
 select * into m from public.members where id=p_member_id and status='active' for update; if m.id is null then raise exception 'member unavailable'; end if;
 select * into c from public.loyalty_cycles where member_id=m.id and status='reward_available' order by created_at desc limit 1 for update; if c.id is null then raise exception 'no reward'; end if;
 select * into rw from public.rewards where cycle_id=c.id and reward_status='available' for update; if rw.id is null then raise exception 'already redeemed'; end if;
 update public.rewards set reward_status='redeemed',redeemed_by=p_staff_id,redeemed_at=now() where id=rw.id;
 insert into public.visit_transactions(member_id,staff_id,cycle_id,transaction_type,idempotency_key) values(m.id,p_staff_id,c.id,'reward_redemption',p_idempotency_key);
 update public.loyalty_cycles set status='completed',completed_at=now() where id=c.id;
 select * into nr from public.reward_rules where active=true limit 1;
 insert into public.loyalty_cycles(member_id,rule_version_id) values(m.id,nr.id);
 return jsonb_build_object('redeemed',true,'new_cycle_count',0);
end $$;

revoke all on function public.register_member(text,text,text,text) from public,authenticated;
grant execute on function public.register_member(text,text,text,text) to anon;
revoke all on function public.get_member_portal(text) from public,authenticated;
grant execute on function public.get_member_portal(text) to anon,authenticated;
revoke all on function public.staff_lookup_member(text),public.staff_member_directory(),public.award_paid_visit(uuid,uuid,uuid),public.redeem_member_reward(uuid,uuid,uuid) from public,anon;
grant execute on function public.staff_lookup_member(text),public.staff_member_directory(),public.award_paid_visit(uuid,uuid,uuid),public.redeem_member_reward(uuid,uuid,uuid) to authenticated;
grant execute on function public.is_active_staff(),public.is_owner() to authenticated;
