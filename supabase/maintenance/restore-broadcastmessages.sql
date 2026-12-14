-- Optional manual reversal: restore only the empty table and the inspected access rules.
-- Run as the original owner with psql -X -v ON_ERROR_STOP=1 and a verified
-- broadcast_admin_email variable. This script must fail if the table already exists.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

create table public.broadcastmessages (
  id uuid not null default gen_random_uuid(),
  title text not null,
  body text not null,
  target text not null,
  createdat timestamp without time zone default now(),
  starts_at timestamp with time zone default now(),
  ends_at timestamp with time zone,
  constraint broadcastmessages_pkey primary key (id),
  constraint broadcastmessages_target_check check (target in ('all', 'inactive30', 'active'))
);

alter table public.broadcastmessages enable row level security;
revoke all on table public.broadcastmessages from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.broadcastmessages to anon, authenticated, service_role;

create policy "Read broadcasts" on public.broadcastmessages for select using (true);
create policy "Todos podem ver broadcasts" on public.broadcastmessages for select using (true);
create policy "Todos leem broadcasts" on public.broadcastmessages for select using (true);
create policy "Insert broadcasts" on public.broadcastmessages for insert
  with check (exists (
    select 1 from public.userprofiles
    where id = auth.uid() and email = :'broadcast_admin_email'
  ));
create policy "Apenas admin pode criar broadcasts" on public.broadcastmessages for insert
  with check ((auth.jwt() ->> 'email') = :'broadcast_admin_email');
create policy "Admins criam broadcasts" on public.broadcastmessages for insert
  with check ((auth.jwt() ->> 'email') = :'broadcast_admin_email' or exists (
    select 1 from public.userprofiles where id = auth.uid() and is_super_admin
  ));
commit;
