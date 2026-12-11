
-- =====================================================================
-- 2026-12 cheat-friendly overrides (owner decision: full relaxation).
-- The owner plays this as a single-player sandbox and wants ANY cheat
-- items/stats to cloud-save. Magnitude caps and progression delta caps
-- are REMOVED below by redefining the three validation functions.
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
        end loop;
    end loop;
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
        if jsonb_array_length(p_item -> 'tags') > 3 then
            return false;
        end if;
        for v_entry in select * from jsonb_array_elements(p_item -> 'tags') loop
            if jsonb_typeof(v_entry) <> 'string' or length(v_entry #>> '{}') > 64 then
                return false;
            end if;
        end loop;
    end if;
    foreach v_key in array array['type', 'rarity', 'category', 'attribute', 'customName'] loop
        if (p_item ->> v_key) is not null
           and (jsonb_typeof(p_item -> v_key) <> 'string' or length(p_item ->> v_key) > 60) then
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
            if v_key = 'playerData'  and v_len > 450000 then return false; end if;
            if v_key = 'dungeonData' and v_len > 150000 then return false; end if;
            if v_key = 'enemyData'   and v_len > 30000  then return false; end if;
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
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 300 then return false; end if;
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
            if jsonb_typeof(v_inv) <> 'array' or jsonb_array_length(v_inv) > 24 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_inv) loop
                if jsonb_typeof(v_item) <> 'object' then return false; end if;
                if not public.item_shape_ok(v_item) then return false; end if;
            end loop;
        end if;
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
            if jsonb_typeof(v_d -> 'backlog') <> 'array' or jsonb_array_length(v_d -> 'backlog') > 500 then return false; end if;
            for v_item in select * from jsonb_array_elements(v_d -> 'backlog') loop
                if jsonb_typeof(v_item) <> 'string' or length(v_item #>> '{}') > 8000 then return false; end if;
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
