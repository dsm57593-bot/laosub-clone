create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reference text not null unique,
  plan text not null check (plan in ('plus', 'pro')),
  billing_period text not null check (billing_period in ('monthly', 'yearly')),
  amount_lak integer not null check (amount_lak > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'cancelled')),
  slip_path text not null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists payments_user_created_at_idx
  on public.payments (user_id, created_at desc);
create index if not exists payments_status_created_at_idx
  on public.payments (status, created_at desc);

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant all on public.payments to service_role;

drop policy if exists "Users can read own payments" on public.payments;
create policy "Users can read own payments"
  on public.payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('slips', 'slips', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can upload own payment slips" on storage.objects;
create policy "Users can upload own payment slips"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'slips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can read own payment slips" on storage.objects;
create policy "Users can read own payment slips"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'slips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete own payment slips" on storage.objects;
create policy "Users can delete own payment slips"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'slips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.admin_review_payment(p_payment_id uuid, p_action text)
returns table(payment_id uuid, status text, plan text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_current_expiry timestamptz;
  v_new_expiry timestamptz;
  v_duration_days integer;
  v_new_status text;
begin
  if p_action not in ('approve', 'cancel') then
    raise exception using errcode = '22023', message = 'INVALID_PAYMENT_ACTION';
  end if;

  select p.*
    into v_payment
    from public.payments as p
    where p.id = p_payment_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'PAYMENT_NOT_FOUND';
  end if;

  if v_payment.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'PAYMENT_NOT_PENDING';
  end if;

  if p_action = 'approve' then
    select profile.expires_at
      into v_current_expiry
      from public.profiles as profile
      where profile.id = v_payment.user_id
      for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'PROFILE_NOT_FOUND';
    end if;

    v_duration_days := case when v_payment.billing_period = 'yearly' then 365 else 30 end;
    v_new_expiry := greatest(coalesce(v_current_expiry, now()), now())
      + make_interval(days => v_duration_days);

    update public.profiles
      set plan = v_payment.plan, expires_at = v_new_expiry, updated_at = now()
      where id = v_payment.user_id;
    v_new_status := 'approved';
  else
    v_new_status := 'cancelled';
  end if;

  update public.payments
    set status = v_new_status, reviewed_at = now()
    where id = p_payment_id;

  return query select p_payment_id, v_new_status, v_payment.plan, v_new_expiry;
end;
$$;

revoke all on function public.admin_review_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_review_payment(uuid, text) to service_role;
