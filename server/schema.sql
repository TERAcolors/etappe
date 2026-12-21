-- etappe trip server (Supabase / Postgres)
-- One row per item (place, day, note, ...), so two phones and an assistant can edit at the same time.
-- Phones never touch the tables: they call the public.etappe_* functions with a secret device token.
create schema if not exists etappe;
revoke all on schema etappe from public;

create table etappe.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  version bigint not null default 0,
  created_at timestamptz not null default now()
);
create table etappe.devices (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references etappe.trips on delete cascade,
  name text not null,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index on etappe.devices (trip_id);
create table etappe.invites (
  code_hash bytea primary key,
  trip_id uuid not null references etappe.trips on delete cascade,
  name text not null,
  expires_at timestamptz not null
);
create index on etappe.invites (trip_id);
create table etappe.items (
  trip_id uuid not null references etappe.trips on delete cascade,
  kind text not null check (kind in ('spots','sights','days','guide','doc','fixed','must','active','own','settings','trip','ferry','fixpts','ownSights','sightNote','dayCfg','pack')),
  key text not null check (key ~ '^[^<>"''&]{1,120}$'),
  value jsonb,
  deleted boolean not null default false,
  version bigint not null default 0,
  updated_by text not null default 'Claude',
  updated_at timestamptz not null default now(),
  primary key (trip_id, kind, key),
  check (deleted or value is not null),
  check (deleted or kind not in ('spots','sights','own','ownSights') or
    coalesce(jsonb_typeof(value->'lat') = 'number' and jsonb_typeof(value->'lon') = 'number' and value->>'id' = key and jsonb_typeof(value->'n') = 'string', false))
);
create index on etappe.items (trip_id, version);
create table etappe.history (
  seq bigint generated always as identity primary key,
  trip_id uuid not null references etappe.trips on delete cascade,
  batch bigint not null default txid_current(),
  kind text not null, key text not null,
  old_value jsonb, old_deleted boolean not null,
  changed_by text not null, changed_at timestamptz not null default now()
);
create index on etappe.history (trip_id, seq);

alter table etappe.trips enable row level security;
alter table etappe.devices enable row level security;
alter table etappe.invites enable row level security;
alter table etappe.items enable row level security;
alter table etappe.history enable row level security;

-- Every write gets the next trip version (the row lock keeps versions in commit order) and leaves a history entry.
create function etappe.stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  update etappe.trips set version = version + 1 where id = new.trip_id returning version into new.version;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    insert into etappe.history (trip_id, kind, key, old_value, old_deleted, changed_by) values (new.trip_id, new.kind, new.key, null, true, new.updated_by);
  else
    insert into etappe.history (trip_id, kind, key, old_value, old_deleted, changed_by) values (new.trip_id, new.kind, new.key, old.value, old.deleted, new.updated_by);
  end if;
  return new;
end $$;
create trigger stamp_insert before insert on etappe.items for each row execute function etappe.stamp();
create trigger stamp_update before update on etappe.items for each row execute function etappe.stamp();

create function etappe.put(p_trip uuid, p_kind text, p_key text, p_value jsonb, p_by text default 'Claude') returns void
language plpgsql set search_path = '' as $$
begin
  update etappe.items set value = p_value, deleted = false, updated_by = p_by
    where trip_id = p_trip and kind = p_kind and key = p_key and (deleted or value is distinct from p_value);
  if not found and not exists (select 1 from etappe.items where trip_id = p_trip and kind = p_kind and key = p_key) then
    insert into etappe.items (trip_id, kind, key, value, updated_by) values (p_trip, p_kind, p_key, p_value, p_by);
  end if;
end $$;
-- Change only some fields of an item
create function etappe.patch(p_trip uuid, p_kind text, p_key text, p_fields jsonb, p_by text default 'Claude') returns void
language plpgsql set search_path = '' as $$
begin
  perform etappe.put(p_trip, p_kind, p_key,
    coalesce((select value from etappe.items where trip_id = p_trip and kind = p_kind and key = p_key and not deleted), '{}'::jsonb) || p_fields, p_by);
end $$;
create function etappe.remove(p_trip uuid, p_kind text, p_key text, p_by text default 'Claude') returns void
language sql set search_path = '' as $$
  update etappe.items set deleted = true, updated_by = p_by where trip_id = p_trip and kind = p_kind and key = p_key and not deleted;
$$;
-- Take back the last change set (one transaction) of an author
create function etappe.undo(p_trip uuid, p_author text default 'Claude') returns int
language plpgsql set search_path = '' as $$
declare b bigint; h record; n int := 0;
begin
  select batch into b from etappe.history where trip_id = p_trip and changed_by = p_author order by seq desc limit 1;
  if b is null then return 0; end if;
  for h in select * from etappe.history where trip_id = p_trip and batch = b order by seq desc loop
    update etappe.items set value = coalesce(h.old_value, value), deleted = h.old_deleted, updated_by = 'undo'
      where trip_id = p_trip and kind = h.kind and key = h.key;
    n := n + 1;
  end loop;
  delete from etappe.history where trip_id = p_trip and batch = b;
  return n;
end $$;
-- One-time invite for a phone; returns the code
create function etappe.invite(p_trip uuid, p_name text, p_valid interval default '2 days') returns text
language plpgsql set search_path = '' as $$
declare c text := replace(gen_random_uuid()::text, '-', '');
begin
  delete from etappe.invites where expires_at < now();
  insert into etappe.invites values (sha256(convert_to(c, 'UTF8')), p_trip, left(p_name, 40), now() + p_valid);
  return c;
end $$;
create function etappe.device(p_token text) returns etappe.devices
language plpgsql set search_path = '' as $$
declare d etappe.devices;
begin
  update etappe.devices set seen_at = now() where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) returning * into d;
  if d.id is null then raise exception 'unknown device' using errcode = '28000'; end if;
  return d;
end $$;
revoke all on all functions in schema etappe from public;

-- ===== Public API for the app =====
create function public.etappe_join(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i etappe.invites; t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from etappe.invites where code_hash = sha256(convert_to(coalesce(p_code, ''), 'UTF8')) and expires_at > now() returning * into i;
  if i.trip_id is null then raise exception 'invite invalid or used' using errcode = '28000'; end if;
  insert into etappe.devices (trip_id, name, token_hash) values (i.trip_id, i.name, sha256(convert_to(t, 'UTF8')));
  return jsonb_build_object('token', t, 'name', i.name);
end $$;
create function public.etappe_invite(p_token text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare d etappe.devices := etappe.device(p_token);
begin return etappe.invite(d.trip_id, p_name); end $$;
create function public.etappe_pull(p_token text, p_since bigint default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d etappe.devices := etappe.device(p_token);
begin
  return (select jsonb_build_object('version', t.version, 'items', coalesce((
      select jsonb_agg(jsonb_build_object('k', i.kind, 'id', i.key, 'v', i.value, 'del', i.deleted, 'by', i.updated_by, 'ver', i.version) order by i.version)
      from etappe.items i where i.trip_id = t.id and i.version > p_since), '[]'::jsonb))
    from etappe.trips t where t.id = d.trip_id);
end $$;
create function public.etappe_push(p_token text, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d etappe.devices := etappe.device(p_token); x jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 3000 or pg_column_size(p_items) > 3000000 then raise exception 'too much data'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    if coalesce((x->>'del')::boolean, false) then perform etappe.remove(d.trip_id, x->>'k', x->>'id', d.name);
    else perform etappe.put(d.trip_id, x->>'k', x->>'id', x->'v', d.name); end if;
  end loop;
  return jsonb_build_object('ok', true);
end $$;
create function public.etappe_leave(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare d etappe.devices := etappe.device(p_token);
begin delete from etappe.devices where id = d.id; end $$;
revoke all on function public.etappe_join(text), public.etappe_invite(text, text), public.etappe_pull(text, bigint), public.etappe_push(text, jsonb), public.etappe_leave(text) from public;
grant execute on function public.etappe_join(text), public.etappe_invite(text, text), public.etappe_pull(text, bigint), public.etappe_push(text, jsonb), public.etappe_leave(text) to anon;
