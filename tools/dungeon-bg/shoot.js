#!/usr/bin/env node
// tools/dungeon-bg/shoot.js — real-game screenshot harness for the
// .dungeon-bg background layer (hall.webp stage + torch flames).
//
// Starts a static server for the repo root, then drives headless Edge
// through injected wrapper pages (/__shoot.html?scene=...) that stub the
// Supabase cloud RPCs in-memory — no save is ever written anywhere.
//
// Usage: node tools/dungeon-bg/shoot.js [scene-filter] [--debug]
//   scene-filter : substring match on scene names (create|hub|hub-menu)
//   --debug      : inject lime/magenta outlines around .dbg-* boxes so the
//                  stage cover math and torch anchor points can be verified
//                  before the art assets exist
//
// Output: .devin/tmp-bg/shots/<scene>-<w>x<h>[-debug].png

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn } = require("child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const OUT_DIR = path.join(ROOT, ".devin", "tmp-bg", "shots");
const INDEX_HTML = path.join(ROOT, "index.html");
const WRAPPER_PATH = "/__shoot.html";

const EDGE_CANDIDATES = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

const VIEWPORTS = [
    [1920, 1080],
    [1366, 768],
    [2560, 1080],
    [390, 844],
];

const SCENES = ["create", "hub", "hub-menu", "loadout", "combat-fx"];

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".webm": "video/webm",
    ".mp4": "video/mp4",
    ".txt": "text/plain; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json",
};

// ---------- save fixture (hub scenes) ----------

const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Minimal mid-run warrior — every field objectValidation()/hydratePlayer()
// would fill is still provided so the boot path exercises real data.
const fixturePlayer = (cls) => ({
    name: "Shot", lvl: 25, cls: cls || "warrior", allocated: true,
    difficulty: "normal", maxDiffTier: 0,
    stats: { hp: 800, hpMax: 800, hpPercent: 100, atk: 120, def: 60, pen: 0, atkSpd: 0.9, vamp: 0, critRate: 5, critDmg: 50, dodge: 3 },
    baseStats: { hp: 800, atk: 120, def: 60, pen: 0, atkSpd: 0.9, vamp: 0, critRate: 5, critDmg: 50, dodge: 3 },
    equippedStats: {},
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 0, dodge: 0, thorns: 0 },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    inventory: { consumables: [], equipment: [] },
    wardedItems: [], equipped: [], skills: [], dungeonSlots: [],
    abilityLoadout: [], abilityCharges: {}, abilityCds: {}, abilityRanks: {},
    combatBuffs: [], shield: 0,
    gold: 777, crystals: 120, playtime: 7384, kills: 43, deaths: 1,
    ngPlus: 0, inCombat: false, blessing: 1,
    loginBonus: { lastClaim: todayKey(), streak: 4 },
});

// Mirrors the game's own `let dungeon = {...}` default shape plus a little
// progress so floor/room counters render real values.
const fixtureDungeon = () => ({
    progress: { floor: 3, room: 2, floorLimit: 100, roomLimit: 10, roomKills: 1, roomKillReq: 4 },
    clearedFloors: { 1: true, 2: true },
    clearedTiers: {},
    replayFloor: 0,
    warhorn: { hp: 0, atk: 0, def: 0 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.0 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 40, runtime: 7384, items: 12, goldEarned: 5000, damageTaken: 200 },
    backlog: [], action: 0,
});

// cloudLoad() expects data.* fields to be JSON strings (double-encoded).
const fixtureSnapshot = (cls) => ({
    playerData: JSON.stringify(fixturePlayer(cls)),
    dungeonData: JSON.stringify(fixtureDungeon()),
    enemyData: null,
});

// ---------- wrapper page transform ----------

const escJson = (s) => s.replace(/</g, "\\u003c");

const BOOTSTRAP = (scene, snapshotJson, hasSave, probe) => `
(function () {
    "use strict";
    var SCENE = ${JSON.stringify(scene)};
    var SNAPSHOT = ${snapshotJson};
    var PROBE = ${probe ? "true" : "false"};

    // --- Cloud RPC stub: boot stays offline & deterministic. load_game
    // returns the fixture snapshot (or nothing for "create"); save_game is a
    // no-op ack. Everything else (fonts, media, XHR) passes through.
    var realFetch = window.fetch ? window.fetch.bind(window) : null;
    window.fetch = function (url, opts) {
        var u = String((url && url.url) || url);
        if (u.indexOf("supabase.co") !== -1) {
            var isLoad = u.indexOf("load_game") !== -1;
            var payload = isLoad ? { ok: true, data: ${hasSave ? "SNAPSHOT" : "null"} } : { ok: true };
            return Promise.resolve(new Response(JSON.stringify(payload), {
                status: 200,
                headers: { "Content-Type": "application/json" }
            }));
        }
        return realFetch ? realFetch(url, opts) : Promise.reject(new Error("fetch unavailable"));
    };

    // --- Scene driver: poll for the section the boot sequence reveals,
    // then click through to the target screen. ---
    function isFlex(el) { return !!el && el.style.display === "flex"; }
    function waitFor(sel, cb, left) {
        left = left == null ? 120 : left;
        var el = document.querySelector(sel);
        if (isFlex(el)) return cb(el);
        if (left <= 0) return;
        setTimeout(function () { waitFor(sel, cb, left - 1); }, 100);
    }
    function clickEl(el) { if (el) el.click(); }

    function toHub() {
        waitFor("#title-screen", function () {
            clickEl(document.querySelector("#title-screen"));
            waitFor("#dungeon-main", function () {
                if (SCENE === "hub-menu") openMenu();
                if (SCENE === "loadout") { clickEl(document.querySelector("#btn-loadout")); waitFor(".loadout-overlay", function () {}); }
            });
        });
    }
    function openMenu() {
        // Inventory -> Menu (the real in-game menu modal)
        clickEl(document.querySelector("#btn-open-inventory"));
        waitFor("#inventory", function () {
            clickEl(document.querySelector("#menu-btn"));
            waitFor("#menuModal", function () {});
        });
    }

    // create needs no driver — character-creation is the boot default
    if (SCENE === "combat-fx") {
        waitFor("#title-screen", function () {
            clickEl(document.querySelector("#title-screen"));
            waitFor("#dungeon-main", function () {
                try {
                    generateRandomEnemy();
                    showCombatInfo();
                    startCombat(bgmBattleMain);
                } catch (e) { document.title = "combatfx-boot-err:" + e.message; }
                // Re-fire in a loop — the virtual-time screenshot lands mid-animation
                setInterval(function () { try { playAbilityFx("shield_wall"); } catch (e) {} }, 400);
                setInterval(function () { try { playAbilityFx("cleave"); } catch (e) {} }, 900);
            });
        });
    }
    if (SCENE === "hub" || SCENE === "hub-menu" || SCENE === "loadout") toHub();

    // --- Geometry probe (--probe): dump rects/styles into the DOM so
    // --dump-dom can read them back. Runs once the scene has settled. ---
    if (PROBE) {
        setTimeout(function () {
            function rect(sel) {
                var el = document.querySelector(sel);
                if (!el) return null;
                var b = el.getBoundingClientRect();
                var cs = getComputedStyle(el);
                return {
                    x: +b.x.toFixed(2), y: +b.y.toFixed(2),
                    w: +b.width.toFixed(2), h: +b.height.toFixed(2),
                    display: cs.display, opacity: cs.opacity,
                    position: cs.position, zIndex: cs.zIndex,
                    bgImg: cs.backgroundImage.slice(0, 120),
                };
            }
            function disp(sel) {
                var el = document.querySelector(sel);
                return el ? el.style.display : null;
            }
            var stage = document.querySelector(".dbg-stage");
            var scs = stage ? getComputedStyle(stage) : null;
            var out = {
                vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio,
                scene: SCENE,
                dungeonBg: rect(".dungeon-bg"),
                stage: rect(".dbg-stage"),
                stageBgSize: scs ? scs.backgroundSize : null,
                stageBgPos: scs ? scs.backgroundPosition : null,
                torchL: rect(".dbg-torch--l"), torchR: rect(".dbg-torch--r"),
                lightL: rect(".dbg-torch--l .dbg-light"), lightR: rect(".dbg-torch--r .dbg-light"),
                flameL: rect(".dbg-torch--l .dbg-flame"), flameR: rect(".dbg-torch--r .dbg-flame"),
                lightLAnim: (function(){var e=document.querySelector(".dbg-torch--l .dbg-light");return e?getComputedStyle(e).animationName:null;})(),
                flameLAnim: (function(){var e=document.querySelector(".dbg-torch--l .dbg-flame");return e?getComputedStyle(e).animationName:null;})(),
                flameLPseudo: (function(){var e=document.querySelector(".dbg-torch--l .dbg-flame");return e?getComputedStyle(e,"::before").animationName:null;})(),
                bodyBgImg: getComputedStyle(document.body).backgroundImage.slice(0, 160),
                htmlBgImg: getComputedStyle(document.documentElement).backgroundImage.slice(0, 160),
                titleDisplay: disp("#title-screen"),
                charCreationDisplay: disp("#character-creation"),
                dungeonMainDisplay: disp("#dungeon-main"),
                inventoryDisplay: disp("#inventory"),
                menuModalDisplay: disp("#menuModal"),
                defaultModalDisplay: disp("#defaultModal"),
                pcBlockDisplay: (function(){var e=document.querySelector("#pc-block");return e?getComputedStyle(e).display:null;})(),
                bodyClass: document.body.className,
            };
            var pre = document.createElement("pre");
            pre.id = "__probe";
            pre.textContent = "__PROBE__" + JSON.stringify(out);
            document.body.appendChild(pre);
        }, 4000);
    }
})();
`;

const DEBUG_STYLE = `<style>.dbg-light,.dbg-flame{outline:2px solid lime}.dbg-stage{outline:3px solid magenta;outline-offset:-3px}</style>`;

function transformIndex(scene, debug, probe) {
    let html = fs.readFileSync(INDEX_HTML, "utf8");
    const snapshotJson = scene === "create" ? "null" : escJson(JSON.stringify(fixtureSnapshot(scene === "loadout" ? "lancer" : undefined)));
    const hasSave = scene !== "create";
    const boot = BOOTSTRAP(scene, snapshotJson, hasSave, probe);
    if (debug && /<\/head>/i.test(html)) {
        html = html.replace(/<\/head>/i, DEBUG_STYLE + "\n</head>");
    }
    if (/<\/body>/i.test(html)) {
        html = html.replace(/<\/body>/i, "<script>" + boot + "</script>\n</body>");
    } else {
        html += "<script>" + boot + "</script>";
    }
    return html;
}

// ---------- static server ----------

function startServer() {
    const server = http.createServer((req, res) => {
        try {
            const u = new URL(req.url, "http://localhost");
            if (u.pathname === WRAPPER_PATH) {
                const scene = u.searchParams.get("scene") || "create";
                const debug = u.searchParams.get("debug") === "1";
                const probe = u.searchParams.get("probe") === "1";
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
                res.end(transformIndex(scene, debug, probe));
                return;
            }
            let rel = decodeURIComponent(u.pathname);
            if (rel === "/") rel = "/index.html";
            const file = path.normalize(path.join(ROOT, rel));
            if (!file.startsWith(ROOT + path.sep) && file !== ROOT) {
                res.writeHead(403); res.end(); return;
            }
            fs.stat(file, (err, st) => {
                if (err || !st.isFile()) { res.writeHead(404); res.end("not found"); return; }
                const ext = path.extname(file).toLowerCase();
                res.writeHead(200, {
                    "Content-Type": MIME[ext] || "application/octet-stream",
                    "Cache-Control": "no-store",
                });
                fs.createReadStream(file).pipe(res);
            });
        } catch (e) {
            res.writeHead(500); res.end(String(e));
        }
    });
    return new Promise((resolve) => {
        server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
    });
}

// ---------- headless Edge ----------

function findEdge() {
    for (const p of EDGE_CANDIDATES) {
        if (fs.existsSync(p)) return p;
    }
    return null;
}

function shot(edge, url, outPng, w, h, userDir) {
    return new Promise((resolve, reject) => {
        const args = [
            "--headless",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-first-run",
            "--force-device-scale-factor=1",
            `--window-size=${w},${h}`,
            "--virtual-time-budget=6000",
            `--user-data-dir=${userDir}`,
            `--screenshot=${outPng}`,
            url,
        ];
        const proc = spawn(edge, args, { stdio: ["ignore", "pipe", "pipe"] });
        let err = "";
        proc.stderr.on("data", d => { err += d; });
        const killer = setTimeout(() => { try { proc.kill(); } catch (e) {} }, 90000);
        proc.on("error", (e) => { clearTimeout(killer); reject(e); });
        proc.on("exit", (code) => {
            clearTimeout(killer);
            if (fs.existsSync(outPng) && fs.statSync(outPng).size > 1000) resolve(outPng);
            else reject(new Error(`edge exit ${code}, png missing/empty. stderr tail: ${err.slice(-400)}`));
        });
    });
}

// --dump-dom variant: returns the serialized DOM so the __PROBE__ blob can
// be lifted out. Same flags minus --screenshot.
function dumpDom(edge, url, w, h, userDir) {
    return new Promise((resolve, reject) => {
        const args = [
            "--headless",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-first-run",
            "--force-device-scale-factor=1",
            `--window-size=${w},${h}`,
            "--virtual-time-budget=6000",
            `--user-data-dir=${userDir}`,
            "--dump-dom",
            url,
        ];
        const proc = spawn(edge, args, { stdio: ["ignore", "pipe", "pipe"] });
        let out = "", err = "";
        proc.stdout.on("data", d => { out += d; });
        proc.stderr.on("data", d => { err += d; });
        const killer = setTimeout(() => { try { proc.kill(); } catch (e) {} }, 90000);
        proc.on("error", (e) => { clearTimeout(killer); reject(e); });
        proc.on("exit", (code) => {
            clearTimeout(killer);
            if (out && out.includes("__PROBE__")) resolve(out);
            else reject(new Error(`edge exit ${code}, no __PROBE__ in dom. stderr tail: ${err.slice(-400)}`));
        });
    });
}

// ---------- main ----------

(async () => {
    const args = process.argv.slice(2);
    const debug = args.includes("--debug");
    const probeMode = args.includes("--probe");
    const filter = args.find(a => !a.startsWith("--")) || "";
    const scenes = SCENES.filter(s => !filter || s.includes(filter));
    if (!scenes.length) {
        console.error(`no scenes match "${filter}" (have: ${SCENES.join(", ")})`);
        process.exit(1);
    }
    const edge = findEdge();
    if (!edge) {
        console.error("msedge.exe not found in either Program Files location");
        process.exit(1);
    }
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const { server, port } = await startServer();
    console.log(`server: http://127.0.0.1:${port}  edge: ${edge}${debug ? "  [DEBUG outlines]" : ""}`);

    const jobs = [];
    for (const scene of scenes) {
        for (const [w, h] of VIEWPORTS) {
            const ext = probeMode ? ".probe.json" : `${debug ? "-debug" : ""}.png`;
            const name = `${scene}-${w}x${h}${ext}`;
            jobs.push({
                scene, w, h, name,
                url: `http://127.0.0.1:${port}${WRAPPER_PATH}?scene=${scene}${probeMode ? "&probe=1" : ""}${debug ? "&debug=1" : ""}`,
            });
        }
    }

    const results = [];
    const CONCURRENCY = 4;
    let idx = 0;
    async function worker() {
        while (idx < jobs.length) {
            const j = jobs[idx++];
            const outPath = path.join(OUT_DIR, j.name);
            const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "dbg-shot-"));
            try {
                if (probeMode) {
                    const dom = await dumpDom(edge, j.url, j.w, j.h, userDir);
                    const m = dom.match(/__PROBE__(\{.*?\})<\/pre>/s);
                    if (!m) throw new Error("probe blob not found in dom");
                    fs.writeFileSync(outPath, JSON.stringify(JSON.parse(m[1]), null, 2));
                } else {
                    await shot(edge, j.url, outPath, j.w, j.h, userDir);
                }
                results.push({ ...j, ok: true });
                console.log(`  ok  ${j.name}`);
            } catch (e) {
                results.push({ ...j, ok: false, err: String(e) });
                console.log(`FAIL  ${j.name}  ${e}`);
            } finally {
                fs.rmSync(userDir, { recursive: true, force: true });
            }
        }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    server.close();
    const fails = results.filter(r => !r.ok);
    console.log(`\n${results.length - fails.length}/${results.length} shots written to ${OUT_DIR}`);
    if (fails.length) {
        fails.forEach(f => console.log(`  FAILED ${f.name}: ${f.err}`));
        process.exit(1);
    }
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
