const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
const need = (s, a, tag) => { if (!s.includes(a)) { console.error("FAIL anchor: " + tag); process.exit(1); } };

// ---- test_versioncheck.js updates ----
let t = rd("test_versioncheck.js");

// capture fetch init
const fOld = '    globalThis.fetch = async () => {\n        world.fetchCount++;\n        return { ok: true, json: async () => ({ v: serverVersion, at: Date.now() }) };\n    };';
need(t, fOld, "fetch stub");
t = t.replace(fOld, '    globalThis.fetch = async (url, init) => {\n        world.fetchCount++;\n        world.lastFetchInit = init;\n        return { ok: true, json: async () => ({ v: serverVersion, at: Date.now() }) };\n    };');

// new tests before the final summary
const endAnchor = '    console.log("\\nALL VERSIONCHECK TESTS PASSED';
need(t, endAnchor, "summary");
const newTests = `    await t("fetch uses cache: no-store (CDN bypass claim)", async () => {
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

`;
t = t.replace(endAnchor, newTests + endAnchor);
wr("test_versioncheck.js", t);
console.log("test updated");

// ---- build-dist.js: anticheat into bundle (production 404 + renameGlobals isolation fix) ----
let b = rd("tools/build-dist.js");
const aOld = '"combat.js", "dungeon.js", "enemy.js", "transfer.js", "main.js", "tips.js", "ambience.js", "versioncheck.js",';
need(b, aOld, "bundle list v2");
b = b.replace(aOld, '"combat.js", "dungeon.js", "enemy.js", "transfer.js", "anticheat.js", "main.js", "tips.js", "ambience.js", "versioncheck.js",');
wr("tools/build-dist.js", b);
console.log("build-dist anticheat ok");
console.log("ALL PATCHED");
