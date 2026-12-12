// ============================================================
// versioncheck.js — auto-update follower
// ------------------------------------------------------------
// The build stamps every deploy with a version (dist/version.json +
// window.GAME_VERSION in the HTML). This polls the stamp and, when the
// deployed version moves ahead, reloads the page — but only when it is
// safe (never mid-combat), always after saveData(), through a cache-busting
// URL so even the HTML itself is re-fetched. Retry throttling prevents a
// reload loop while the CDN edge still serves the previous HTML.
// In dev (no GAME_VERSION injected) the whole module is a no-op.
// ============================================================
const versionCheck = (() => {
    const POLL_MS = 60000;        // version.json poll cadence
    const RETRY_MS = 15000;       // re-check "is it safe yet" once update seen
    const LOOP_GUARD_MS = 10 * 60 * 1000; // min time between two reload attempts
    const LS_KEY = "versionCheckLastAttempt";

    const currentVersion = () => (typeof window !== "undefined" && window.GAME_VERSION != null ? String(window.GAME_VERSION) : null);
    let pendingVersion = null;

    // Same predicate the game itself uses for "mid-combat, do not disturb":
    // endCombatAction means the fight is over but its rewards are unclaimed —
    // reloading in that window would void them, so it counts as combat.
    const unsafeNow = () => {
        try {
            if (typeof player !== "undefined" && player && player.inCombat === true) return true;
            if (typeof endCombatAction !== "undefined" && endCombatAction) return true;
            return false;
        } catch (e) { return true; }
    };

    // Loop-guard memory fallback for environments where localStorage throws
    // (private mode etc.) — without it every poll would navigate again.
    let memGuard = { v: null, at: 0 };
    const guardBlocks = () => {
        const now = Date.now();
        if (memGuard.v === pendingVersion && now - memGuard.at < LOOP_GUARD_MS) return true;
        try {
            const last = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(LS_KEY)) || "null");
            if (last && last.v === pendingVersion && now - last.at < LOOP_GUARD_MS) return true;
        } catch (e) {}
        return false;
    };
    const stampGuard = () => {
        memGuard = { v: pendingVersion, at: Date.now() };
        try { localStorage.setItem(LS_KEY, JSON.stringify({ v: pendingVersion, at: Date.now() })); } catch (e) {}
    };

    let navInFlight = false;
    const applyUpdate = () => {
        if (!pendingVersion || navInFlight) return;
        if (unsafeNow()) return; // reloading mid-combat can kill the run — wait
        // Loop guard: the CDN edge may still serve the OLD html right after
        // a deploy — if we already reloaded for this version recently, wait
        // for the edge to catch up instead of bouncing the player repeatedly.
        if (guardBlocks()) return;
        navInFlight = true; // in-memory reentrancy lock (poll + retry can land together)
        // Flush progress BEFORE leaving. Progress lives only in memory +
        // cloud (no local copy): pagehide's keepalive push is capped ~64KB
        // and can drop big saves, so await a real cloudSave (3s cap) first.
        const navigate = () => {
            // Combat can START during the async flush (auto-explore keeps
            // walking) — re-check safety at the last moment. If it became
            // unsafe, stand down and let the retry timer try again later;
            // the guard is only stamped when we actually leave.
            if (unsafeNow()) { navInFlight = false; return; }
            stampGuard();
            navInFlight = false; // release before leaving: the guard now serializes any stray timer firing during unload
            // Cache-busting navigation: the ?u= query makes the page URL
            // itself unique, so the browser must revalidate the HTML — no
            // hard refresh needed. Assets in the fresh HTML carry ?v= stamps.
            location.href = location.pathname + "?u=" + Date.now();
        };
        try { if (typeof saveData === "function") saveData(); } catch (e) {}
        if (typeof cloudSave === "function") {
            Promise.race([
                Promise.resolve().then(() => cloudSave()).catch(() => {}),
                new Promise((r) => setTimeout(r, 3000)),
            ]).then(navigate, navigate);
        } else {
            navigate();
        }
    };

    const check = async () => {
        const mine = currentVersion();
        if (!mine) return; // dev / no stamp — nothing to follow
        try {
            const r = await fetch("./version.json", { cache: "no-store" });
            if (!r.ok) return;
            const j = await r.json();
            if (j && j.v != null && String(j.v) !== mine) {
                pendingVersion = String(j.v);
                applyUpdate();
            }
        } catch (e) { /* offline / server hiccup — try again next tick */ }
    };

    const start = () => {
        if (!currentVersion()) return;
        setInterval(check, POLL_MS);
        setInterval(applyUpdate, RETRY_MS); // pending update applies the moment combat ends
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
        }
        check();
    };

    return { start, check, applyUpdate, get pendingVersion() { return pendingVersion; }, set pendingVersion(v) { pendingVersion = v; } };
})();

// Auto-start in the real game (browser). Harnesses may skip by not having
// window.GAME_VERSION — start() no-ops then.
if (typeof window !== "undefined" && typeof document !== "undefined") {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => versionCheck.start());
    } else {
        versionCheck.start();
    }
}
