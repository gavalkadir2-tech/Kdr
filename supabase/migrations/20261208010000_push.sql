-- Web push abonelikleri ve sunucu ayarları; günlük hatırlatma cron işi
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "kendi aboneligini gorur" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "kendi aboneligini ekler" on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_farm_member(farm_id));
create policy "kendi aboneligini gunceller" on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.is_farm_member(farm_id));
create policy "kendi aboneligini siler" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- VAPID anahtarları (edge fonksiyonu ilk çağrıda üretir) ve cron sırrı. Yalnızca service role erişir.
create table private.config (key text primary key, value text not null);
alter table private.config enable row level security;
insert into private.config values ('cron_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
grant usage on schema private to service_role;
grant select, insert, update on private.config to service_role;

create or replace function public.srv_get_config(k text) returns text
language sql stable security definer set search_path = '' as $$ select value from private.config where key = k $$;
create or replace function public.srv_set_config(k text, v text) returns void
language sql security definer set search_path = '' as $$
  insert into private.config(key, value) values (k, v) on conflict (key) do nothing $$;
revoke execute on function public.srv_get_config(text), public.srv_set_config(text, text) from public, anon, authenticated;
grant execute on function public.srv_get_config(text), public.srv_set_config(text, text) to service_role;

-- Her sabah 07:00 (TR) = 04:00 UTC
select cron.schedule('gunluk-hatirlatma', '0 4 * * *', $$
  select net.http_post(
    'https://bwaxbfdsxcllpyvghtbk.supabase.co/functions/v1/reminders', '{}'::jsonb, '{}'::jsonb,
    jsonb_build_object('Content-Type','application/json','x-cron-secret',(select value from private.config where key='cron_secret')),
    60000)
$$);
