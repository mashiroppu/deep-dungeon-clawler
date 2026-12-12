// ===== Cloud save (Supabase) =====
// The cloud is the ONLY home for game state. localStorage keeps just two
// things: credentials (the unguessable save UUID + the transfer secret) and
// device preferences (volume/settings/lang/battleSpeed) — never progress.
//
// Game state lives in `__gameSnapshot`, a plain object of JSON strings using
// the exact serialization localStorage used ({playerData, dungeonData,
// enemyData}). Downstream parsers are unchanged; only the store moved.
// saveData() (main.js) writes snapshot keys and marks the state dirty;
// pushes are debounced (saveData fires per combat tick) with a 60s
// safety-net interval plus a best-effort keepalive push on unload.
//
// The saves table is RLS-locked: all access goes through the
// save_game/load_game RPC functions (supabase/setup.sql), so rows can
// neither be enumerated nor touched without the UUID. Server-side
// validation (validate_game_save + delta caps) rejects implausible data —
// the client alone can never be trusted.

const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
// Keys the cloud owns. Settings intentionally stay local: they are device
// preferences, not progress, and editing them gains nothing.
const GAME_KEYS = ["playerData", "dungeonData", "enemyData"];

// In-memory snapshot — the single source of truth for game-state strings.
// Mutated in place so any holder sees the same object. A pre-seeded
// globalThis.__gameSnapshot is adopted so test harnesses (which may load
// this file in an eval context where a fresh let-binding would shadow the
// seeded global) inject through the same object the game writes to.
let __gameSnapshot = (typeof globalThis.__gameSnapshot === "object" && globalThis.__gameSnapshot)
    || { playerData: null, dungeonData: null, enemyData: null };
let __saveDirty = false;
let __lastCloudSync = 0;
let __cloudFlushTimer = null;

// ----- Credentials (obfuscated local storage) -----
// These keys are identity, not save data: without them every reload would
// mint a new cloud row and the old save would be unreachable. Values are
// lightly obfuscated so the raw UUID/secret never sits in plain sight — a
// bookmarklet can still dig them out, so the real anti-cheat boundary is
// server-side validation, not this.
const _obfKeyId = "_kc1";
const _obfKeySecret = "_kc2";
const _obf = (s) => {
    try { return btoa([...String(s)].map(c => String.fromCharCode(c.charCodeAt(0) ^ 0x5a)).join("")); }
    catch (e) { return null; }
};
const _deobf = (s) => {
    try { return [...atob(s)].map(c => String.fromCharCode(c.charCodeAt(0) ^ 0x5a)).join(""); }
    catch (e) { return null; }
};
const _credGet = (key) => {
    let v = null;
    try { v = _deobf(localStorage.getItem(key)); } catch (e) {}
    return v && v.length >= 8 ? v : null;
};
const _credSet = (key, v) => {
    try { const o = _obf(v); if (o) localStorage.setItem(key, o); } catch (e) {}
};

const _newUuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));

const cloudSaveId = () => {
    let id = _credGet(_obfKeyId);
    if (!id) {
        // Migrate the legacy plain-text key, then drop it
        try { id = localStorage.getItem("cloudSaveId"); } catch (e) {}
        if (id) _credSet(_obfKeyId, id);
        try { localStorage.removeItem("cloudSaveId"); } catch (e) {}
    }
    if (!id) { id = _newUuid(); _credSet(_obfKeyId, id); }
    return id;
};

const cloudHeaders = () => ({
    apikey: CLOUD_KEY,
    Authorization: `Bearer ${CLOUD_KEY}`,
    "Content-Type": "application/json",
});

// ----- Snapshot plumbing (called by saveData in main.js) -----
const markSaveDirty = () => {
    __saveDirty = true;
    if (__cloudFlushTimer) return;
    // Debounce: saveData can fire many times per second in combat. Push once
    // the burst settles; the interval below caps worst-case loss at ~1 min.
    __cloudFlushTimer = setTimeout(() => {
        __cloudFlushTimer = null;
        if (__saveDirty) cloudSave().catch(() => {});
    }, 8000);
};

// ----- RPCs -----

const _cloudSaveCall = async (withFlags) => {
    const body = { p_id: cloudSaveId(), p_data: __gameSnapshot };
    if (withFlags) body.p_flags = { suspect: (typeof __suspectCount !== "undefined" ? __suspectCount : 0) };
    const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/save_game`, {
        method: "POST",
        headers: cloudHeaders(),
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const r = await res.json();
    if (!r || r.ok !== true) throw new Error("rejected");
};

// ----- Save-failure visibility -----
// Rejections (bad_save/too_large/implausible) are PERMANENT: the server never accepts
// that shape again, and the silent catch chain meant invisible data loss.
let __cloudFailStreak = 0;
const cloudSaveWarning = (show) => {
    let el = document.getElementById("cloud-save-warning");
    if (!show) { if (el) el.style.display = "none"; return; }
    if (!el) {
        el = document.createElement("div");
        el.id = "cloud-save-warning";
        el.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:9999;background:#4d1111;color:#ffd7d7;border:1px solid #a33;border-radius:6px;padding:6px 10px;font-size:12px;max-width:280px;pointer-events:none;";
        document.body.appendChild(el);
    }
    el.textContent = (typeof t === "function" ? t("cs.saveFail") : null) || "SAVE FAILING";
    el.style.display = "block";
};
const __cloudNoteFailure = (e) => {
    __cloudFailStreak++;
    if ((e && e.message === "rejected") || __cloudFailStreak >= 5) cloudSaveWarning(true);
};
const __cloudNoteSuccess = () => { __cloudFailStreak = 0; cloudSaveWarning(false); };
const cloudSave = async () => {
    if (window.__wiping || window.__cloudDisabled) return;
    // Clear dirty BEFORE the flight, not after: a saveData() landing while the
    // push is in flight re-marks the flag, and clearing on completion would
    // silently drop that newer change from ever being pushed.
    __saveDirty = false;
    try {
        await _cloudSaveCall(true);
    } catch (e) {
        // Old SQL deployed (2-arg save_game still live): PostgREST answers
        // 404 for the unknown 3-arg signature. The flagless call keeps saves
        // working until the updated setup.sql runs — never retry flagless on
        // a validation rejection (it would fail the same).
        if (e && e.message === "HTTP 404") await _cloudSaveCall(false);
        else { __cloudNoteFailure(e); __saveDirty = true; throw e; }
    }
    __cloudNoteSuccess();

    __lastCloudSync = Date.now();
};

// Fetches the cloud snapshot into __gameSnapshot. Returns true if a save
// existed. Callers then run hydratePlayer()/hydrateDungeon().
const cloudLoad = async () => {
    if (window.__wiping || window.__cloudDisabled) return false;
    const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/load_game`, {
        method: "POST",
        headers: cloudHeaders(),
        body: JSON.stringify({ p_id: cloudSaveId() }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const r = await res.json();
    // A wipe confirmed while this fetch was in flight must win
    if (window.__wiping) return false;
    if (!r || r.ok !== true || !r.data) return false;
    const data = r.data;
    GAME_KEYS.forEach(k => {
        __gameSnapshot[k] = typeof data[k] === "string" ? data[k] : null;
    });
    return true;
};

// Hydrate the global game objects from the snapshot. Player first: dungeon
// progress must never be adopted without an owner (orphan-save rule).
const hydrateGameState = () => {
    if (typeof hydratePlayer === "function") hydratePlayer();
    if (typeof hydrateDungeon === "function") hydrateDungeon();
};

// ----- ID login (save recovery) -----
// Resolves a player ID to its save credentials via the passwordless
// login_player RPC and writes them into the local credential slots. The
// caller reloads the page afterwards — boot then loads the recovered save
// through the normal path, so no boot logic is duplicated here.
// Returns {ok:true} or {ok:false,error}; network failures throw.
const cloudLoginWithId = async (rawId) => {
    const id = String(rawId || "").trim().toLowerCase();
    // Same shape rule as transferIdValid — duplicated so this file stays
    // load-order independent
    if (!/^[a-z0-9_-]{3,16}$/.test(id)) return { ok: false, error: "invalid" };
    const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/login_player`, {
        method: "POST",
        headers: cloudHeaders(),
        body: JSON.stringify({ p_id: id }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const r = await res.json();
    if (!r || r.ok !== true || !r.save_id) return { ok: false, error: (r && r.error) || "not_found" };
    _credSet(_obfKeyId, r.save_id);
    if (r.secret) _credSet(_obfKeySecret, r.secret);
    // Verify the write actually stuck — in storage-restricted browsers the
    // reload would otherwise boot into a brand-new empty save, looking like
    // a failed recovery (or worse, a lost one)
    if (_credGet(_obfKeyId) !== r.save_id) return { ok: false, error: "storage" };
    if (r.secret && _credGet(_obfKeySecret) !== r.secret) return { ok: false, error: "storage" };
    // Block every save path for the rest of this page's life: the caller
    // reloads into the recovered identity, and any push in the window before
    // that (pagehide keepalive, a pending debounce) would write this fresh
    // device's empty snapshot INTO the recovered save row — destroying the
    // very data the player is trying to recover
    window.__wiping = true;
    return { ok: true };
};

// ----- Automatic cloud save -----

// Safety net: flush whenever dirty, at most every 60 s. Debounced pushes in
// markSaveDirty keep routine latency ~8 s.
setInterval(() => {
    if (window.__wiping || window.__cloudDisabled) return;
    try {
        if (typeof player === "undefined" || !player) return;
    } catch (e) { return; }
    if (__saveDirty) cloudSave().catch(() => {});
}, 60 * 1000);

// Best-effort save on tab close/background. keepalive lets the request
// survive page unload (~64KB payload cap — large saves may be dropped, in
// which case the last interval/debounce copy stands). Bonus layer, silent.
const cloudSaveOnLeave = () => {
    if (window.__wiping || window.__cloudDisabled) return;
    try {
        if (typeof player === "undefined" || !player) return;
        saveData(); // flush in-memory state into the snapshot first
        const body = { p_id: cloudSaveId(), p_data: __gameSnapshot,
            p_flags: { suspect: (typeof __suspectCount !== "undefined" ? __suspectCount : 0) } };
        fetch(`${CLOUD_URL}/rest/v1/rpc/save_game`, {
            method: "POST",
            headers: cloudHeaders(),
            body: JSON.stringify(body),
            keepalive: true,
        }).catch(() => {});
    } catch (e) {}
};
document.addEventListener("visibilitychange", () => { if (document.hidden) cloudSaveOnLeave(); });
window.addEventListener("pagehide", cloudSaveOnLeave);

// ----- Full data wipe -----
// Clears every local key INCLUDING both credentials — the orphaned cloud
// row becomes permanently unreachable, erasing the cloud save without a
// delete RPC. __wiping blocks every save path for the rest of this page's
// life, then a reload boots into a fresh identity.
const wipeAllData = () => {
    window.__wiping = true;
    ["volumeData", "settingsData", "gameLang", "battleSpeed", _obfKeyId, _obfKeySecret, "cloudSaveId"].forEach(k => {
        try { localStorage.removeItem(k); } catch (e) {}
    });
    location.reload();
};
