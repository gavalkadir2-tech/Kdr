-- Sürü: bulut senkronu şeması (Supabase projesi "suru" üzerinde uygulandı)

create schema if not exists private;
grant usage on schema private to authenticated;

create table public.farms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.farm_members (
  farm_id uuid not null references public.farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'uye' check (role in ('sahip','uye')),
  created_at timestamptz not null default now(),
  primary key (farm_id, user_id)
);
create index on public.farm_members(user_id);

create or replace function private.is_farm_member(f uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.farm_members m where m.farm_id = f and m.user_id = (select auth.uid()))
$$;

-- Genel senkron tablosu: her yerel kayıt tbl + id ile, içeriği jsonb.
create sequence public.records_seq;
create table public.records (
  id uuid primary key,
  farm_id uuid not null references public.farms(id) on delete cascade,
  tbl text not null,
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  seq bigint not null default nextval('public.records_seq'),
  updated_by uuid default auth.uid()
);
create index records_farm_seq on public.records(farm_id, seq);

create or replace function public.records_bump_seq() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.seq := nextval('public.records_seq');
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger records_bump before update on public.records for each row execute function public.records_bump_seq();

alter table public.farms enable row level security;
alter table public.farm_members enable row level security;
alter table public.records enable row level security;

create policy "uye ciftligi gorur" on public.farms for select to authenticated using (private.is_farm_member(id));
create policy "sahip ciftligi gunceller" on public.farms for update to authenticated
  using (exists (select 1 from public.farm_members m where m.farm_id = id and m.user_id = (select auth.uid()) and m.role = 'sahip'));
create policy "uye uyeleri gorur" on public.farm_members for select to authenticated using (private.is_farm_member(farm_id));
create policy "kendi uyeligini siler" on public.farm_members for delete to authenticated using (user_id = (select auth.uid()));
create policy "uye kayitlari okur" on public.records for select to authenticated using (private.is_farm_member(farm_id));
create policy "uye kayit ekler" on public.records for insert to authenticated with check (private.is_farm_member(farm_id));
create policy "uye kayit gunceller" on public.records for update to authenticated
  using (private.is_farm_member(farm_id)) with check (private.is_farm_member(farm_id));

create or replace function public.create_farm(farm_name text) returns public.farms
language plpgsql security definer set search_path = '' as $$
declare f public.farms;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  insert into public.farms(name, created_by) values (farm_name, auth.uid()) returning * into f;
  insert into public.farm_members(farm_id, user_id, role) values (f.id, auth.uid(), 'sahip');
  return f;
end $$;

create or replace function public.join_farm(code text) returns public.farms
language plpgsql security definer set search_path = '' as $$
declare f public.farms;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  select * into f from public.farms where invite_code = upper(trim(code));
  if f.id is null then raise exception 'Davet kodu bulunamadı'; end if;
  insert into public.farm_members(farm_id, user_id) values (f.id, auth.uid()) on conflict do nothing;
  return f;
end $$;

-- Toplu gönderim, son yazan kazanır (updated_at'e göre)
create or replace function public.sync_push(p_farm uuid, p_rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if not private.is_farm_member(p_farm) then raise exception 'Bu çiftliğe erişiminiz yok'; end if;
  insert into public.records(id, farm_id, tbl, data, deleted, updated_at)
  select (r->>'id')::uuid, p_farm, r->>'tbl', r->'data', coalesce((r->>'deleted')::boolean, false), (r->>'updated_at')::timestamptz
  from jsonb_array_elements(p_rows) r
  on conflict (id) do update
    set data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at, tbl = excluded.tbl
    where public.records.updated_at < excluded.updated_at and public.records.farm_id = p_farm;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.create_farm(text), public.join_farm(text), public.sync_push(uuid, jsonb), private.is_farm_member(uuid) from anon, public;
grant execute on function public.create_farm(text), public.join_farm(text), public.sync_push(uuid, jsonb), private.is_farm_member(uuid) to authenticated;
