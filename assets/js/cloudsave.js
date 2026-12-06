// ===== Cloud save (Supabase) =====
// Save data is stored as JSON in a public `saves` table, keyed by an
// unguessable UUID kept in localStorage. Values are stored as the raw
// localStorage strings so a cloud load restores them byte-for-byte.

const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const CLOUD_TABLE = "saves";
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
    const data = {};
    CLOUD_KEYS.forEach(k => {
        try { const v = localStorage.getItem(k); if (v !== null) data[k] = v; } catch (e) {}
    });
    const res = await fetch(`${CLOUD_URL}/rest/v1/${CLOUD_TABLE}`, {
        method: "POST",
        headers: { ...cloudHeaders(), Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ id: cloudSaveId(), data, updated_at: new Date().toISOString() }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
};

// Returns true if a cloud save existed and was applied, false if none found.
const cloudLoad = async () => {
    const res = await fetch(`${CLOUD_URL}/rest/v1/${CLOUD_TABLE}?id=eq.${encodeURIComponent(cloudSaveId())}&select=data`, {
        headers: cloudHeaders(),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length || !rows[0].data) return false;
    const data = rows[0].data;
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
