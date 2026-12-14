#!/usr/bin/env node
/**
 * build_dist.js — produce dist/, the publishable (obfuscated) build.
 *
 * Source files are never modified. dist/ contains:
 *   - assets/js/bundle.js  : all game scripts concatenated + obfuscated
 *   - index.html           : game <script> tags replaced by the bundle tag
 *   - everything else needed at runtime, copied as-is
 *
 * Kept raw on purpose:
 *   - howler.min.js        : vendor library, already minified
 *   - balance.js / balance_override.js : balance_editor.html loads them directly
 *
 * renameGlobals is enabled: index.html binds buttons by id in JS, so no
 * inline handlers need global names. Nothing outside the bundle may
 * reference bundle globals — keep it that way.
 */

const fs = require("fs");
const path = require("path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const JS_DIR = path.join(ROOT, "assets", "js");

// Game scripts bundled into bundle.js, in index.html load order.
const BUNDLE_FILES = [
    "i18n.js", "cloud_save.js", "utility.js", "elements.js", "music.js",
    "player.js", "equipment_icons.js", "equipment.js", "classes.js", "supporter.js",
    "combat.js", "dungeon.js", "enemy.js", "transfer.js", "anti_cheat.js", "main.js", "tips.js", "ambience.js", "version_check.js",
];

// Paths never copied into dist (dev-only dirs / unreferenced material packs).
const EXCLUDE_DIRS = new Set([
    "node_modules", ".git", ".github", ".devin", "dist", "tools", "svgdraw", "supabase", "tests", "dev",
    "assets/effects/png_sprite",
    "assets/effects/sprites",
    "assets/sprites/orig",
]);
const EXCLUDE_FILE_RE = /^(test_|verify_).*\.js$|^memo\.ja\.txt$|^package(-lock)?\.json$|^AGENTS\.md$|^ROADMAP(\.ja)?\.md$|^(fx_test|dev-effects|balance_editor|dev|item-editor)\.html$|^\.git.*$|^start_server\.bat$/;
// Raw JS files copied alongside bundle.js (not obfuscated).
const KEEP_RAW_JS = new Set(["howler.min.js", "balance.js", "balance_override.js"]);

const OBFUSCATOR_OPTIONS = {
    target: "browser",
    compact: true,
    simplify: true,
    numbersToExpressions: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.75,
    deadCodeInjection: false,
    debugProtection: true,
    disableConsoleOutput: true,
    identifierNamesGenerator: "hexadecimal",
    log: false,
    renameGlobals: true,
    selfDefending: false,
    sourceMap: false,
    splitStrings: false,
    stringArray: true,
    stringArrayEncoding: ["rc4"],
    stringArrayThreshold: 0.75,
    transformObjectKeys: false,
    unicodeEscapeSequence: false,
};

const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

function shouldCopy(src) {
    const r = rel(src);
    if (r === "") return true; // repo root itself
    const parts = r.split("/");
    for (const ex of EXCLUDE_DIRS) {
        const exParts = ex.split("/");
        if (exParts.every((seg, i) => parts[i] === seg)) return false;
    }
    if (EXCLUDE_FILE_RE.test(parts[parts.length - 1])) return false;
    if (parts[0] === "assets" && parts[1] === "js" && parts.length === 3) {
        const base = parts[2];
        if (base.endsWith(".js") && !KEEP_RAW_JS.has(base)) return false;
    }
    return true;
}

function build() {
    if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
    fs.mkdirSync(DIST, { recursive: true });

    // 1. Concatenate game scripts in load order.
    const chunks = BUNDLE_FILES.map((f) => {
        const p = path.join(JS_DIR, f);
        if (!fs.existsSync(p)) throw new Error(`missing script: ${f}`);
        return `// ==== ${f} ====\n${fs.readFileSync(p, "utf8")}`;
    });
    const bundleSrc = chunks.join("\n;\n");

    // 2. Obfuscate.
    console.log(`Obfuscating ${BUNDLE_FILES.length} files (${(bundleSrc.length / 1024).toFixed(0)} KB src)...`);
    const result = JavaScriptObfuscator.obfuscate(bundleSrc, OBFUSCATOR_OPTIONS);
    const bundleCode = result.getObfuscatedCode();
    console.log(`bundle.js: ${(bundleCode.length / 1024).toFixed(0)} KB`);

    // 3. Copy everything needed at runtime, entry by entry (cpSync refuses
    //    copying a dir into its own subdirectory, so we can't pass ROOT).
    for (const entry of fs.readdirSync(ROOT)) {
        const src = path.join(ROOT, entry);
        if (!shouldCopy(src)) continue;
        fs.cpSync(src, path.join(DIST, entry), {
            recursive: true,
            filter: (child) => shouldCopy(child),
        });
    }

    // 4. Write generated files.
    fs.mkdirSync(path.join(DIST, "assets", "js"), { recursive: true });
    fs.writeFileSync(path.join(DIST, "assets", "js", "bundle.js"), bundleCode);

    // 5. Rewrite index.html: drop bundle-file tags, insert bundle.js tag
    //    right after balance_override.js (preserves load order). Every deploy
    //    is stamped: version.json + window.GAME_VERSION let the client detect
    //    staleness, and ?v= query stamps force re-fetch of every script/css
    //    once the HTML itself is fresh (auto-update system).
    const VERSION = (process.env.GITHUB_SHA || "").slice(0, 10) || String(Date.now());
    fs.writeFileSync(path.join(DIST, "version.json"), JSON.stringify({ v: VERSION, at: Date.now() }));
    const indexPath = path.join(ROOT, "index.html");
    const bundleSet = new Set(BUNDLE_FILES);
    const lines = fs.readFileSync(indexPath, "utf8").split("\n");
    const out = [];
    let inserted = false;
    const stamp = (line) => line.replace(/(src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/, (mm, attr, p) => attr + '="./' + p + "?v=" + VERSION + '"');
    for (const line of lines) {
        const m = line.match(/<script src="\.\/assets\/js\/([^"]+)"><\/script>/);
        if (m && bundleSet.has(m[1])) continue; // bundled -> drop
        out.push(stamp(line));
        if (!inserted && m && m[1] === "balance_override.js") {
            out.push("    <script>window.GAME_VERSION = \"" + VERSION + "\";</script>");
            out.push('    <script src="./assets/js/bundle.js?v=' + VERSION + '"></script>');
            inserted = true;
        }
    }
    if (!inserted) throw new Error("balance_override.js script tag not found in index.html");
    fs.writeFileSync(path.join(DIST, "index.html"), out.join("\n"));
    console.log("version stamp: " + VERSION);

    console.log(`dist/ built at ${DIST}`);
}

build();
