// ============================================================
// version_check.js — manual-update version manager
// ------------------------------------------------------------
// The build stamps every deploy with a version (dist/version.json +
// window.GAME_VERSION in the HTML). This polls the stamp and, when the
// deployed version moves ahead, shows a small update banner — the player
// decides when to apply it. NOTHING in this module ever navigates or
// reloads the page on its own: forced reloads mid-run were killing
// players' sessions, and CDN edge nodes disagreeing about version.json
// right after a deploy could bounce players repeatedly.
//
// Anti-flapping: GitHub Pages edge caches serve mixed old/new stamps for
// a while after each deploy, so a single mismatch proves nothing — the
// same newer version must be seen on CONSECUTIVE polls before the banner
// appears. When the remote stamp matches ours again, the streak resets.
//
// Applying the update flushes progress first (saveData + cloudSave, 3s
// cap) and navigates through a cache-busting URL so even the HTML itself
// is re-fetched. If clicked mid-combat the button demands one confirming
// click first, because reloading in the combat window can void the run.
// In dev (no GAME_VERSION injected) the whole module is a no-op.
// ============================================================
const versionCheck = (() => {
    const POLL_MS = 60000;          // version.json poll cadence
    const CONFIRM_POLLS = 2;        // consecutive sightings required before offering
    const CONFIRM_CLICK_MS = 5000;  // window for the second (confirming) click in combat

    const currentVersion = () => (typeof window !== "undefined" && window.GAME_VERSION != null ? String(window.GAME_VERSION) : null);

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

    const txt = (key, fallback) => {
        try { if (typeof t === "function") { const v = t(key); if (v && v !== key) return v; } } catch (e) {}
        return fallback;
    };

    // ---- banner DOM (created lazily, once) ----
    let bannerEl = null;
    let dismissedFor = null;    // version string the player waved off (per-version dismiss)
    let confirmArmedUntil = 0;
    let confirmRevertTimer = null;
    const bannerButton = () => (bannerEl ? bannerEl.querySelector(".vc-update-btn") : null);

    const onUpdateClick = () => {
        // Mid-combat the first click only arms the confirm state — reloading in
        // the combat window can kill the run, so an accidental tap must not fire.
        if (unsafeNow() && Date.now() > confirmArmedUntil) {
            confirmArmedUntil = Date.now() + CONFIRM_CLICK_MS;
            const btn = bannerButton();
            if (btn) btn.textContent = txt("update.confirm", "In combat — click again to update");
            if (confirmRevertTimer) clearTimeout(confirmRevertTimer);
            confirmRevertTimer = setTimeout(() => {
                const b = bannerButton();
                if (b) b.textContent = txt("update.now", "Update");
            }, CONFIRM_CLICK_MS);
            return;
        }
        // Reaching here means either the click landed while safe, or the player
        // explicitly confirmed during combat — record which, so the post-flush
        // re-check can tell consent apart from a fight that started later.
        proceedUpdate(unsafeNow());
    };

    const ensureBanner = () => {
        if (bannerEl) return bannerEl;
        if (typeof document === "undefined" || !document.createElement || !document.body) return null;
        bannerEl = document.createElement("div");
        bannerEl.className = "vc-update-banner";
        bannerEl.style.display = "none";
        bannerEl.innerHTML =
            '<span class="vc-update-text"></span>' +
            '<button type="button" class="vc-update-btn"></button>' +
            '<button type="button" class="vc-update-close">×</button>';
        bannerEl.querySelector(".vc-update-close").setAttribute("aria-label", txt("common.close", "Close"));
        document.body.appendChild(bannerEl);
        bannerEl.querySelector(".vc-update-btn").addEventListener("click", onUpdateClick);
        bannerEl.querySelector(".vc-update-close").addEventListener("click", () => {
            // Dismiss is per-version: the banner stays hidden for the version the
            // player waved off, but a NEWER confirmed version re-shows it, and in
            // any case it comes back on next boot if still outdated.
            bannerEl.style.display = "none";
            dismissedFor = offeredVersion;
        });
        return bannerEl;
    };

    const showBanner = () => {
        if (dismissedFor && dismissedFor === offeredVersion) return;
        const el = ensureBanner();
        if (!el) return;
        el.querySelector(".vc-update-text").textContent = txt("update.available", "New version available");
        const btn = bannerButton();
        // While the combat-confirm is armed the button carries the confirm
        // warning — a stray poll must not silently revert it back to "Update".
        if (btn && Date.now() > confirmArmedUntil) btn.textContent = txt("update.now", "Update");
        el.style.display = "";
    };

    // ---- apply flow (user-initiated only — never called automatically) ----
    let navInFlight = false;
    const proceedUpdate = (combatConsented) => {
        if (navInFlight) return;
        navInFlight = true;
        const navigate = () => {
            navInFlight = false;
            // Combat can START during the async flush (auto-explore keeps
            // walking) — re-check safety at the last moment. Stand down unless
            // the player explicitly consented to a mid-combat update via the
            // confirming click; an unconsented reload here can void the run.
            if (!combatConsented && unsafeNow()) return;
            // Cache-busting navigation: the ?u= query makes the page URL itself
            // unique, so the browser must revalidate the HTML — assets in the
            // fresh HTML carry ?v= stamps.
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

    // ---- detection with anti-flapping ----
    let lastRemote = null;      // last mismatched remote version seen
    let consecutive = 0;        // how many polls in a row reported that same version
    let offeredVersion = null;  // version the banner is offering (once confirmed)

    const check = async () => {
        const mine = currentVersion();
        if (!mine) return; // dev / no stamp — nothing to follow
        try {
            const r = await fetch("./version.json", { cache: "no-store" });
            if (!r.ok) return;
            const j = await r.json();
            if (!j || j.v == null) return;
            const remote = String(j.v);
            if (remote === mine) {
                // Edge cache settled back onto our version — any streak breaks.
                lastRemote = null;
                consecutive = 0;
                return;
            }
            if (offeredVersion === remote) {
                // Already confirmed — keep it visible. This sighting is for the
                // OLD offer, not a new candidate, so it must not count toward
                // some other version's consecutive streak.
                lastRemote = null;
                consecutive = 0;
                showBanner();
                return;
            }
            if (remote === lastRemote) consecutive++;
            else { lastRemote = remote; consecutive = 1; }
            if (consecutive >= CONFIRM_POLLS) {
                offeredVersion = remote;
                showBanner();
            }
        } catch (e) { /* offline / server hiccup — try again next tick */ }
    };

    // ---- subtle version tag (support/debug: "which build is this?") ----
    const showVersionTag = () => {
        const v = currentVersion();
        if (!v) return;
        if (typeof document === "undefined" || !document.createElement || !document.body) return;
        const tag = document.createElement("div");
        tag.className = "vc-version-tag";
        tag.textContent = "v" + v;
        document.body.appendChild(tag);
    };

    let started = false;
    const start = () => {
        if (!currentVersion() || started) return;
        started = true;
        if (document.readyState === "loading" || !document.body) {
            document.addEventListener("DOMContentLoaded", () => { showVersionTag(); });
        } else {
            showVersionTag();
        }
        setInterval(check, POLL_MS);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
        check();
    };

    return {
        start, check, proceedUpdate, showBanner,
        get offeredVersion() { return offeredVersion; },
        get consecutive() { return consecutive; },
        get bannerVisible() { return !!(bannerEl && bannerEl.style.display !== "none"); },
        // test hooks
        _reset: () => { lastRemote = null; consecutive = 0; offeredVersion = null; dismissedFor = null; confirmArmedUntil = 0; },
        _onUpdateClick: onUpdateClick,
    };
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
