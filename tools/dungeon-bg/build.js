/* tools/dungeon-bg/build.js — renders hall.html in headless Edge.
 *   node tools/dungeon-bg/build.js preview [scale=0.5] [view=x,y,w,h] [layer=alb] [size=1600,900] [out=name]
 *       -> .devin/tmp-paint/<out>.png  (screenshot of the painted canvas)
 *   node tools/dungeon-bg/build.js export [q=0.85]
 *       -> assets/bg/hall.webp  (canvas.toDataURL read back via --dump-dom)
 */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const HERE = __dirname;
const ROOT = path.resolve(HERE, "..", "..");
const EDGE = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((p) => fs.existsSync(p));
if (!EDGE) throw new Error("Edge/Chrome not found");

const [mode = "preview", ...rest] = process.argv.slice(2);
const kv = Object.fromEntries(rest.map((a) => a.split("=")));
const page = (kv.page || "hall") + ".html";
const fileUrl = (q) => "file:///" + path.join(HERE, page).split(path.sep).join("/") + (q ? "?" + q : "");
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "dbg-paint-"));
const base = ["--headless", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${prof}`, "--virtual-time-budget=120000"];

try {
    if (mode === "export") {
        const q = kv.q || "0.85";
        const extra = kv.extra ? "&" + kv.extra : "";
        const dom = execFileSync(EDGE, [...base, "--dump-dom", fileUrl(`export=1&q=${q}${extra}`)], { maxBuffer: 256 << 20, timeout: 300000 }).toString();
        const m = dom.match(/data:image\/(webp|png);base64,([A-Za-z0-9+/=]+)/);
        if (!m) throw new Error("no image data URL in the dumped DOM");
        const buf = Buffer.from(m[2], "base64");
        const outPath = kv.dest ? path.resolve(ROOT, kv.dest) : path.join(ROOT, "assets", "bg", "hall.webp");
        fs.writeFileSync(outPath, buf);
        console.log(`${path.relative(ROOT, outPath)} ${m[1]} ${(buf.length / 1024).toFixed(0)}KB`);
    } else {
        const outDir = path.join(ROOT, ".devin", "tmp-paint");
        fs.mkdirSync(outDir, { recursive: true });
        const params = new URLSearchParams();
        for (const k of ["scale", "view", "layer", "dbg"]) if (kv[k]) params.set(k, kv[k]);
        const shot = path.join(outDir, `${kv.out || "preview"}.png`);
        const t0 = Date.now();
        execFileSync(EDGE, [...base, `--screenshot=${shot}`, `--window-size=${kv.size || "1600,900"}`, fileUrl(params.toString())], { stdio: "pipe", timeout: 300000 });
        console.log(`${path.relative(ROOT, shot)} (${Date.now() - t0}ms)`);
    }
} finally {
    try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* Edge may still hold the profile lock */ }
}
