// ===== Cloud save (Supabase) =====
// Save data lives in the `saves` table, keyed by an unguessable UUID kept in
// localStorage. The table is RLS-locked: all access goes through the
// save_game/load_game RPC functions (supabase/setup.sql), so rows can neither
// be enumerated nor touched without knowing the UUID. Values are stored as
// the raw localStorage strings so a cloud load restores them byte-for-byte.

const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const CLOUD_KEYS = ["playerData", "dungeonData", "enemyData", "volumeData", "settingsData", "gameLang", "battleSpeed"];

const cloudSaveId = () => {
    let id = null;
    try { id = localStorage.getItem("cloudSaveId"); } catch (e) {}
    if (!id) {
        id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));
        try { localStorage.setItem("cloudSaveId", id); } catch (e) {}
    }
    return id;
};

const cloudHeaders = () => ({
    apikey: CLOUD_KEY,
    Authorization: `Bearer ${CLOUD_KEY}`,
    "Content-Type": "application/json",
});

const cloudSave = async () => {
    if (window.__wiping) return;
    const data = {};
    CLOUD_KEYS.forEach(k => {
        try { const v = localStorage.getItem(k); if (v !== null) data[k] = v; } catch (e) {}
    });
    // RPC-mediated save: the saves table itself is RLS-locked, so rows can
    // neither be enumerated nor overwritten without the unguessable UUID
    const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/save_game`, {
        method: "POST",
        headers: cloudHeaders(),
        body: JSON.stringify({ p_id: cloudSaveId(), p_data: data }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const r = await res.json();
    if (!r || r.ok !== true) throw new Error("rejected");
};

// Returns true if a cloud save existed and was applied, false if none found.
const cloudLoad = async () => {
    const res = await fetch(`${CLOUD_URL}/rest/v1/rpc/load_game`, {
        method: "POST",
        headers: cloudHeaders(),
        body: JSON.stringify({ p_id: cloudSaveId() }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const r = await res.json();
    // A wipe confirmed while this fetch was in flight must win — writing the
    // loaded snapshot now would resurrect every key just before reload
    if (window.__wiping) return false;
    if (!r || r.ok !== true || !r.data) return false;
    const data = r.data;
    // Full replace, not merge: a key absent from the cloud snapshot must also
    // be removed locally, or stale local state (e.g. an old inCombat/enemyData
    // pair) survives the load and corrupts the restored run.
    CLOUD_KEYS.forEach(k => {
        try {
            if (typeof data[k] === "string") localStorage.setItem(k, data[k]);
            else localStorage.removeItem(k);
        } catch (e) {}
    });
    return true;
};

// ===== Automatic cloud save =====
// The string export/import backup is gone, so the cloud is the only off-device
// copy — it must stay current without user action. Every 10 minutes while the
// page is open, plus a best-effort push when the tab is hidden/closed.
// All failures are silent: autosave must never interrupt the game.

const CLOUD_AUTOSAVE_MS = 10 * 60 * 1000;

const cloudAutoSavePayload = () => {
    const data = {};
    CLOUD_KEYS.forEach(k => {
        try { const v = localStorage.getItem(k); if (v !== null) data[k] = v; } catch (e) {}
    });
    return JSON.stringify({ p_id: cloudSaveId(), p_data: data });
};

// Interval autosave: only while a run actually exists.
setInterval(() => {
    try {
        if (typeof player === "undefined" || !player) return;
    } catch (e) { return; }
    cloudSave().catch(() => {});
}, CLOUD_AUTOSAVE_MS);

// Best-effort save on tab close/background. keepalive lets the request survive
// page unload, but browsers cap keepalive payloads (~64KB) — large end-game
// saves may exceed that, in which case the browser drops it silently and the
// 10-minute interval copy is the fallback. That is acceptable: this is a
// bonus layer, not the primary mechanism.
const cloudSaveOnLeave = () => {
    if (window.__wiping) return;
    try {
        if (typeof player === "undefined" || !player) return;
        saveData(); // flush the in-memory state into localStorage first
        fetch(`${CLOUD_URL}/rest/v1/rpc/save_game`, {
            method: "POST",
            headers: cloudHeaders(),
            body: cloudAutoSavePayload(),
            keepalive: true,
        }).catch(() => {});
    } catch (e) {}
};
document.addEventListener("visibilitychange", () => { if (document.hidden) cloudSaveOnLeave(); });
window.addEventListener("pagehide", cloudSaveOnLeave);

// ===== Full data wipe =====
// Removes every localStorage key INCLUDING cloudSaveId — the orphaned cloud
// row becomes permanently unreachable, so this erases the cloud save too
// without needing a server-side delete RPC. __wiping blocks every save path
// (saveData, cloudSave, the pagehide handler above) for the rest of this
// page's life, then a reload boots straight into a clean state.
const wipeAllData = () => {
    window.__wiping = true;
    CLOUD_KEYS.concat(["cloudSaveId"]).forEach(k => {
        try { localStorage.removeItem(k); } catch (e) {}
    });
    location.reload();
};
