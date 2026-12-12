const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
const need = (s, a, tag) => { if (!s.includes(a)) { console.error("FAIL anchor: " + tag); process.exit(1); } };

// ---- 1. index.html: script tag after ambience.js ----
let h = rd("index.html");
const hOld = '    <script src="./assets/js/ambience.js"></script>';
need(h, hOld, "index ambience");
h = h.replace(hOld, hOld + '\n    <script src="./assets/js/versioncheck.js"></script>');
wr("index.html", h);
console.log("index.html ok");

// ---- 2. script-order-guard hook ----
let g = rd(".devin/hooks/script-order-guard.js");
const gOld = '    "ambience.js",';
need(g, gOld, "guard ambience");
g = g.replace(gOld, gOld + '\n    "versioncheck.js",');
wr(".devin/hooks/script-order-guard.js", g);
console.log("script-order-guard ok");

// ---- 3. build-dist.js ----
let b = rd("tools/build-dist.js");

// 3a. bundle list
const lOld = '"combat.js", "dungeon.js", "enemy.js", "transfer.js", "main.js", "tips.js", "ambience.js",';
need(b, lOld, "bundle list");
b = b.replace(lOld, '"combat.js", "dungeon.js", "enemy.js", "transfer.js", "main.js", "tips.js", "ambience.js", "versioncheck.js",');

// 3b. version stamping + cache-busted rewrite — replace section 5 wholesale
const s5Old = `    // 5. Rewrite index.html: drop bundle-file tags, insert bundle.js tag
    //    right after balance-override.js (preserves load order).
    const indexPath = path.join(ROOT, "index.html");
    const bundleSet = new Set(BUNDLE_FILES);
    const lines = fs.readFileSync(indexPath, "utf8").split("\\n");
    const out = [];
    let inserted = false;
    for (const line of lines) {
        const m = line.match(/<script src="\\.\\/assets\\/js\\/([^"]+)"><\\/script>/);
        if (m && bundleSet.has(m[1])) continue; // bundled -> drop
        out.push(line);
        if (!inserted && m && m[1] === "balance-override.js") {
            out.push('    <script src="./assets/js/bundle.js"></script>');
            inserted = true;
        }
    }
    if (!inserted) throw new Error("balance-override.js script tag not found in index.html");
    fs.writeFileSync(path.join(DIST, "index.html"), out.join("\\n"));`;
need(b, s5Old, "section 5");
const s5New = `    // 5. Rewrite index.html: drop bundle-file tags, insert bundle.js tag
    //    right after balance-override.js (preserves load order). Every deploy
    //    is stamped: version.json + window.GAME_VERSION let the client detect
    //    staleness, and ?v= query stamps force re-fetch of every script/css
    //    once the HTML itself is fresh (auto-update system).
    const VERSION = (process.env.GITHUB_SHA || "").slice(0, 10) || String(Date.now());
    fs.writeFileSync(path.join(DIST, "version.json"), JSON.stringify({ v: VERSION, at: Date.now() }));
    const indexPath = path.join(ROOT, "index.html");
    const bundleSet = new Set(BUNDLE_FILES);
    const lines = fs.readFileSync(indexPath, "utf8").split("\\n");
    const out = [];
    let inserted = false;
    const stamp = (line) => line.replace(/(src|href)="\\.\\/(assets\\/[^"]+\\.(?:js|css))"/, (mm, attr, p) => attr + '="./' + p + "?v=" + VERSION + '"');
    for (const line of lines) {
        const m = line.match(/<script src="\\.\\/assets\\/js\\/([^"]+)"><\\/script>/);
        if (m && bundleSet.has(m[1])) continue; // bundled -> drop
        out.push(stamp(line));
        if (!inserted && m && m[1] === "balance-override.js") {
            out.push("    <script>window.GAME_VERSION = \\"" + VERSION + "\\";</script>");
            out.push('    <script src="./assets/js/bundle.js?v=' + VERSION + '"></script>');
            inserted = true;
        }
    }
    if (!inserted) throw new Error("balance-override.js script tag not found in index.html");
    fs.writeFileSync(path.join(DIST, "index.html"), out.join("\\n"));
    console.log("version stamp: " + VERSION);`;
b = b.replace(s5Old, s5New);
wr("tools/build-dist.js", b);
console.log("build-dist.js ok");
console.log("ALL PATCHED");
