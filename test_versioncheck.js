// test_versioncheck.js — auto-update follower logic tests
// Evals the real versioncheck.js with browser stubs and drives its exported api.
const fs = require("fs");
const assert = require("assert");

const src = fs.readFileSync("assets/js/versioncheck.js", "utf8") + "\n;globalThis.__vc = versionCheck;";

let passCount = 0;
function t(name, fn) {
    return Promise.resolve()
        .then(fn)
        .then(() => { passCount++; console.log("ok - " + name); })
        .catch((e) => { console.error("FAIL - " + name + ": " + e.message); process.exit(1); });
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
        addEventListener: (ev, fn) => { world.listeners[ev] = fn; },
    };
    globalThis.setInterval = (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; };
    globalThis.fetch = async (url, init) => {
        world.fetchCount++;
        world.lastFetchInit = init;
        return { ok: true, json: async () => ({ v: serverVersion, at: Date.now() }) };
    };
    (0, eval)(src);
    world.vc = globalThis.__vc;
    return world;
}

function cleanup() {
    for (const k of ["window", "player", "saveData", "location", "localStorage", "document", "setInterval", "fetch", "__vc"]) {
        delete globalThis[k];
    }
}

const tick = () => new Promise((r) => setTimeout(r, 30));

(async () => {
    await t("no GAME_VERSION -> total no-op (dev mode)", async () => {
        const w = makeWorld(undefined, "v999");
        await tick();
        assert.strictEqual(w.fetchCount, 0, "must not fetch without a stamp");
        assert.strictEqual(w.navTarget, null);
        cleanup();
    });

    await t("same version -> fetch happens, no reload", async () => {
        const w = makeWorld("v1", "v1");
        await tick();
        assert.ok(w.fetchCount >= 1, "poll should fetch");
        assert.strictEqual(w.navTarget, null, "no navigation");
        cleanup();
    });

    await t("new version + safe -> saveData then cache-busting navigation", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        assert.strictEqual(w.saveCount, 1, "saveData must run before reload");
        assert.ok(w.navTarget && w.navTarget.startsWith("/deep-dungeon-clawler/?u="), "nav with cache buster, got: " + w.navTarget);
        cleanup();
    });

    await t("new version + in combat -> NO reload while fighting", async () => {
        const w = makeWorld("v1", "v2");
        globalThis.player.inCombat = true;
        await tick();
        assert.strictEqual(w.navTarget, null, "must wait during combat");
        assert.strictEqual(w.saveCount, 0);
        assert.strictEqual(w.vc.pendingVersion, "v2", "update stays pending");
        cleanup();
    });

    await t("pending update applies once combat ends (retry tick)", async () => {
        const w = makeWorld("v1", "v2");
        globalThis.player.inCombat = true;
        await tick();
        assert.strictEqual(w.navTarget, null);
        // combat ends, retry interval fires
        globalThis.player.inCombat = false;
        const retry = w.intervals.find((i) => i.ms === 15000);
        assert.ok(retry, "retry interval registered");
        retry.fn();
        assert.ok(w.navTarget, "reloads after combat end");
        assert.strictEqual(w.saveCount, 1);
        cleanup();
    });

    await t("loop guard: same target version within 10min does not re-reload", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        assert.ok(w.navTarget, "first reload happened");
        // simulate landing on stale edge cache: same old GAME_VERSION, same pending target
        w.navTarget = null;
        w.vc.applyUpdate();
        assert.strictEqual(w.navTarget, null, "guard blocks immediate re-reload");
        cleanup();
    });

    await t("visibility refresh triggers a poll", async () => {
        const w = makeWorld("v1", "v1");
        await tick();
        const before = w.fetchCount;
        w.listeners.visibilitychange();
        await tick();
        assert.ok(w.fetchCount > before, "focus re-polls");
        cleanup();
    });

    await t("cloudSave present -> navigation waits for the flush to finish", async () => {
        // cloudSave must exist before the module evals: the auto-start poll
        // sees v1!=v2 and begins the guarded apply flow immediately.
        let resolveCloud;
        let cloudStarted = false;
        globalThis.cloudSave = () => { cloudStarted = true; return new Promise((r) => { resolveCloud = r; }); };
        const w = makeWorld("v1", "v2");
        await tick();
        assert.ok(cloudStarted, "cloudSave invoked before leaving");
        assert.strictEqual(w.navTarget, null, "must NOT navigate while flush pending");
        resolveCloud();
        await tick();
        assert.ok(w.navTarget, "navigates after flush resolves");
        delete globalThis.cloudSave;
        cleanup();
    });

    await t("fetch uses cache: no-store (CDN bypass claim)", async () => {
        const w = makeWorld("v1", "v1");
        await tick();
        assert.ok(w.lastFetchInit && w.lastFetchInit.cache === "no-store", "no-store required, got: " + JSON.stringify(w.lastFetchInit));
        cleanup();
    });

    await t("endCombatAction pending (unclaimed rewards) blocks reload", async () => {
        globalThis.endCombatAction = () => {};
        const w = makeWorld("v1", "v2");
        await tick();
        assert.strictEqual(w.navTarget, null, "reward-claim window must not reload");
        assert.strictEqual(w.saveCount, 0);
        delete globalThis.endCombatAction;
        cleanup();
    });

    await t("combat starting DURING the flush stands down, retry not stalled by guard", async () => {
        let resolveCloud;
        globalThis.cloudSave = () => new Promise((r) => { resolveCloud = r; });
        const w = makeWorld("v1", "v2");
        await tick();
        globalThis.player.inCombat = true; // combat begins mid-flush
        resolveCloud();
        await tick();
        assert.strictEqual(w.navTarget, null, "must stand down when combat started during flush");
        // crucially the loop guard was never stamped: once combat ends an
        // immediate retry proceeds (no 10-minute stall)
        globalThis.player.inCombat = false;
        w.vc.applyUpdate();
        await tick();
        resolveCloud();
        await tick();
        assert.ok(w.navTarget, "retry proceeds without guard stall");
        delete globalThis.cloudSave;
        cleanup();
    });

    await t("guard does not block a NEWER version (v2 attempt, then v3 detected)", async () => {
        const w = makeWorld("v1", "v2");
        await tick();
        assert.ok(w.navTarget, "first nav for v2");
        w.vc.pendingVersion = "v3";
        w.navTarget = null;
        w.vc.applyUpdate();
        assert.ok(w.navTarget, "v3 passes the v2 guard");
        cleanup();
    });

    console.log("\nALL VERSIONCHECK TESTS PASSED (" + passCount + ")");
    process.exit(0);
})();
