#!/usr/bin/env node
// tools/dungeon-bg/analyze.js — PNG inspector for shoot.js output.
// I can't view images in this environment, so this decodes the PNG
// (zlib + unfilter, no deps) and reports what matters:
//   - dimensions
//   - debug-outline pixel census (magenta stage frame / lime torch boxes)
//     as connected-component bounding boxes
//   - RGB samples at probe-derived points (stage center, torch anchors,
//     viewport corners, suspected dead-margin strips)
//
// Usage:
//   node tools/dungeon-bg/analyze.js <file.png> [more.png ...]
//   node tools/dungeon-bg/analyze.js <file.png> --probe <probe.json>
//   node tools/dungeon-bg/analyze.js --grid <file.png>   (16x16 luminance map)

const fs = require("fs");
const zlib = require("zlib");

// ---------- minimal PNG decoder (8/16-bit, non-interlaced) ----------

function decodePng(buf) {
    if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
    let pos = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
    const idat = [];
    let plte = null, trns = null;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos);
        const type = buf.toString("ascii", pos + 4, pos + 8);
        const data = buf.slice(pos + 8, pos + 8 + len);
        if (type === "IHDR") {
            w = data.readUInt32BE(0); h = data.readUInt32BE(4);
            depth = data[8]; ctype = data[9];
            interlace = data[12];
        } else if (type === "IDAT") idat.push(data);
        else if (type === "PLTE") plte = data;
        else if (type === "tRNS") trns = data;
        else if (type === "IEND") break;
        pos += 12 + len;
    }
    if (interlace !== 0) throw new Error("interlaced PNG unsupported");
    const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
    if (!ch) throw new Error("unsupported color type " + ctype);
    if (depth !== 8 && depth !== 16) throw new Error("unsupported bit depth " + depth);
    const bpp = ch * (depth / 8); // bytes per pixel
    const stride = w * bpp;
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const px = Buffer.alloc(h * stride);
    let rp = 0;
    for (let y = 0; y < h; y++) {
        const f = raw[rp++];
        const row = raw.slice(rp, rp + stride); rp += stride;
        const out = px.slice(y * stride, (y + 1) * stride);
        const prev = y > 0 ? px.slice((y - 1) * stride, y * stride) : Buffer.alloc(stride);
        for (let x = 0; x < stride; x++) {
            const a = x >= bpp ? out[x - bpp] : 0;
            const b = prev[x];
            const c = x >= bpp ? prev[x - bpp] : 0;
            let v = row[x];
            if (f === 1) v = (v + a) & 255;
            else if (f === 2) v = (v + b) & 255;
            else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
            else if (f === 4) {
                const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
                v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
            }
            out[x] = v;
        }
    }
    // normalize to RGBA8
    const rgba = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
        const s = i * bpp, d = i * 4;
        if (ctype === 6) { rgba[d] = px[s]; rgba[d+1] = px[s+1]; rgba[d+2] = px[s+2]; rgba[d+3] = px[s+3]; }
        else if (ctype === 2) { rgba[d] = px[s]; rgba[d+1] = px[s+1]; rgba[d+2] = px[s+2]; rgba[d+3] = 255; }
        else if (ctype === 0) { const g = px[s]; rgba[d]=g; rgba[d+1]=g; rgba[d+2]=g; rgba[d+3]=255; }
        else if (ctype === 4) { const g = px[s]; rgba[d]=g; rgba[d+1]=g; rgba[d+2]=g; rgba[d+3]=px[s+1]; }
        else if (ctype === 3) {
            const idx = px[s];
            rgba[d] = plte[idx*3]; rgba[d+1] = plte[idx*3+1]; rgba[d+2] = plte[idx*3+2];
            rgba[d+3] = trns && idx < trns.length ? trns[idx] : 255;
        }
    }
    return { w, h, data: rgba };
}

const at = (img, x, y) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= img.w || y >= img.h) return null;
    const i = (y * img.w + x) * 4;
    return [img.data[i], img.data[i+1], img.data[i+2], img.data[i+3]];
};

// ---------- debug-outline detection ----------

const isMagenta = (r, g, b) => r > 180 && b > 180 && g < 130;
const isLime = (r, g, b) => g > r + 20 && g > b + 20 && g > 40;

function components(img, pred) {
    // BFS over masked pixels; returns [{x,y,w,h,n}]
    const W = img.w, H = img.h, D = img.data;
    const seen = new Uint8Array(W * H);
    const comps = [];
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            if (seen[y * W + x] || !pred(D[i], D[i+1], D[i+2])) continue;
            // flood fill
            let minx = x, maxx = x, miny = y, maxy = y, n = 0;
            const stack = [[x, y]];
            seen[y * W + x] = 1;
            while (stack.length) {
                const [cx, cy] = stack.pop();
                n++;
                if (cx < minx) minx = cx; if (cx > maxx) maxx = cx;
                if (cy < miny) miny = cy; if (cy > maxy) maxy = cy;
                const nb = [[cx+1,cy],[cx-1,cy],[cx,cy+1],[cx,cy-1]];
                for (const [nx, ny] of nb) {
                    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                    const ni = (ny * W + nx) * 4, si = ny * W + nx;
                    if (!seen[si] && pred(D[ni], D[ni+1], D[ni+2])) {
                        seen[si] = 1; stack.push([nx, ny]);
                    }
                }
            }
            comps.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, n });
        }
    }
    comps.sort((a, b) => a.x - b.x || a.y - b.y);
    return comps;
}

function census(img, name) {
    let mag = 0, lime = 0;
    const magCols = new Set(), limeRows = new Set();
    for (let y = 0; y < img.h; y += 1) {
        for (let x = 0; x < img.w; x += 1) {
            const i = (y * img.w + x) * 4;
            if (isMagenta(img.data[i], img.data[i+1], img.data[i+2])) { mag++; magCols.add(x); }
            else if (isLime(img.data[i], img.data[i+1], img.data[i+2])) { lime++; limeRows.add(y); }
        }
    }
    return { mag, lime, magX: magCols.size ? [Math.min(...magCols), Math.max(...magCols)] : null, limeY: limeRows.size ? [Math.min(...limeRows), Math.max(...limeRows)] : null };
}

// ---------- CLI ----------

const args = process.argv.slice(2);
const VALUE_OPTS = new Set(["--probe", "--crop"]);
const valueIdx = new Set();
args.forEach((a, i) => { if (VALUE_OPTS.has(a)) valueIdx.add(i + 1); });
const probeIdx = args.indexOf("--probe");
const gridMode = args.includes("--grid");
const probeFile = probeIdx >= 0 ? args[probeIdx + 1] : null;
const files = args.filter((a, i) => !a.startsWith("--") && !valueIdx.has(i));

let probe = null;
if (probeFile && fs.existsSync(probeFile)) probe = JSON.parse(fs.readFileSync(probeFile, "utf8"));

for (const f of files) {
    const img = decodePng(fs.readFileSync(f));
    console.log(`\n=== ${f}  ${img.w}x${img.h} ===`);
    const c = census(img);
    console.log(`outline px: magenta=${c.mag} (x ${c.magX})  lime=${c.lime} (y ${c.limeY})`);
    if (c.mag || c.lime) {
        const mc = components(img, isMagenta).filter(k => k.n > 30);
        const lc = components(img, isLime).filter(k => k.n > 30);
        console.log(`magenta components: ${JSON.stringify(mc.slice(0, 8))}`);
        console.log(`lime components:    ${JSON.stringify(lc.slice(0, 10))}`);
    }
    if (gridMode) {
        // coarse luminance map
        const GW = 64, GH = 32;
        const chars = " .:-=+*#%@";
        for (let gy = 0; gy < GH; gy++) {
            let line = "";
            for (let gx = 0; gx < GW; gx++) {
                const x = Math.floor((gx + 0.5) * img.w / GW), y = Math.floor((gy + 0.5) * img.h / GH);
                const p = at(img, x, y);
                const lum = p ? (p[0] * 0.299 + p[1] * 0.587 + p[2] * 0.114) : 0;
                line += chars[Math.min(9, Math.floor(lum / 26))];
            }
            console.log(line);
        }
        continue;
    }
    // --crop x0,y0,x1,y1 : color-classified ASCII of a region
    //   K=dark  W=light/white  G=green-dominant  M=magenta  R=red-ish  .=mid
    const cropIdx = args.indexOf("--crop");
    if (cropIdx >= 0) {
        const [x0, y0, x1, y1] = args[cropIdx + 1].split(",").map(Number);
        const CW = 4; // px per cell horizontally
        for (let y = y0; y <= y1; y += 4) {
            let line = "";
            for (let x = x0; x <= x1; x += CW) {
                const p = at(img, x, y);
                if (!p) { line += " "; continue; }
                const [r, g, b] = p;
                const lum = r * 0.299 + g * 0.587 + b * 0.114;
                let ch = ".";
                if (isMagenta(r, g, b)) ch = "M";
                else if (isLime(r, g, b) || (g > r + 25 && g > b + 25 && g > 40)) ch = "G";
                else if (lum < 25) ch = "K";
                else if (lum > 200) ch = "W";
                else if (r > g + 20 && r > b + 20) ch = "R";
                line += ch;
            }
            console.log(line);
        }
        continue;
    }
    // pixel samples
    const pts = [];
    const push = (label, x, y) => pts.push([label, Math.round(x), Math.round(y)]);
    push("viewport-center", img.w / 2, img.h / 2);
    push("corner-TL", 2, 2); push("corner-TR", img.w - 3, 2);
    push("corner-BL", 2, img.h - 3); push("corner-BR", img.w - 3, img.h - 3);
    push("right-edge-mid", img.w - 3, img.h / 2);
    push("bottom-edge-mid", img.w / 2, img.h - 3);
    if (probe) {
        const s = probe.stage;
        if (s) {
            push("stage-center", s.x + s.w / 2, s.y + Math.min(s.h, probe.vh) / 2);
            push("stage-22/40 (torchL anchor)", s.x + s.w * 0.22, s.y + s.h * 0.40);
            push("stage-78/40 (torchR anchor)", s.x + s.w * 0.78, s.y + s.h * 0.40);
        }
        for (const [k, sel] of [["lightL", "lightL"], ["lightR", "lightR"], ["flameL", "flameL"], ["flameR", "flameR"]]) {
            const r = probe[sel];
            if (r) push(sel + "-center", r.x + r.w / 2, r.y + r.h / 2);
        }
        for (const sel of ["dungeonMain", "inventory", "menuModal", "defaultModal", "charCreation"]) {
            const key = sel === "dungeonMain" ? "dungeonMainDisplay" : sel === "charCreation" ? "charCreationDisplay" : sel + "Display";
            if (probe[key] === "flex") {
                // find element rect isn't in probe for these; skip
            }
        }
    }
    for (const [label, x, y] of pts) {
        const p = at(img, x, y);
        console.log(`  ${label.padEnd(34)} (${String(x).padStart(4)},${String(y).padStart(4)}) -> ${p ? `rgb(${p[0]},${p[1]},${p[2]}) a${p[3]}` : "outside"}`);
    }
}
