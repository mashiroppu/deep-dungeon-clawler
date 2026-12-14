// test_versioncheck.js — manual-update version manager tests
// Evals the real version_check.js with browser stubs and drives its exported api.
// Core invariant under test: NOTHING ever navigates automatically — updates
// are only ever applied by an explicit user click on the banner.
const fs = require("fs");
const assert = require("assert");

const src = fs.readFileSync(require("path").join(__dirname, "..", "assets/js/version_check.js"), "utf8") + "\n;globalThis.__vc = versionCheck;";

let passCount = 0;
function t(name, fn) {
    return Promise.resolve()
        .then(fn)
        .then(() => { passCount++; console.log("ok - " + name); })
        .catch((e) => { console.error("FAIL - " + name + ": " + e.message); process.exit(1); });
}

// Minimal fake DOM element: supports the subset version_check.js uses.
function fakeEl() {
    const el = {
        _q: {},
        style: {},
        listeners: {},
        className: "",
        textContent: "",
        innerHTML: "",
        addEventListener(ev, fn) { el.listeners[ev] = fn; },
        appendChild() {},
        setAttribute() {},
        querySelector(sel) {
            if (!el._q[sel]) el._q[sel] = fakeEl();
            return el._q[sel];
        },
    };
    return el;
}

function makeWorld(gameVersion, serverVersion) {
    const intervals = [];
    const storage = {};
    const world = {
        navTarget: null,
        saveCount: 0,
        fetchCount: 0,
        intervals,
        listeners: {},
        serverVersion,          // mutable: tests rewrite it to simulate CDN flapping
        createdEls: [],
    };
    globalThis.window = { GAME_VERSION: gameVersion };
    globalThis.player = { inCombat: false };
    globalThis.saveData = () => { world.saveCount++; };
    globalThis.location = { pathname: "/deep-dungeon-clawler/", href: "" };
    Object.defineProperty(globalThis.location, "href", {
        set(v) { world.navTarget = v; }, get() { return world.navTarget; },
    });
    globalThis.localStorage = {
        getItem: (k) => (k in storage ? storage[k] : null),
        setItem: (k, v) => { storage[k] = String(v); },
        removeItem: (k) => { delete storage[k]; },
    };
    globalThis.document = {
        readyState: "complete",
        hidden: false,
        body: fakeEl(),
        createElement: () => { const el = fakeEl(); world.createdEls.push(el); return el; },
        addEventListener: (ev, fn) => { world.listeners[ev] = fn; },
    };
    globalThis.setInterval = (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; };
    globalThis.fetch = async (url, init) => {
        world.fetchCount++;
        world.lastFetchInit = init;
        return { ok: true, json: async () => ({ v: world.serverVersion, at: Date.now() }) };
    };
    (0, eval)(src);
    world.vc = globalThis.__vc;
    return world;
}

function cleanup() {
    for (const k of ["window", "player", "saveData", "location", "localStorage", "document", "setInterval", "fetch", "__vc", "cloudSave", "endCombatAction", "t"]) {
        delete globalThis[k];
    }
}

const tick = () => new Promise((r) => setTimeout(r, 30));

// Click the banner button through the listener the module actually registered
// (higher fidelity than calling the test hook: exercises the selector wiring).
function clickBannerButton(w) {
    const banner = w.createdEls.find((el) => el.className === "vc-update-banner");
    if (!banner) throw new Error("banner element not created");
    const btn = banner._q[".vc-update-btn"];
    if (!btn || !btn.listeners.click) throw new Error("click listener not registered on button");
    btn.listeners.click();
}

(async () => {
    await t("no GAME_VERSION -> total no-op (dev mode)", async () => {
        const w = makeWorld(undefined, "v999");
        await tick();
        assert.strictEqual(w.fetchCount, 0, "must not fetch without a stamp");
        assert.strictEqual(w.navTarget, null);
        cleanup();
    });

    await t("same version -> fetch happens, no banner, no navigation", async () => {
        const w = makeWorld("v1", "v1");
        await tick();
        assert.ok(w.fetchCount >= 1, "poll should fetch");
        assert.strictEqual(w.navTarget, null);
        assert.strictEqual(w.vc.bannerVisible, false, "no banner when up to date");
        cleanup();
    });

    await t("CORE INVARIANT: new version NEVER auto-navigates, even after repeated polls", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick();
        await w.vc.check(); await tick();
        await w.vc.check(); await tick();
        assert.strictEqual(w.navTarget, null, "no navigation without a user click");
        assert.strictEqual(w.saveCount, 0, "no save flush either — fully inert until clicked");
        cleanup();
    });

    await t("anti-flapping: single sighting of new version does NOT offer update", async () => {
        const w = makeWorld("v1", "v2");
        await tick(); // auto-start poll = first sighting
        assert.strictEqual(w.vc.bannerVisible, false, "one sighting is not enough");
        assert.strictEqual(w.vc.offeredVersion, null);
        cleanup();
    });

    await t("same new version twice in a row -> banner offered (still no navigation)", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick(); // second consecutive sighting
        assert.strictEqual(w.vc.offeredVersion, "v2", "confirmed after 2 consecutive polls");
        assert.strictEqual(w.vc.bannerVisible, true, "banner shown");
        assert.strictEqual(w.navTarget, null, "but NEVER navigates on its own");
        cleanup();
    });

    await t("CDN flapping (alternating versions) never reaches the banner", async () => {
        const w = makeWorld("v1", "v2");
        await tick();                       // sees v2 (1st)
        w.serverVersion = "v1";
        await w.vc.check(); await tick();   // back to match — streak resets
        w.serverVersion = "v2";
        await w.vc.check(); await tick();   // v2 again but streak is fresh (1st)
        assert.strictEqual(w.vc.offeredVersion, null, "flapping must not confirm");
        assert.strictEqual(w.vc.bannerVisible, false);
        cleanup();
    });

    await t("banner click (safe) -> saveData flush then cache-busting navigation", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick();
        assert.strictEqual(w.vc.bannerVisible, true);
        clickBannerButton(w);
        await tick();
        assert.strictEqual(w.saveCount, 1, "saveData must run before reload");
        assert.ok(w.navTarget && w.navTarget.startsWith("/deep-dungeon-clawler/?u="), "nav with cache buster, got: " + w.navTarget);
        cleanup();
    });

    await t("banner click mid-combat: first click only arms, second click within window navigates", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick();
        globalThis.player.inCombat = true;
        clickBannerButton(w);
        await tick();
        assert.strictEqual(w.navTarget, null, "accidental tap in combat must not reload");
        assert.strictEqual(w.saveCount, 0);
        clickBannerButton(w); // confirming click inside the 5s window
        await tick();
        assert.ok(w.navTarget, "confirmed click proceeds even in combat (user's choice)");
        cleanup();
    });

    await t("banner click while endCombatAction pending (unclaimed rewards) also demands confirm", async () => {
        globalThis.endCombatAction = () => {};
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick();
        clickBannerButton(w);
        await tick();
        assert.strictEqual(w.navTarget, null, "reward window requires confirm too");
        cleanup();
    });

    await t("combat starting DURING the flush stands down (no consent given at click time)", async () => {
        let resolveCloud;
        globalThis.cloudSave = () => new Promise((r) => { resolveCloud = r; });
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick();
        clickBannerButton(w); // clicked while SAFE — no combat consent
        await tick();
        globalThis.player.inCombat = true; // combat begins mid-flush
        resolveCloud();
        await tick();
        assert.strictEqual(w.navTarget, null, "must stand down when combat started during flush");
        cleanup();
    });

    await t("cloudSave present -> click waits for the flush to finish before navigating", async () => {
        let resolveCloud;
        let cloudStarted = false;
        globalThis.cloudSave = () => { cloudStarted = true; return new Promise((r) => { resolveCloud = r; }); };
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick();
        clickBannerButton(w);
        await tick();
        assert.ok(cloudStarted, "cloudSave invoked before leaving");
        assert.strictEqual(w.navTarget, null, "must NOT navigate while flush pending");
        resolveCloud();
        await tick();
        assert.ok(w.navTarget, "navigates after flush resolves");
        cleanup();
    });

    await t("fetch uses cache: no-store (CDN bypass claim)", async () => {
        const w = makeWorld("v1", "v1");
        await tick();
        assert.ok(w.lastFetchInit && w.lastFetchInit.cache === "no-store", "no-store required");
        cleanup();
    });

    await t("visibility refresh triggers a re-poll", async () => {
        const w = makeWorld("v1", "v1");
        await tick();
        const before = w.fetchCount;
        w.listeners.visibilitychange();
        await tick();
        assert.ok(w.fetchCount > before, "focus re-polls");
        cleanup();
    });

    await t("version tag element is rendered on start", async () => {
        const w = makeWorld("abc1234", "abc1234");
        await tick();
        const tag = w.createdEls.find((el) => el.className === "vc-version-tag");
        assert.ok(tag, "version tag created");
        assert.strictEqual(tag.textContent, "vabc1234");
        cleanup();
    });

    await t("offer persists once confirmed even if a stale edge briefly serves the old stamp", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        await w.vc.check(); await tick(); // confirmed v2
        assert.strictEqual(w.vc.bannerVisible, true);
        w.serverVersion = "v1";
        await w.vc.check(); await tick();
        w.serverVersion = "v2";
        await w.vc.check(); await tick();
        assert.strictEqual(w.vc.bannerVisible, true, "offer persists once confirmed");
        assert.strictEqual(w.navTarget, null);
        cleanup();
    });

    console.log("\nALL VERSIONCHECK TESTS PASSED (" + passCount + ")");
    process.exit(0);
})();
