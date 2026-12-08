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
    -- Top level: exactly the snapshot keys cloudsave.js sends (JSON strings
    -- or null). Unknown keys were a free 512KB blob slot per row.
    if p_data is null or jsonb_typeof(p_data) <> 'object' then return false; end if;
    for v_key in select k from jsonb_object_keys(p_data) k loop
        if v_key not in ('playerData', 'dungeonData', 'enemyData') then return false; end if;
        if jsonb_typeof(p_data -> v_key) not in ('string', 'null') then return false; end if;
    end loop;

    -- playerData: required once present; object with bounded fields
    v_p := public._save_obj(p_data, 'playerData');
    if v_p is not null then
        if (v_p -> '__invalid') is not null then return false; end if;
        -- Key allowlist = every field the client writes on `player`
        -- (main.js creation + objectValidation + runtime state). ADDING A
        -- PLAYER FIELD REQUIRES ADDING IT HERE, or every save is rejected.
        for v_key in select k from jsonb_object_keys(v_p) k loop
            if v_key <> all (array[
                'name','lvl','stats','baseStats','equippedStats','bonusStats','tempStats',
                'exp','inventory','wardedItems','storage','equipped','gold','crystals',
                'loginBonus','playtime','kills','deaths','skills','ngPlus','inCombat',
                'allocated','cls','difficulty','maxDiffTier','blessing','levelCapUpgrades',
                'abilityRanks','abilityCds','abilityCharges','abilityRecs','abilityLoadout',
                'abilityPresets','combatBuffs','hate','shield','hot','surgeNext',
                'supporter','supporterId','salvage','transfer','crystalWard',
                'lastRunResult','pendingStartFloor','pendingReplayFloor','reviveUsedBands',
                'invulnUntil','invulnTrueUntil','momentumStacks','hunterStacks',
                'burstStacks','bladeDanceStacks','secondWindUsed','adrenalineUsed',
                'openerReady'
            ]) then
                return false;
            end if;
        end loop;
        -- String caps: name is width-limited in the UI (16), item JSON strings
        -- match send_item's 8000-byte cap, everything else is short state.
        if (v_p ->> 'name') is not null and length(v_p ->> 'name') > 64 then return false; end if;
        if exists (select 1 from jsonb_path_query(v_p - 'inventory' - 'wardedItems' - 'storage',
                       'strict $.** ? (@.type() == "string")') s
                   where length(s #>> '{}') > 2000) then
            return false;
        end if;
        if exists (select 1 from jsonb_path_query(jsonb_build_array(v_p -> 'inventory', v_p -> 'wardedItems', v_p -> 'storage'),
                       'strict $.** ? (@.type() == "string")') s
                   where length(s #>> '{}') > 8000) then
            return false;
        end if;
        -- Note: 'exp' is a nested object ({expCurr,...}), not a number —
        -- checking it as numeric would reject every legit save.
        foreach v_key in array array['lvl','gold','crystals','kills','deaths','playtime','ngPlus','levelCapUpgrades','blessing'] loop
            if not public._num_ok(v_p, v_key, 1e10) then return false; end if;
        end loop;
        if not public._num_ok(v_p, 'lvl', 9999) then return false; end if;
        -- stats block
        if (v_p ->> 'stats') is not null and jsonb_typeof(v_p -> 'stats') <> 'object' then return false; end if;
        if (v_p -> 'stats') is not null then
            for v_key in select k from jsonb_object_keys(v_p -> 'stats') k loop
                if not public._num_ok(v_p -> 'stats', v_key, 1e10) then return false; end if;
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
        if exists (select 1 from jsonb_path_query(v_d, 'strict $.** ? (@.type() == "string")') s
                   where length(s #>> '{}') > 2000) then
            return false;
        end if;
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
                if jsonb_typeof(v_item) <> 'string' or length(v_item #>> '{}') > 2000 then return false; end if;
            end loop;
        end if;
    end if;

    -- enemyData: optional; if present it must be an object (or JSON null/"" handled by _save_obj)
    v_e := public._save_obj(p_data, 'enemyData');
    if v_e is not null then
        if (v_e -> '__invalid') is not null then return false; end if;
        if exists (select 1 from jsonb_path_query(v_e, 'strict $.** ? (@.type() == "string")') s
                   where length(s #>> '{}') > 2000) then
            return false;
        end if;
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
    if p_data is null or length(p_data::text) > 512000 then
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

-- ----- Per-caller new-ID quota + saves capacity -----
-- A single global mint counter let one anonymous caller burn the whole
-- quota every minute and lock every new player out. New IDs are now
-- counted per caller first, with a larger global ceiling behind it.

create index if not exists rpc_throttle_window_idx on public.rpc_throttle (window_start);

-- Caller bucket from the client IP. cf-connecting-ip is set by Cloudflare
-- in front of Supabase and overwritten on every request, so the client
-- can't forge it (x-forwarded-for is deliberately NOT used: its leftmost
-- entry is client-supplied). IPv6 is grouped by /64 — one host gets a
-- whole /64 for free. Returns NULL when no usable IP is present.
create or replace function public._caller_bucket()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_raw text;
    v_ip inet;
begin
    begin
        v_raw := current_setting('request.headers', true)::json ->> 'cf-connecting-ip';
        v_ip := nullif(trim(v_raw), '')::inet;
    exception when others then
        return null;
    end;
    if v_ip is null then return null; end if;
    if family(v_ip) = 6 then return network(set_masklen(v_ip, 64))::text; end if;
    return host(v_ip);
end;
$$;

-- New-ID quota: p_per_caller per 10 minutes per caller bucket, then
-- p_global per minute overall. Requests without an IP share one bucket
-- capped at the old global rate (10/min), so a missing header never
-- tightens things for honest players. A caller over its own quota is
-- rejected BEFORE touching the global counter, so it can't drain it.
create or replace function public._new_id_ok(p_kind text, p_per_caller int, p_global int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
    v_bucket text := public._caller_bucket();
begin
    if v_bucket is null then
        if not public._throttle_ok(p_kind || ':noip', 10, interval '1 minute') then
            return false;
        end if;
    elsif not public._throttle_ok(p_kind || ':ip:' || v_bucket, p_per_caller, interval '10 minutes') then
        return false;
    end if;
    if not public._throttle_ok(p_kind, p_global, interval '1 minute') then
        return false;
    end if;
    -- Per-caller counters are one row per IP; drop expired ones so the
    -- throttle table itself can't grow without bound. Runs at most
    -- p_global times a minute (only after the global check passed).
    delete from public.rpc_throttle
        where key like '%:ip:%' and window_start < now() - interval '1 hour';
    return true;
end;
$$;

-- Total-volume bounds for `saves` (Supabase free tier = 500MB database).
-- New IDs stop at 50k rows or 300MB; past 400MB, existing rows may still
-- be saved at the same or smaller size, but can't grow. Rate limits only
-- slow minting down — these caps are what keep storage finite.
create or replace function public._saves_capacity_ok(p_new_row boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_new_row then
        return pg_total_relation_size('public.saves') < 300 * 1024 * 1024
           and (select count(*) from public.saves) < 50000;
    end if;
    return pg_total_relation_size('public.saves') < 400 * 1024 * 1024;
end;
$$;

-- Operator-only cleanup of abandoned saves (run manually from the SQL
-- editor, e.g. `select public.prune_stale_saves(365);`). Never callable
-- through the API, never scheduled automatically: there is no login, so a
-- deleted save is gone for good. Minimum age 30 days as a safety net.
create or replace function public.prune_stale_saves(p_days int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
    v_deleted int;
begin
    delete from public.saves
        where updated_at < now() - make_interval(days => greatest(coalesce(p_days, 365), 30));
    get diagnostics v_deleted = row_count;
    return v_deleted;
end;
$$;

revoke execute on function public._caller_bucket() from public, anon, authenticated;
revoke execute on function public._new_id_ok(text, int, int) from public, anon, authenticated;
revoke execute on function public._saves_capacity_ok(boolean) from public, anon, authenticated;
revoke execute on function public.prune_stale_saves(int) from public, anon, authenticated;

-- Registration with a per-caller + global mint cap. Only genuinely NEW
-- IDs consume the quota — the idempotent same-secret retry above returns before this, so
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

    -- 5 brand-new IDs per caller per 10 min, 30/min globally. A legit
    -- user registers once.
    if not public._new_id_ok('register_new', 5, 30) then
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
    if p_data is null or length(p_data::text) > 512000 then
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
        -- Near the storage ceiling, rows may be rewritten but not grown.
        if length(p_data::text) > length(v_old::text) and not public._saves_capacity_ok(false) then
            return json_build_object('ok', false, 'error', 'capacity');
        end if;
    else
        -- A brand-new character's first save is a few KB; 64KB leaves room
        -- for a delayed first sync. Existing rows keep 512KB because a full
        -- legit inventory (300+24+200 items) already serializes to ~375KB.
        if length(p_data::text) > 65536 then
            return json_build_object('ok', false, 'error', 'too_large');
        end if;
        -- New-ID minting: per-caller quota, global ceiling, total capacity.
        if not public._new_id_ok('save_new', 5, 30) then
            return json_build_object('ok', false, 'error', 'rate_limited');
        end if;
        if not public._saves_capacity_ok(true) then
            return json_build_object('ok', false, 'error', 'capacity');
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
end;
$$;
grant execute on function public.save_game(text, jsonb, jsonb) to anon;
