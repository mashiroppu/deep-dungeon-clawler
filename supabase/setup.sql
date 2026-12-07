-- =====================================================================
-- Player ID & item transfer schema
-- Run this in the Supabase dashboard: SQL Editor -> New query -> paste -> Run
-- Idempotent: safe to run multiple times (uses IF NOT EXISTS / OR REPLACE).
-- =====================================================================

-- ----- Tables -----

create table if not exists public.players (
    id          text primary key,           -- lowercase canonical player ID
    secret      text not null,              -- per-save UUID; never exposed via API
    profile     jsonb not null default '{}',-- {name, class, lvl}
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create table if not exists public.transfers (
    id          uuid primary key default gen_random_uuid(),
    from_id     text not null references public.players(id),
    to_id       text not null references public.players(id),
    item        jsonb not null,
    created_at  timestamptz not null default now(),
    claimed_at  timestamptz                 -- null = still in transit
);

create index if not exists transfers_to_unclaimed_idx
    on public.transfers (to_id) where claimed_at is null;

-- ----- Lock down direct access -----
-- No policies are created at all, so with RLS enabled every direct
-- select/insert/update/delete from the anon key is denied. All access
-- goes through the security-definer RPC functions below.

alter table public.players   enable row level security;
alter table public.transfers enable row level security;

-- Shared profile sanitizer: whitelisted keys, hard length caps, safe int
-- coercion (regex-guarded so hostile input can't raise inside the cast)
create or replace function public.clean_profile(p jsonb)
returns jsonb
language sql
immutable
as $$
    select jsonb_build_object(
        'name',  left(coalesce(p->>'name', ''), 32),
        'class', left(coalesce(p->>'class', ''), 24),
        'lvl',   case when coalesce(p->>'lvl', '') ~ '^\d{1,4}$'
                      then greatest(1, least((p->>'lvl')::int, 9999))
                      else 1 end
    );
$$;


-- ----- RPC functions -----
-- All security definer: they run as the creating user (postgres), which
-- bypasses RLS. They validate the per-player secret themselves.

-- Register a player ID. Idempotent for the same secret: retrying after a
-- network failure is safe. Returns {ok:true} or {ok:false,error:...}.
create or replace function public.register_player(p_id text, p_secret text, p_profile jsonb default '{}')
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id text := lower(trim(p_id));
    v_secret text;
begin
    if v_id !~ '^[a-z0-9_-]{3,16}$' then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    if length(coalesce(p_secret, '')) < 16 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;

    select secret into v_secret from public.players where id = v_id;
    if found then
        if v_secret = p_secret then
            return json_build_object('ok', true, 'id', v_id, 'existing', true);
        end if;
        return json_build_object('ok', false, 'error', 'taken');
    end if;

    insert into public.players (id, secret, profile)
    values (v_id, p_secret, public.clean_profile(p_profile));
    return json_build_object('ok', true, 'id', v_id, 'existing', false);
exception
    -- Two clients racing the same ID: one wins, the other gets a clean
    -- "taken" instead of an opaque HTTP 500
    when unique_violation then
        return json_build_object('ok', false, 'error', 'taken');
end;
$$;

-- Search players by partial ID match. Returns public profile data only —
-- never the secret. Open to everyone (it's just a directory).
create or replace function public.search_players(p_q text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_q text := lower(trim(p_q));
begin
    if length(v_q) < 2 then
        return json_build_object('ok', false, 'error', 'too_short');
    end if;
    -- Escape LIKE metacharacters so the query is a literal substring match
    v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
    return json_build_object('ok', true, 'players', coalesce((
        select json_agg(row_to_json(x) order by x.id) from (
            select id, profile, updated_at
            from public.players
            where id like '%' || v_q || '%' escape '\'
            order by id
            limit 10
        ) x
    ), '[]'::json));
end;
$$;

-- Update the caller's public profile (name/class/level). Secret-gated.
-- The profile is rebuilt server-side from whitelisted keys with hard length
-- caps: client-side caps mean nothing against direct RPC calls, and search
-- results carry this jsonb to every player.
create or replace function public.update_profile(p_id text, p_secret text, p_profile jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
    update public.players
    set profile = public.clean_profile(p_profile), updated_at = now()
    where id = lower(trim(p_id)) and secret = p_secret;
    if not found then
        return json_build_object('ok', false, 'error', 'auth');
    end if;
    return json_build_object('ok', true);
end;
$$;

-- Item plausibility check. The client rebuilds received items with
-- normalizeImportedItem, which validates shape but trusts numeric magnitudes —
-- so this is the only place a fabricated god-item ({atk: 1e9}) can be stopped.
-- Bounds are deliberately generous, far above anything the generator produces.
create or replace function public.item_shape_ok(p_item jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
    v_stats jsonb;
    v_entry jsonb;
    v_key text;
    v_val jsonb;
begin
    if p_item is null or jsonb_typeof(p_item) <> 'object' then
        return false;
    end if;
    -- stats: required, 1-12 entries of {identifier: finite number}.
    -- Bounds must stay above what balance.js knobs (loot.statRollCaps etc.)
    -- can produce — raise them if those knobs grow.
    v_stats := p_item -> 'stats';
    if v_stats is null or jsonb_typeof(v_stats) <> 'array' then
        return false;
    end if;
    if jsonb_array_length(v_stats) < 1 or jsonb_array_length(v_stats) > 12 then
        return false;
    end if;
    for v_entry in select * from jsonb_array_elements(v_stats) loop
        if jsonb_typeof(v_entry) <> 'object' then
            return false;
        end if;
        for v_key, v_val in select * from jsonb_each(v_entry) loop
            if v_key !~ '^[a-zA-Z][a-zA-Z0-9_]{0,23}$' then
                return false;
            end if;
            if jsonb_typeof(v_val) <> 'number' then
                return false;
            end if;
            if abs((v_val #>> '{}')::numeric) > 10000000 then
                return false;
            end if;
        end loop;
    end loop;
    -- affixes: optional, <=8 entries; values are percents/multipliers, kept small.
    -- Generated items serialize unused pair fields as JSON null — ->> returns
    -- NULL for both absent keys and JSON null, so "is not null" treats them
    -- identically (key existence via ? would wrongly reject nulls)
    if p_item ? 'affixes' and jsonb_typeof(p_item -> 'affixes') <> 'null' then
        if jsonb_typeof(p_item -> 'affixes') <> 'array' then
            return false;
        end if;
        if jsonb_array_length(p_item -> 'affixes') > 8 then
            return false;
        end if;
        for v_entry in select * from jsonb_array_elements(p_item -> 'affixes') loop
            if jsonb_typeof(v_entry) <> 'object' then
                return false;
            end if;
            if jsonb_typeof(v_entry -> 'key') <> 'string'
               or (v_entry ->> 'key') !~ '^[a-zA-Z][a-zA-Z0-9_]{0,39}$' then
                return false;
            end if;
            foreach v_key in array array['value', 'pairValue'] loop
                if (v_entry ->> v_key) is not null
                   and (jsonb_typeof(v_entry -> v_key) <> 'number'
                        or abs((v_entry ->> v_key)::numeric) > 10000) then
                    return false;
                end if;
            end loop;
            if (v_entry ->> 'pairKey') is not null
               and (jsonb_typeof(v_entry -> 'pairKey') <> 'string'
                    or (v_entry ->> 'pairKey') !~ '^[a-zA-Z][a-zA-Z0-9_]{0,39}$') then
                return false;
            end if;
        end loop;
    end if;
    -- tags: <=3 short strings
    if p_item ? 'tags' and jsonb_typeof(p_item -> 'tags') <> 'null' then
        if jsonb_typeof(p_item -> 'tags') <> 'array' then
            return false;
        end if;
        if jsonb_array_length(p_item -> 'tags') > 3 then
            return false;
        end if;
        for v_entry in select * from jsonb_array_elements(p_item -> 'tags') loop
            if jsonb_typeof(v_entry) <> 'string' or length(v_entry #>> '{}') > 9 then
                return false;
            end if;
        end loop;
    end if;
    -- string fields: bounded length (NULL = absent, skipped)
    foreach v_key in array array['type', 'rarity', 'category', 'attribute', 'customName'] loop
        if (p_item ->> v_key) is not null
           and (jsonb_typeof(p_item -> v_key) <> 'string' or length(p_item ->> v_key) > 60) then
            return false;
        end if;
    end loop;
    -- numeric fields: bounded magnitude (NULL = absent, skipped)
    foreach v_key in array array['lvl', 'tier', 'value', 'nameColor', 'iconColor', 'goldTier', 'lvUps', 'lvBase'] loop
        if (p_item ->> v_key) is not null
           and (jsonb_typeof(p_item -> v_key) <> 'number'
                or abs((p_item ->> v_key)::numeric) > 10000000) then
            return false;
        end if;
    end loop;
    return true;
end;
$$;

-- Send an item. Secret-gated, rate-limited, size-capped.
create or replace function public.send_item(p_from text, p_secret text, p_to text, p_item jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_from text := lower(trim(p_from));
    v_to text := lower(trim(p_to));
    v_today int;
    v_transfer uuid;
begin
    -- Sender must exist and own the secret
    if not exists (select 1 from public.players where id = v_from and secret = p_secret) then
        return json_build_object('ok', false, 'error', 'auth');
    end if;
    -- Recipient must exist, and sending to yourself is pointless
    if v_from = v_to then
        return json_build_object('ok', false, 'error', 'self');
    end if;
    if not exists (select 1 from public.players where id = v_to) then
        return json_build_object('ok', false, 'error', 'no_recipient');
    end if;
    -- Rate limit: 20 items per sender per rolling 24h
    select count(*) into v_today from public.transfers
    where from_id = v_from and created_at > now() - interval '24 hours';
    if v_today >= 20 then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;
    -- Recipient flood cap: 50 unclaimed items per inbox. Sybil senders can't
    -- bury a victim in junk beyond this, and it bounds table growth
    if (select count(*) from public.transfers where to_id = v_to and claimed_at is null) >= 50 then
        return json_build_object('ok', false, 'error', 'inbox_full');
    end if;
    -- Payload cap + plausibility: reject bloat, malformed shapes, and
    -- fabricated magnitudes (see item_shape_ok)
    if p_item is null or length(p_item::text) > 8000 or not public.item_shape_ok(p_item) then
        return json_build_object('ok', false, 'error', 'bad_item');
    end if;

    insert into public.transfers (from_id, to_id, item)
    values (v_from, v_to, p_item)
    returning id into v_transfer;
    return json_build_object('ok', true, 'transfer', v_transfer);
end;
$$;

-- List the caller's unclaimed incoming transfers. Secret-gated.
create or replace function public.inbox(p_id text, p_secret text)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
    if not exists (select 1 from public.players where id = lower(trim(p_id)) and secret = p_secret) then
        return json_build_object('ok', false, 'error', 'auth');
    end if;
    return json_build_object('ok', true, 'items', coalesce((
        select json_agg(row_to_json(x) order by x.created_at desc) from (
            select t.id, t.from_id, t.item, t.created_at
            from public.transfers t
            where t.to_id = lower(trim(p_id)) and t.claimed_at is null
            order by t.created_at desc
            limit 50
        ) x
    ), '[]'::json));
end;
$$;

-- Claim one transfer. Atomically marks it claimed exactly once — the
-- "where claimed_at is null" guard makes double-claiming impossible.
create or replace function public.claim_item(p_id text, p_secret text, p_transfer uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_item jsonb;
begin
    if not exists (select 1 from public.players where id = lower(trim(p_id)) and secret = p_secret) then
        return json_build_object('ok', false, 'error', 'auth');
    end if;
    update public.transfers
    set claimed_at = now()
    where id = p_transfer
      and to_id = lower(trim(p_id))
      and claimed_at is null
    returning item into v_item;
    if not found then
        return json_build_object('ok', false, 'error', 'not_found');
    end if;
    return json_build_object('ok', true, 'item', v_item);
end;
$$;

-- Make sure the anon role can call the functions (table access stays denied).
grant execute on function public.register_player(text, text, jsonb) to anon;
grant execute on function public.search_players(text) to anon;
grant execute on function public.update_profile(text, text, jsonb) to anon;
grant execute on function public.send_item(text, text, text, jsonb) to anon;
grant execute on function public.inbox(text, text) to anon;
grant execute on function public.claim_item(text, text, uuid) to anon;

-- =====================================================================
-- Cloud save lockdown
-- The pre-existing `saves` table was directly accessible with the anon key,
-- which means anyone could enumerate EVERY save (and every transfer secret
-- inside them). RLS with zero policies denies all direct access; saves move
-- to RPC, which preserves the original capability model: the unguessable
-- save UUID is the credential, knowing it grants read/write, and there is
-- no way to list or enumerate IDs.
-- =====================================================================

alter table public.saves enable row level security;

-- The upsert in save_game needs a unique constraint on id. The original
-- table almost certainly has one (PostgREST merge-duplicates required it),
-- but guarantee it — redundant if a PK already exists.
create unique index if not exists saves_id_uidx on public.saves (id);

create or replace function public.save_game(p_id text, p_data jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
    -- IDs are client-generated UUIDs (or a timestamp+random fallback):
    -- validate shape loosely, never the content
    if p_id is null or length(p_id) < 16 or length(p_id) > 64 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    -- Generous cap: real saves are small JSON even with full inventories.
    -- This bounds storage abuse per row.
    if p_data is null or length(p_data::text) > 512000 then
        return json_build_object('ok', false, 'error', 'too_large');
    end if;
    insert into public.saves (id, data, updated_at)
    values (p_id, p_data, now())
    on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at;
    return json_build_object('ok', true);
end;
$$;

create or replace function public.load_game(p_id text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_data jsonb;
begin
    if p_id is null or length(p_id) < 16 or length(p_id) > 64 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    select data into v_data from public.saves where id = p_id;
    if not found then
        return json_build_object('ok', false, 'error', 'not_found');
    end if;
    return json_build_object('ok', true, 'data', v_data);
end;
$$;

grant execute on function public.save_game(text, jsonb) to anon;
grant execute on function public.load_game(text) to anon;
