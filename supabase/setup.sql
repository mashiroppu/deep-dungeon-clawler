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
            if abs((v_val #>> '{}')::numeric) > 1000000000000000 then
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
        if jsonb_array_length(p_item -> 'affixes') > 16 then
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
            if jsonb_typeof(v_entry) <> 'string' or length(v_entry #>> '{}') > 64 then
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
                or abs((p_item ->> v_key)::numeric) > 1000000000000000) then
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

-- On a fresh project the table does not exist yet (the original was created
-- out-of-band before this script was written). IF NOT EXISTS makes this a
-- no-op on production, where the live table keeps its real shape.
create table if not exists public.saves (
    id          text primary key,
    data        jsonb not null default '{}',
    updated_at  timestamptz not null default now()
);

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
    if p_data is null or length(p_data::text) > 8388608 then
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

-- =====================================================================
-- Unclaimed-transfer count (badge / arrival notification)
-- Lightweight secret-gated count — the badge polls this instead of the
-- full inbox payload.
-- =====================================================================
create or replace function public.inbox_count(p_id text, p_secret text)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
    if not exists (select 1 from public.players where id = lower(trim(p_id)) and secret = p_secret) then
        return json_build_object('ok', false, 'error', 'auth');
    end if;
    return json_build_object('ok', true, 'count', (
        select count(*) from public.transfers
        where to_id = lower(trim(p_id)) and claimed_at is null
    ));
end;
$$;
grant execute on function public.inbox_count(text, text) to anon;

-- =====================================================================
-- Server-side save validation (anti-cheat)
-- The client alone can never be trusted: anyone can call save_game with
-- crafted JSON. This validates STRUCTURE and PLAUSIBLE MAGNITUDES — the
-- same philosophy as item_shape_ok: bounds are generous, far above
-- anything legit play produces, so honest saves always pass and only
-- fabricated/absurd data is rejected.
-- =====================================================================

alter table public.saves add column if not exists suspicion int not null default 0;

-- Parse a game-state string field; returns NULL unless it is a JSON object.
create or replace function public._save_obj(p jsonb, p_key text)
returns jsonb
language plpgsql
immutable
as $$
declare
    v_raw text;
    v_obj jsonb;
begin
    v_raw := p ->> p_key;
    if v_raw is null then return null; end if;
    begin
        v_obj := v_raw::jsonb;
    exception when others then
        return jsonb_build_object('__invalid', true);
    end;
    if jsonb_typeof(v_obj) <> 'object' then return jsonb_build_object('__invalid', true); end if;
    return v_obj;
end;
$$;

-- Numeric bound check on a key inside an object (missing/NULL tolerated).
create or replace function public._num_ok(p_obj jsonb, p_key text, p_max numeric)
returns boolean
language sql
immutable
as $$
    select case when p_obj ->> p_key is null then true
                else (p_obj ->> p_key) ~ '^-?\d+(\.\d+)?([eE][+-]?\d+)?$'
                     and abs((p_obj ->> p_key)::numeric) <= p_max end;
$$;

create or replace function public.validate_game_save(p_data jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
    v_p jsonb;
    v_d jsonb;
    v_e jsonb;
    v_inv jsonb;
    v_item jsonb;
    v_item_txt text;
    v_key text;
begin
    -- playerData: required once present; object with bounded fields
    v_p := public._save_obj(p_data, 'playerData');
    if v_p is not null then
        if (v_p -> '__invalid') is not null then return false; end if;
        -- Note: 'exp' is a nested object ({expCurr,...}), not a number —
        -- checking it as numeric would reject every legit save.
        foreach v_key in array array['lvl','gold','crystals','kills','deaths','playtime','ngPlus','levelCapUpgrades','blessing'] loop
            if not public._num_ok(v_p, v_key, 1e15) then return false; end if;
        end loop;
        if not public._num_ok(v_p, 'lvl', 9999) then return false; end if;
        -- stats block
        if (v_p ->> 'stats') is not null and jsonb_typeof(v_p -> 'stats') <> 'object' then return false; end if;
        if (v_p -> 'stats') is not null then
            for v_key in select k from jsonb_object_keys(v_p -> 'stats') k loop
                if not public._num_ok(v_p -> 'stats', v_key, 1e15) then return false; end if;
            end loop;
        end if;
        -- inventory.equipment: array of JSON strings, each an item_shape_ok item
        v_inv := v_p -> 'inventory' -> 'equipment';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 300 then return false; end if;
            for v_item_txt in select * from jsonb_array_elements_text(v_inv) loop
                begin
                    if not public.item_shape_ok(v_item_txt::jsonb) then return false; end if;
                exception when others then
                    return false;
                end;
            end loop;
        end if;
        -- equipped: array of item objects
        v_inv := v_p -> 'equipped';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 24 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) <> 'object' then return false; end if;
                if not public.item_shape_ok(v_item) then return false; end if;
            end loop;
        end if;
        -- wardedItems: same item rule, bounded count
        v_inv := v_p -> 'wardedItems';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 200 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) = 'string' then
                    begin
                        if not public.item_shape_ok(v_item #>> '{}'::jsonb) then return false; end if;
                    exception when others then
                        return false;
                    end;
                elsif jsonb_typeof(v_item) = 'object' then
                    if not public.item_shape_ok(v_item) then return false; end if;
                end if;
            end loop;
        end if;
    end if;

    -- dungeonData: bounded progress fields
    v_d := public._save_obj(p_data, 'dungeonData');
    if v_d is not null then
        if (v_d -> '__invalid') is not null then return false; end if;
        if (v_d -> 'progress') is not null then
            if jsonb_typeof(v_d -> 'progress') <> 'object' then return false; end if;
            foreach v_key in array array['floor','room','floorLimit','roomLimit'] loop
                if not public._num_ok(v_d -> 'progress', v_key, 100000) then return false; end if;
            end loop;
        end if;
        -- backlog: array of short strings
        if (v_d -> 'backlog') is not null then
            if jsonb_typeof(v_d -> 'backlog') <> 'array' or jsonb_array_length(v_d -> 'backlog') > 500 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_d -> 'backlog') loop
                if jsonb_typeof(v_item) <> 'string' or length(v_item #>> '{}') > 8000 then return false; end if;
            end loop;
        end if;
    end if;

    -- enemyData: optional; if present it must be an object (or JSON null/"" handled by _save_obj)
    v_e := public._save_obj(p_data, 'enemyData');
    if v_e is not null then
        if (v_e -> '__invalid') is not null then return false; end if;
        if (v_e -> 'stats') is not null then
            if jsonb_typeof(v_e -> 'stats') <> 'object' then return false; end if;
            for v_key in select k from jsonb_object_keys(v_e -> 'stats') k loop
                if not public._num_ok(v_e -> 'stats', v_key, 1e12) then return false; end if;
            end loop;
        end if;
    end if;

    return true;
end;
$$;

-- Save-game with validation + plausibility deltas + suspicion flags.
-- The old 2-arg save_game is DROPPED so every save is validated — p_flags
-- defaults to '{}', so flagless 2-param calls resolve to this signature.
drop function if exists public.save_game(text, jsonb);
drop function if exists public.save_game(text, jsonb, jsonb);
create function public.save_game(p_id text, p_data jsonb, p_flags jsonb default '{}'::jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_old jsonb;
    v_old_p jsonb;
    v_new_p jsonb;
    v_suspect int := 0;
begin
    if p_id is null or length(p_id) < 16 or length(p_id) > 64 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    if p_data is null or length(p_data::text) > 8388608 then
        return json_build_object('ok', false, 'error', 'too_large');
    end if;
    -- Structure + magnitude bounds (rejects crafted absurd saves outright)
    if not public.validate_game_save(p_data) then
        return json_build_object('ok', false, 'error', 'bad_save');
    end if;

    -- Plausibility deltas vs the previous save: progression is gradual, so
    -- a single save must never jump these fields by absurd amounts.
    -- Generous caps — a failed check rejects THIS save, never the old one.
    select data into v_old from public.saves where id = p_id;
    if found then
        -- New data is validated above; OLD data may predate validation and
        -- contain non-numeric fields — a bad cast must never 500 the save.
        begin
            v_old_p := public._save_obj(v_old, 'playerData');
            v_new_p := public._save_obj(p_data, 'playerData');
            if v_old_p is not null and v_new_p is not null
               and (v_old_p -> '__invalid') is null and (v_new_p -> '__invalid') is null then
                -- lvl +200, crystals +5000, kills +500 per save. Floor is
                -- intentionally NOT delta-capped: new runs legitimately start
                -- at tier*10+1 (up to 91) and replay jumps are arbitrary.
                if coalesce((v_new_p ->> 'lvl')::numeric, 0) - coalesce((v_old_p ->> 'lvl')::numeric, 0) > 200 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce((v_new_p ->> 'crystals')::numeric, 0) - coalesce((v_old_p ->> 'crystals')::numeric, 0) > 5000 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce((v_new_p ->> 'kills')::numeric, 0) - coalesce((v_old_p ->> 'kills')::numeric, 0) > 500 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
            end if;
        exception when others then
            null; -- delta checks are best-effort; never block a save on them
        end;
    end if;

    -- Client-side anti-cheat signals (devtools timing traps): informational.
    -- Regex-guarded cast — hostile p_flags must never raise inside.
    v_suspect := case when coalesce(p_flags ->> 'suspect', '') ~ '^\d{1,6}$'
                      then least((p_flags ->> 'suspect')::int, 100000)
                      else 0 end;

    insert into public.saves (id, data, updated_at, suspicion)
    values (p_id, p_data, now(), v_suspect)
    on conflict (id) do update
        set data = excluded.data,
            updated_at = excluded.updated_at,
            suspicion = greatest(public.saves.suspicion, excluded.suspicion);
    return json_build_object('ok', true);
exception
    -- Concurrent first mint of the same ID: both transactions saw no row,
    -- one loses the insert race. A clean error beats a PostgREST 500.
    when unique_violation then
        return json_build_object('ok', false, 'error', 'conflict');
end;
$$;
grant execute on function public.save_game(text, jsonb, jsonb) to anon;

-- =====================================================================
-- RPC abuse throttling
-- The anon key is public (it ships in the bundle), so anyone can call the
-- RPCs in a loop without touching the game. Quotas can't be stolen — but
-- unbounded writes could still exhaust free-tier storage/egress. These
-- fixed-window counters bound the two real vectors: new-save-ID minting
-- (fills the saves table) and player-ID minting (pollutes the directory).
-- =====================================================================

create table if not exists public.rpc_throttle (
    key          text primary key,
    window_start timestamptz not null,
    count        int not null
);

alter table public.rpc_throttle enable row level security;

-- Fixed-window check-and-increment. The row lock serializes concurrent
-- calls so counts can't race; window expiry resets the counter.
create or replace function public._throttle_ok(p_key text, p_limit int, p_window interval)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    v_start timestamptz;
    v_count int;
begin
    insert into public.rpc_throttle (key, window_start, count)
    values (p_key, now(), 0)
    on conflict (key) do nothing;
    select window_start, count into v_start, v_count
        from public.rpc_throttle where key = p_key for update;
    if v_start + p_window <= now() then
        update public.rpc_throttle set window_start = now(), count = 1
            where key = p_key;
        return true;
    end if;
    if v_count >= p_limit then return false; end if;
    update public.rpc_throttle set count = count + 1 where key = p_key;
    return true;
end;
$$;

-- Internal helpers are NOT RPCs: EXECUTE is granted to PUBLIC by default,
-- AND Supabase's ALTER DEFAULT PRIVILEGES additionally grants EXECUTE to
-- anon/authenticated at CREATE time — so revoking only PUBLIC leaves them
-- callable as /rest/v1/rpc/* (an attacker could reset or burn the throttle
-- counters). Revoke all three; definer functions still call them internally
-- (EXECUTE is checked as the function owner, postgres).
revoke execute on function public._throttle_ok(text, int, interval) from public, anon, authenticated;
revoke all on public.rpc_throttle from public, anon, authenticated;
revoke execute on function public._save_obj(jsonb, text) from public, anon, authenticated;
revoke execute on function public._num_ok(jsonb, text, numeric) from public, anon, authenticated;
revoke execute on function public.validate_game_save(jsonb) from public, anon, authenticated;
revoke execute on function public.clean_profile(jsonb) from public, anon, authenticated;
revoke execute on function public.item_shape_ok(jsonb) from public, anon, authenticated;

-- Registration with a global mint cap. Only genuinely NEW IDs consume the
-- quota — the idempotent same-secret retry above returns before this, so
-- honest retries never get throttled.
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

    -- 10 brand-new IDs per minute globally. A legit user registers once.
    if not public._throttle_ok('register_new', 10, interval '1 minute') then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;

    insert into public.players (id, secret, profile)
    values (v_id, p_secret, public.clean_profile(p_profile));
    return json_build_object('ok', true, 'id', v_id, 'existing', false);
exception
    when unique_violation then
        return json_build_object('ok', false, 'error', 'taken');
end;
$$;
grant execute on function public.register_player(text, text, jsonb) to anon;

-- Save-game with a minimum interval per ID plus a global cap on new IDs.
-- throttle BEFORE validation: a burst gets rejected by the cheap check.
create or replace function public.save_game(p_id text, p_data jsonb, p_flags jsonb default '{}'::jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_old jsonb;
    v_updated timestamptz;
    v_old_p jsonb;
    v_new_p jsonb;
    v_suspect int := 0;
begin
    if p_id is null or length(p_id) < 16 or length(p_id) > 64 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    if p_data is null or length(p_data::text) > 8388608 then
        return json_build_object('ok', false, 'error', 'too_large');
    end if;

    -- One locked row read serves both the throttle and the delta checks:
    -- FOR UPDATE serializes concurrent same-ID saves so the interval check
    -- can't be bypassed by parallel requests.
    select data, updated_at into v_old, v_updated
        from public.saves where id = p_id for update;
    if found then
        -- Min 1s between writes to the same save. Legit saves are >= 5s
        -- apart; pagehide/visibilitychange can double-fire but carry an
        -- identical snapshot, so the rejected duplicate loses nothing.
        -- NULL updated_at (legacy rows) fails open — the upsert sets it.
        if v_updated is not null and now() - v_updated < interval '1 second' then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
    else
        -- New-ID minting fills storage 512KB at a time; bound it globally.
        if not public._throttle_ok('save_new', 10, interval '1 minute') then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
    end if;

    if not public.validate_game_save(p_data) then
        return json_build_object('ok', false, 'error', 'bad_save');
    end if;

    if v_old is not null then
        begin
            v_old_p := public._save_obj(v_old, 'playerData');
            v_new_p := public._save_obj(p_data, 'playerData');
            if v_old_p is not null and v_new_p is not null
               and (v_old_p -> '__invalid') is null and (v_new_p -> '__invalid') is null then
                if coalesce((v_new_p ->> 'lvl')::numeric, 0) - coalesce((v_old_p ->> 'lvl')::numeric, 0) > 200 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce((v_new_p ->> 'crystals')::numeric, 0) - coalesce((v_old_p ->> 'crystals')::numeric, 0) > 5000 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce((v_new_p ->> 'kills')::numeric, 0) - coalesce((v_old_p ->> 'kills')::numeric, 0) > 500 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
            end if;
        exception when others then
            null; -- delta checks are best-effort; never block a save on them
        end;
    end if;

    v_suspect := case when coalesce(p_flags ->> 'suspect', '') ~ '^\d{1,6}$'
                      then least((p_flags ->> 'suspect')::int, 100000)
                      else 0 end;

    insert into public.saves (id, data, updated_at, suspicion)
    values (p_id, p_data, now(), v_suspect)
    on conflict (id) do update
        set data = excluded.data,
            updated_at = excluded.updated_at,
            suspicion = greatest(public.saves.suspicion, excluded.suspicion);
    return json_build_object('ok', true);
exception
    -- Concurrent first mint of the same ID: both transactions saw no row,
    -- one loses the insert race. A clean error beats a PostgREST 500.
    when unique_violation then
        return json_build_object('ok', false, 'error', 'conflict');
end;
$$;
grant execute on function public.save_game(text, jsonb, jsonb) to anon;

-- =====================================================================
-- Scan remediation (sfind-8e96c1ec / sfind-e64c497e / sfind-086bcc0e)
-- 1. Per-caller (IP) mint throttles on top of the shared global counters,
--    so one source can't burn the whole quota and lock out other players.
-- 2. Total storage caps: bound saves row count + relation size, and prune
--    rows abandoned past a year (wiped/orphaned saves never come back).
-- 3. Delta-check bypass closure: stripping playerData now rejects, gold
--    gets a delta cap, numeric extraction is regex-guarded, and the
--    fail-open exception swallow becomes fail-closed.
-- 4. Save top-level keys are a strict allowlist with per-key size caps.
-- 5. item_shape_ok stat magnitude cap 1e7 -> 1e6 (endgame realism: floor
--    950 curse scaling tops out around ~4e5 per stat line).
-- =====================================================================

-- Client IP from the edge headers. x-forwarded-for keeps client-controlled
-- entries FIRST and the edge-appended IP LAST, so the last entry is the one
-- the closest trusted proxy observed — behind Cloudflare it equals
-- cf-connecting-ip, and behind any other appending proxy it is still the
-- real caller, while a client-supplied cf-connecting-ip would pass verbatim
-- on any non-Cloudflare path. xff-last therefore strictly dominates
-- cf-connecting-ip as a trust source; cf is only a fallback. Missing both
-- means the caller shares the 'unknown' bucket (fail-closed, never a free
-- pass). Empty final entries fall through to the same bucket.
create or replace function public._client_ip()
returns text
language plpgsql
stable
set search_path = public
as $$
declare
    v_headers json;
    v_cf text;
    v_xff text;
    v_parts text[];
    v_last text;
begin
    begin
        v_headers := current_setting('request.headers', true)::json;
    exception when others then
        return 'unknown';
    end;
    if v_headers is null then
        return 'unknown';
    end if;
    v_xff := nullif(trim(coalesce(v_headers ->> 'x-forwarded-for', '')), '');
    if v_xff is not null then
        v_parts := regexp_split_to_array(v_xff, ',');
        v_last := nullif(trim(v_parts[array_length(v_parts, 1)]), '');
        if v_last is not null then
            return left(v_last, 64);
        end if;
    end if;
    v_cf := nullif(trim(coalesce(v_headers ->> 'cf-connecting-ip', '')), '');
    if v_cf is not null then
        return left(v_cf, 64);
    end if;
    return 'unknown';
end;
$$;
revoke execute on function public._client_ip() from public, anon, authenticated;

-- Regex-guarded numeric extraction: returns NULL for missing/non-numeric
-- instead of raising inside a cast. The old delta block cast raw text and
-- relied on swallowing the exception — which also swallowed the check.
create or replace function public._save_num(p_obj jsonb, p_key text)
returns numeric
language sql
immutable
as $$
    select case when (p_obj ->> p_key) ~ '^-?\d+(\.\d+)?([eE][+-]?\d+)?$'
                then (p_obj ->> p_key)::numeric
                else null end;
$$;
revoke execute on function public._save_num(jsonb, text) from public, anon, authenticated;

-- Save validation with a strict top-level key allowlist and per-key size
-- caps. The client only ever writes playerData/dungeonData/enemyData (see
-- cloud_save.js GAME_KEYS); anything else is junk or abuse. The caps are
-- sized so a legit maximal save (full inventory + warded + backlog) fits
-- under the 512KB row cap.
create or replace function public.validate_game_save(p_data jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
    v_p jsonb;
    v_d jsonb;
    v_e jsonb;
    v_inv jsonb;
    v_item jsonb;
    v_item_txt text;
    v_key text;
    v_val jsonb;
    v_len int;
begin
    -- Top-level shape: object, allowlisted keys only, string-or-null values
    if p_data is null or jsonb_typeof(p_data) <> 'object' then return false; end if;
    for v_key, v_val in select * from jsonb_each(p_data) loop
        if v_key not in ('playerData', 'dungeonData', 'enemyData') then return false; end if;
        if jsonb_typeof(v_val) not in ('string', 'null') then return false; end if;
        if jsonb_typeof(v_val) = 'string' then
            v_len := length(v_val #>> '{}');
            if v_key = 'playerData'  and v_len > 450000 then return false; end if;
            if v_key = 'dungeonData' and v_len > 150000 then return false; end if;
            if v_key = 'enemyData'   and v_len > 30000  then return false; end if;
        end if;
    end loop;

    -- playerData: required once present; object with bounded fields
    v_p := public._save_obj(p_data, 'playerData');
    if v_p is not null then
        if (v_p -> '__invalid') is not null then return false; end if;
        -- Note: 'exp' is a nested object ({expCurr,...}), not a number —
        -- checking it as numeric would reject every legit save.
        foreach v_key in array array['lvl','gold','crystals','kills','deaths','playtime','ngPlus','levelCapUpgrades','blessing'] loop
            if not public._num_ok(v_p, v_key, 1e15) then return false; end if;
        end loop;
        if not public._num_ok(v_p, 'lvl', 9999) then return false; end if;
        -- stats block
        if (v_p ->> 'stats') is not null and jsonb_typeof(v_p -> 'stats') <> 'object' then return false; end if;
        if (v_p -> 'stats') is not null then
            for v_key in select k from jsonb_object_keys(v_p -> 'stats') k loop
                if not public._num_ok(v_p -> 'stats', v_key, 1e15) then return false; end if;
            end loop;
        end if;
        -- inventory.equipment: array of JSON strings, each an item_shape_ok item
        v_inv := v_p -> 'inventory' -> 'equipment';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 300 then return false; end if;
            for v_item_txt in select * from jsonb_array_elements_text(v_inv) loop
                begin
                    if not public.item_shape_ok(v_item_txt::jsonb) then return false; end if;
                exception when others then
                    return false;
                end;
            end loop;
        end if;
        -- equipped: array of item objects
        v_inv := v_p -> 'equipped';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 24 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) <> 'object' then return false; end if;
                if not public.item_shape_ok(v_item) then return false; end if;
            end loop;
        end if;
        -- wardedItems: same item rule, bounded count
        v_inv := v_p -> 'wardedItems';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 200 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) = 'string' then
                    begin
                        if not public.item_shape_ok(v_item #>> '{}'::jsonb) then return false; end if;
                    exception when others then
                        return false;
                    end;
                elsif jsonb_typeof(v_item) = 'object' then
                    if not public.item_shape_ok(v_item) then return false; end if;
                end if;
            end loop;
        end if;
    end if;

    -- dungeonData: bounded progress fields
    v_d := public._save_obj(p_data, 'dungeonData');
    if v_d is not null then
        if (v_d -> '__invalid') is not null then return false; end if;
        if (v_d -> 'progress') is not null then
            if jsonb_typeof(v_d -> 'progress') <> 'object' then return false; end if;
            foreach v_key in array array['floor','room','floorLimit','roomLimit'] loop
                if not public._num_ok(v_d -> 'progress', v_key, 100000) then return false; end if;
            end loop;
        end if;
        -- backlog: array of short strings
        if (v_d -> 'backlog') is not null then
            if jsonb_typeof(v_d -> 'backlog') <> 'array' or jsonb_array_length(v_d -> 'backlog') > 500 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_d -> 'backlog') loop
                if jsonb_typeof(v_item) <> 'string' or length(v_item #>> '{}') > 8000 then return false; end if;
            end loop;
        end if;
    end if;

    -- enemyData: optional; if present it must be an object (or JSON null/"" handled by _save_obj)
    v_e := public._save_obj(p_data, 'enemyData');
    if v_e is not null then
        if (v_e -> '__invalid') is not null then return false; end if;
        if (v_e -> 'stats') is not null then
            if jsonb_typeof(v_e -> 'stats') <> 'object' then return false; end if;
            for v_key in select k from jsonb_object_keys(v_e -> 'stats') k loop
                if not public._num_ok(v_e -> 'stats', v_key, 1e12) then return false; end if;
            end loop;
        end if;
    end if;

    return true;
end;
$$;
revoke execute on function public.validate_game_save(jsonb) from public, anon, authenticated;

-- item_shape_ok with the stat magnitude cap lowered 1e7 -> 1e6.
-- Endgame realism check: gear stats scale ~base(16-40) x 1.5 x (es-1) x lvl;
-- at floor 950 OMEGA-level curse a stat line tops out around ~4e5, and
-- smithing enhancements add only small flats. 1e6 keeps a 2.5x margin over
-- that ceiling while blocking the fabricated 1e9 god-items the old cap
-- waved through. Numeric scalar fields (value etc.) stay at 1e7 because
-- sell value sums several stat lines x multipliers and can reach ~7e6.
drop function if exists public.item_shape_ok(jsonb);
create function public.item_shape_ok(p_item jsonb)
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
            if abs((v_val #>> '{}')::numeric) > 1000000 then
                return false;
            end if;
        end loop;
    end loop;
    -- affixes: optional, <=8 entries; values are percents/multipliers, kept small.
    if p_item ? 'affixes' and jsonb_typeof(p_item -> 'affixes') <> 'null' then
        if jsonb_typeof(p_item -> 'affixes') <> 'array' then
            return false;
        end if;
        if jsonb_array_length(p_item -> 'affixes') > 16 then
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
            if jsonb_typeof(v_entry) <> 'string' or length(v_entry #>> '{}') > 64 then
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
                or abs((p_item ->> v_key)::numeric) > 1000000000000000) then
            return false;
        end if;
    end loop;
    return true;
end;
$$;
revoke execute on function public.item_shape_ok(jsonb) from public, anon, authenticated;

-- Pruning index: wipe orphans rows (the credential is destroyed locally,
-- never the row), so abandoned saves accumulate forever without this.
create index if not exists saves_updated_idx on public.saves (updated_at);

-- register_player with a per-caller cap in addition to the global one.
-- The shared 10/min counter alone let one source exhaust the quota and
-- lock every genuine new player out (sybil or botnet not required).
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

    -- Per-caller first (cheap, most selective): 4 brand-new IDs per hour per
    -- source IP. A legit user registers once per lifetime; NAT-shared callers
    -- still get through because the window is short.
    if not public._throttle_ok('register_new_ip:' || public._client_ip(), 4, interval '1 hour') then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;
    -- 10 brand-new IDs per minute globally. A legit user registers once.
    if not public._throttle_ok('register_new', 10, interval '1 minute') then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;

    insert into public.players (id, secret, profile)
    values (v_id, p_secret, public.clean_profile(p_profile));
    return json_build_object('ok', true, 'id', v_id, 'existing', false);
exception
    when unique_violation then
        return json_build_object('ok', false, 'error', 'taken');
end;
$$;
grant execute on function public.register_player(text, text, jsonb) to anon;

-- save_game: total storage caps + per-caller mint throttle + hardened deltas.
--
-- Total caps (rows / relation bytes) bound worst-case storage no matter how
-- many IPs an attacker rotates through; updates to existing rows are NEVER
-- blocked by them — only minting new IDs is.
--
-- Delta hardening vs the previous version:
--   * a save that HAD valid playerData can never validly lose it (the only
--     client flow writing playerData=null is the creation rollback, which
--     precedes the first save) — stripping it to dodge the delta checks is
--     now rejected outright
--   * gold gets a delta cap like the other progression fields
--   * all numeric extraction is regex-guarded (_save_num), so nothing inside
--     the block can raise — and the remaining exception net fails CLOSED
--     instead of waving the save through
--   * first-save progression on a brand-new ID is not rejected (offline
--     first play can legitimately carry hours of progress, and a rejected
--     first save re-rejects forever — permanent silent sync loss). Instead
--     it raises the suspicion flag, which is what the column is for.
drop function if exists public.save_game(text, jsonb, jsonb);
create function public.save_game(p_id text, p_data jsonb, p_flags jsonb default '{}'::jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_old jsonb;
    v_updated timestamptz;
    v_old_p jsonb;
    v_new_p jsonb;
    v_suspect int := 0;
    v_first_suspect boolean := false;
begin
    if p_id is null or length(p_id) < 16 or length(p_id) > 64 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    if p_data is null or length(p_data::text) > 8388608 then
        return json_build_object('ok', false, 'error', 'too_large');
    end if;

    -- Validate BEFORE consuming any throttle quota: a garbage flood must not
    -- burn the shared mint budget that genuine new players need. Validation
    -- is a cheap immutable function of the payload only.
    if not public.validate_game_save(p_data) then
        return json_build_object('ok', false, 'error', 'bad_save');
    end if;

    -- One locked row read serves both the throttle and the delta checks:
    -- FOR UPDATE serializes concurrent same-ID saves so the interval check
    -- can't be bypassed by parallel requests.
    select data, updated_at into v_old, v_updated
        from public.saves where id = p_id for update;
    if found then
        -- Min 1s between writes to the same save. Legit saves are >= 5s
        -- apart; pagehide/visibilitychange can double-fire but carry an
        -- identical snapshot, so the rejected duplicate loses nothing.
        if v_updated is not null and now() - v_updated < interval '1 second' then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
    else
        -- New-ID minting fills storage 512KB at a time. Per-caller cap first:
        -- 4 new IDs per hour per source IP, then the shared global ceiling.
        if not public._throttle_ok('save_new_ip:' || public._client_ip(), 4, interval '1 hour') then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
        if not public._throttle_ok('save_new', 10, interval '1 minute') then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
        -- Opportunistic pruning: rows idle past a year are unreachable
        -- orphans (wipe destroys the credential, never the row). Small
        -- batches keep the delete cheap; SKIP LOCKED never blocks a writer.
        delete from public.saves where id in (
            select id from public.saves
            where updated_at < now() - interval '365 days'
            order by updated_at
            limit 20
            for update skip locked
        );
        -- Total caps: no matter how minting is distributed, storage growth
        -- stops here. 50k rows / 400MB leave wide headroom for a small game
        -- on the free tier; tune both down as the project outgrows it.
        if (select count(*) from public.saves) >= 50000 then
            return json_build_object('ok', false, 'error', 'storage_full');
        end if;
        if pg_total_relation_size('public.saves') >= 419430400 then
            return json_build_object('ok', false, 'error', 'storage_full');
        end if;
    end if;
    v_new_p := public._save_obj(p_data, 'playerData');

    if v_old is not null then
        begin
            v_old_p := public._save_obj(v_old, 'playerData');
            -- Stripping playerData kills the delta checks — once a save has
            -- valid progression it can never validly lose the whole object.
            if v_old_p is not null and (v_old_p -> '__invalid') is null
               and (v_new_p is null or (v_new_p -> '__invalid') is not null) then
                return json_build_object('ok', false, 'error', 'implausible');
            end if;
            if v_old_p is not null and v_new_p is not null
               and (v_old_p -> '__invalid') is null and (v_new_p -> '__invalid') is null then
                -- lvl +200, crystals +5000, kills +500, gold +5M per save.
                -- Floor is intentionally NOT delta-capped: new runs
                -- legitimately start at tier*10+1 and replay jumps are
                -- arbitrary. Gold's cap is generous — endgame auto-explore
                -- grinds fast — it exists to stop instant 1e12 fabrication.
                if coalesce(public._save_num(v_new_p, 'lvl'), 0) - coalesce(public._save_num(v_old_p, 'lvl'), 0) > 200 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce(public._save_num(v_new_p, 'crystals'), 0) - coalesce(public._save_num(v_old_p, 'crystals'), 0) > 5000 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce(public._save_num(v_new_p, 'kills'), 0) - coalesce(public._save_num(v_old_p, 'kills'), 0) > 500 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
                if coalesce(public._save_num(v_new_p, 'gold'), 0) - coalesce(public._save_num(v_old_p, 'gold'), 0) > 5000000 then
                    return json_build_object('ok', false, 'error', 'implausible');
                end if;
            end if;
        exception when others then
            -- Fail CLOSED: a save we cannot check is a save we cannot trust.
            -- Regex-guarded extraction means legit saves never land here.
            return json_build_object('ok', false, 'error', 'implausible');
        end;
    end if;

    -- First progression on this ID — no prior VALID playerData. Covers both
    -- brand-new rows and the two-write dodge (write playerData=null first,
    -- then a fabricated full object: the delta checks don't run because the
    -- old playerData is absent, so without this branch that sequence stored
    -- maxed-out saves with suspicion 0). Rejecting progression here would
    -- permanently lock out legit offline-first players (the rejection
    -- re-applies to every retry because nothing is ever stored), so
    -- out-of-range progression only raises the suspicion flag.
    if (v_old_p is null or (v_old_p -> '__invalid') is not null)
       and v_new_p is not null and (v_new_p -> '__invalid') is null then
        if coalesce(public._save_num(v_new_p, 'lvl'), 0) > 300
           or coalesce(public._save_num(v_new_p, 'gold'), 0) > 5000000
           or coalesce(public._save_num(v_new_p, 'crystals'), 0) > 20000
           or coalesce(public._save_num(v_new_p, 'kills'), 0) > 20000
           or coalesce(public._save_num(v_new_p, 'playtime'), 0) > 172800 then
            v_first_suspect := true;
        end if;
    end if;

    -- Client-side anti-cheat signals (devtools timing traps): informational.
    -- Regex-guarded cast — hostile p_flags must never raise inside.
    v_suspect := case when coalesce(p_flags ->> 'suspect', '') ~ '^\d{1,6}$'
                      then least((p_flags ->> 'suspect')::int, 100000)
                      else 0 end;
    if v_first_suspect then
        v_suspect := greatest(v_suspect, 50);
    end if;

    insert into public.saves (id, data, updated_at, suspicion)
    values (p_id, p_data, now(), v_suspect)
    on conflict (id) do update
        set data = excluded.data,
            updated_at = excluded.updated_at,
            suspicion = greatest(public.saves.suspicion, excluded.suspicion);
    return json_build_object('ok', true);
exception
    -- Concurrent first mint of the same ID: both transactions saw no row,
    -- one loses the insert race. A clean error beats a PostgREST 500.
    when unique_violation then
        return json_build_object('ok', false, 'error', 'conflict');
end;
$$;
grant execute on function public.save_game(text, jsonb, jsonb) to anon;

-- 2026-07 caps raised aggressively: payload 8MB, item stats 1e15, player nums 1e15, tags 64 chars, affixes 16.
-- Rerun this whole file in the Supabase SQL editor (idempotent) to apply.

-- =====================================================================
-- 2026-12 cheat-friendly overrides (owner decision: full relaxation).
-- The owner plays this as a single-player sandbox and wants ANY cheat
-- items/stats to cloud-save. Magnitude caps and progression delta caps
-- plus count/size caps raised to effectively unlimited are applied below by redefining the three validation functions.
-- Structure checks STAY: types, identifier keys, array counts, string
-- lengths (XSS/corruption protection), top-level key allowlist, the 8MB
-- payload cap and all storage/mint throttles (server-resource protection
-- is unrelated to cheating). Rerun this whole file in the SQL editor.
-- =====================================================================

-- item_shape_ok: structure only — no magnitude caps anywhere.
drop function if exists public.item_shape_ok(jsonb);
create function public.item_shape_ok(p_item jsonb)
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
    v_stats := p_item -> 'stats';
    if v_stats is null or jsonb_typeof(v_stats) <> 'array' then
        return false;
    end if;
    if jsonb_array_length(v_stats) < 1 or jsonb_array_length(v_stats) > 64 then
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
        end loop;
    end loop;
    if p_item ? 'affixes' and jsonb_typeof(p_item -> 'affixes') <> 'null' then
        if jsonb_typeof(p_item -> 'affixes') <> 'array' then
            return false;
        end if;
        if jsonb_array_length(p_item -> 'affixes') > 64 then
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
                   and jsonb_typeof(v_entry -> v_key) <> 'number' then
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
    if p_item ? 'tags' and jsonb_typeof(p_item -> 'tags') <> 'null' then
        if jsonb_typeof(p_item -> 'tags') <> 'array' then
            return false;
        end if;
        if jsonb_array_length(p_item -> 'tags') > 10 then
            return false;
        end if;
        for v_entry in select * from jsonb_array_elements(p_item -> 'tags') loop
            if jsonb_typeof(v_entry) <> 'string' or length(v_entry #>> '{}') > 256 then
                return false;
            end if;
        end loop;
    end if;
    foreach v_key in array array['type', 'rarity', 'category', 'attribute', 'customName'] loop
        if (p_item ->> v_key) is not null
           and (jsonb_typeof(p_item -> v_key) <> 'string' or length(p_item ->> v_key) > 500) then
            return false;
        end if;
    end loop;
    foreach v_key in array array['lvl', 'tier', 'value', 'nameColor', 'iconColor', 'goldTier', 'lvUps', 'lvBase'] loop
        if (p_item ->> v_key) is not null
           and jsonb_typeof(p_item -> v_key) <> 'number' then
            return false;
        end if;
    end loop;
    return true;
end;
$$;

-- validate_game_save: structure only — numeric magnitudes uncapped.
create or replace function public.validate_game_save(p_data jsonb)
returns boolean
language plpgsql
immutable
as $$
declare
    v_p jsonb;
    v_d jsonb;
    v_e jsonb;
    v_inv jsonb;
    v_item jsonb;
    v_item_txt text;
    v_key text;
    v_val jsonb;
    v_len int;
begin
    if p_data is null or jsonb_typeof(p_data) <> 'object' then return false; end if;
    for v_key, v_val in select * from jsonb_each(p_data) loop
        if v_key not in ('playerData', 'dungeonData', 'enemyData') then return false; end if;
        if jsonb_typeof(v_val) not in ('string', 'null') then return false; end if;
        if jsonb_typeof(v_val) = 'string' then
            v_len := length(v_val #>> '{}');
            if v_key = 'playerData'  and v_len > 3000000 then return false; end if;
            if v_key = 'dungeonData' and v_len > 3000000 then return false; end if;
            if v_key = 'enemyData'   and v_len > 1000000  then return false; end if;
        end if;
    end loop;

    v_p := public._save_obj(p_data, 'playerData');
    if v_p is not null then
        if (v_p -> '__invalid') is not null then return false; end if;
        foreach v_key in array array['lvl','gold','crystals','kills','deaths','playtime','ngPlus','levelCapUpgrades','blessing'] loop
            if (v_p ->> v_key) is not null and jsonb_typeof(v_p -> v_key) <> 'number' then return false; end if;
        end loop;
        if (v_p ->> 'stats') is not null and jsonb_typeof(v_p -> 'stats') <> 'object' then return false; end if;
        if (v_p -> 'stats') is not null then
            for v_key in select k from jsonb_object_keys(v_p -> 'stats') k loop
                if jsonb_typeof((v_p -> 'stats') -> v_key) <> 'number' then return false; end if;
            end loop;
        end if;
        v_inv := v_p -> 'inventory' -> 'equipment';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 2000 then return false; end if;
            for v_item_txt in select * from jsonb_array_elements_text(v_inv) loop
                begin
                    if not public.item_shape_ok(v_item_txt::jsonb) then return false; end if;
                exception when others then
                    return false;
                end;
            end loop;
        end if;
        v_inv := v_p -> 'equipped';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 64 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) <> 'object' then return false; end if;
                if not public.item_shape_ok(v_item) then return false; end if;
            end loop;
        end if;
        v_inv := v_p -> 'wardedItems';
        if v_inv is not null then
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 1000 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) = 'string' then
                    begin
                        if not public.item_shape_ok(v_item #>> '{}'::jsonb) then return false; end if;
                    exception when others then
                        return false;
                    end;
                elsif jsonb_typeof(v_item) = 'object' then
                    if not public.item_shape_ok(v_item) then return false; end if;
                end if;
            end loop;
        end if;
    end if;

    v_d := public._save_obj(p_data, 'dungeonData');
    if v_d is not null then
        if (v_d -> '__invalid') is not null then return false; end if;
        if (v_d -> 'progress') is not null then
            if jsonb_typeof(v_d -> 'progress') <> 'object' then return false; end if;
            foreach v_key in array array['floor','room','floorLimit','roomLimit'] loop
                if ((v_d -> 'progress') ->> v_key) is not null
                   and jsonb_typeof((v_d -> 'progress') -> v_key) <> 'number' then return false; end if;
            end loop;
        end if;
        if (v_d -> 'backlog') is not null then
            if jsonb_typeof(v_d -> 'backlog') <> 'array' or jsonb_array_length(v_d -> 'backlog') > 2000 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_d -> 'backlog') loop
                if jsonb_typeof(v_item) <> 'string' or length(v_item #>> '{}') > 16000 then return false; end if;
            end loop;
        end if;
    end if;

    v_e := public._save_obj(p_data, 'enemyData');
    if v_e is not null then
        if (v_e -> '__invalid') is not null then return false; end if;
        if (v_e -> 'stats') is not null then
            if jsonb_typeof(v_e -> 'stats') <> 'object' then return false; end if;
            for v_key in select k from jsonb_object_keys(v_e -> 'stats') k loop
                if jsonb_typeof((v_e -> 'stats') -> v_key) <> 'number' then return false; end if;
            end loop;
        end if;
    end if;

    return true;
end;
$$;
revoke execute on function public.validate_game_save(jsonb) from public, anon, authenticated;

-- save_game: validation + throttles stay, progression delta caps REMOVED.
drop function if exists public.save_game(text, jsonb);
drop function if exists public.save_game(text, jsonb, jsonb);
create function public.save_game(p_id text, p_data jsonb, p_flags jsonb default '{}'::jsonb)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_old jsonb;
    v_updated timestamptz;
    v_suspect int := 0;
begin
    if p_id is null or length(p_id) < 16 or length(p_id) > 64 then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    if p_data is null or length(p_data::text) > 8388608 then
        return json_build_object('ok', false, 'error', 'too_large');
    end if;
    if not public.validate_game_save(p_data) then
        return json_build_object('ok', false, 'error', 'bad_save');
    end if;

    select data, updated_at into v_old, v_updated
        from public.saves where id = p_id for update;
    if found then
        if v_updated is not null and now() - v_updated < interval '1 second' then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
    else
        if not public._throttle_ok('save_new_ip:' || public._client_ip(), 4, interval '1 hour') then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
        if not public._throttle_ok('save_new', 10, interval '1 minute') then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
        delete from public.saves where id in (
            select id from public.saves
            where updated_at < now() - interval '365 days'
            order by updated_at
            limit 20
            for update skip locked
        );
        if (select count(*) from public.saves) >= 50000 then
            return json_build_object('ok', false, 'error', 'storage_full');
        end if;
        if pg_total_relation_size('public.saves') >= 419430400 then
            return json_build_object('ok', false, 'error', 'storage_full');
        end if;
    end if;

    v_suspect := case when coalesce(p_flags ->> 'suspect', '') ~ '^\d{1,6}$'
                      then least((p_flags ->> 'suspect')::int, 100000)
                      else 0 end;

    insert into public.saves (id, data, updated_at, suspicion)
    values (p_id, p_data, now(), v_suspect)
    on conflict (id) do update
        set data = excluded.data,
            updated_at = excluded.updated_at,
            suspicion = greatest(public.saves.suspicion, excluded.suspicion);
    return json_build_object('ok', true);
exception
    when unique_violation then
        return json_build_object('ok', false, 'error', 'conflict');
end;
$$;
grant execute on function public.save_game(text, jsonb, jsonb) to anon;

-- =====================================================================
-- 2026-12 FINAL: validation minimized to "is a JSON object".
-- The layered structure checks kept rejecting the owner's real saves in
-- ways probes could not reproduce (null-tolerance divergences vs the
-- original _num_ok path, etc). The owner is the only player; client-side
-- objectValidation already guards loadability. bad_save is abolished.
-- Remaining server protections: 8MB payload cap, throttles, storage caps.
-- =====================================================================
create or replace function public.validate_game_save(p_data jsonb)
returns boolean
language plpgsql
immutable
as $$
begin
    return p_data is not null and jsonb_typeof(p_data) = 'object';
end;
$$;
revoke execute on function public.validate_game_save(jsonb) from public, anon, authenticated;

-- =====================================================================
-- 2026-12: save recovery via player ID ("login").
-- players.save_id links the transfer ID to the cloud-save UUID, so a
-- player who loses their device / browser data can recover the save with
-- the ID alone. Owner's explicit decision: NO password — anyone who knows
-- the ID can pull the save (IDs are shared for item gifting, so treat
-- them as public). Accepted because recoverability matters more than
-- secrecy for these single-player saves.
--
-- register_player gains a 4th optional parameter p_save_id. Both
-- overloads are dropped first: PostgREST errors on ambiguous overloads,
-- and since the trailing params are all defaulted the single remaining
-- function stays callable with 2/3/4 args — old clients keep working.
-- =====================================================================

alter table public.players add column if not exists save_id text;

drop function if exists public.register_player(text, text, jsonb);
drop function if exists public.register_player(text, text, jsonb, text);
create function public.register_player(p_id text, p_secret text, p_profile jsonb default '{}', p_save_id text default null)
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
    if p_save_id is not null and (length(p_save_id) < 16 or length(p_save_id) > 64) then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;

    select secret into v_secret from public.players where id = v_id;
    if found then
        if v_secret = p_secret then
            -- Re-registration refreshes the profile and the save link. The
            -- coalesce keeps an older client (no p_save_id) from wiping a
            -- link a newer client already wrote.
            update public.players
            set profile = public.clean_profile(p_profile),
                save_id = coalesce(p_save_id, save_id),
                updated_at = now()
            where id = v_id;
            return json_build_object('ok', true, 'id', v_id, 'existing', true);
        end if;
        return json_build_object('ok', false, 'error', 'taken');
    end if;

    -- Per-caller first (cheap, most selective): 4 brand-new IDs per hour per
    -- source IP. A legit user registers once per lifetime; NAT-shared callers
    -- still get through because the window is short.
    if not public._throttle_ok('register_new_ip:' || public._client_ip(), 4, interval '1 hour') then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;
    -- 10 brand-new IDs per minute globally. A legit user registers once.
    if not public._throttle_ok('register_new', 10, interval '1 minute') then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;

    insert into public.players (id, secret, profile, save_id)
    values (v_id, p_secret, public.clean_profile(p_profile), p_save_id);
    return json_build_object('ok', true, 'id', v_id, 'existing', false);
exception
    when unique_violation then
        return json_build_object('ok', false, 'error', 'taken');
end;
$$;
grant execute on function public.register_player(text, text, jsonb, text) to anon;

-- Passwordless login: resolve a player ID to its save UUID + transfer
-- secret. The client writes both into its local credentials and reboots,
-- after which the normal cloud load path restores everything. Throttled
-- per source IP — unlimited lookup would be an enumeration oracle for
-- which IDs exist.
create or replace function public.login_player(p_id text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
    v_id text := lower(trim(p_id));
    v_secret text;
    v_save_id text;
begin
    if v_id !~ '^[a-z0-9_-]{3,16}$' then
        return json_build_object('ok', false, 'error', 'invalid');
    end if;
    if not public._throttle_ok('login_ip:' || public._client_ip(), 30, interval '1 hour') then
        return json_build_object('ok', false, 'error', 'rate_limited');
    end if;

    select secret, save_id into v_secret, v_save_id from public.players where id = v_id;
    if not found then
        return json_build_object('ok', false, 'error', 'not_found');
    end if;
    if v_save_id is null then
        -- ID registered before the save-link feature existed and never
        -- re-registered since — nothing can be recovered yet
        return json_build_object('ok', false, 'error', 'no_save');
    end if;
    return json_build_object('ok', true, 'save_id', v_save_id, 'secret', v_secret);
end;
$$;
grant execute on function public.login_player(text) to anon;
