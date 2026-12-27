create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'plus', 'pro')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  plan text not null check (plan in ('plus', 'pro')),
  duration_days integer not null check (duration_days in (30, 365)),
  is_used boolean not null default false,
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.vouchers enable row level security;
revoke all on public.vouchers from anon, authenticated;
grant all on public.vouchers to service_role;

create or replace function public.redeem_voucher(p_code text, p_user_id uuid)
returns table(plan text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voucher_plan text;
  v_duration_days integer;
  v_current_expiry timestamptz;
  v_new_expiry timestamptz;
begin
  select v.plan, v.duration_days
    into v_voucher_plan, v_duration_days
    from public.vouchers as v
    where v.code = upper(trim(p_code))
      and v.is_used = false
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'VOUCHER_INVALID';
  end if;

  select p.expires_at
    into v_current_expiry
    from public.profiles as p
    where p.id = p_user_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'PROFILE_NOT_FOUND';
  end if;

  v_new_expiry := greatest(coalesce(v_current_expiry, now()), now())
    + make_interval(days => v_duration_days);

  update public.vouchers
    set is_used = true, used_by = p_user_id, used_at = now()
    where code = upper(trim(p_code));

  update public.profiles
    set plan = v_voucher_plan, expires_at = v_new_expiry, updated_at = now()
    where id = p_user_id;

  return query select v_voucher_plan, v_new_expiry;
end;
$$;

revoke all on function public.redeem_voucher(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_voucher(text, uuid) to service_role;
