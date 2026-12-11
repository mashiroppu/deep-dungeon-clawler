/* tools/dungeon-bg/crop.js — PNG 切り出し+拡大（目視検証用）
 *   node crop.js <in.png> <x,y,w,h> <out.png> [scale=3]
 */
"use strict";
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// minimal PNG decoder (same as analyze.js)
function decodePng(buf) {
    if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
    let pos = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
    const idat = [];
    let plte = null, trns = null;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos);
        const type = buf.toString("ascii", pos + 4, pos + 8);
        const data = buf.slice(pos + 8, pos + 8 + len);
        if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; interlace = data[12]; }
        else if (type === "IDAT") idat.push(data);
        else if (type === "PLTE") plte = data;
        else if (type === "tRNS") trns = data;
        else if (type === "IEND") break;
        pos += 12 + len;
    }
    if (interlace !== 0) throw new Error("interlaced PNG unsupported");
    const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
    if (!ch) throw new Error("unsupported color type " + ctype);
    if (depth !== 8 && depth !== 16) throw new Error("unsupported bit depth " + depth);
    const bpp = ch * (depth / 8), stride = w * bpp;
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const px = Buffer.alloc(h * stride);
    let rp = 0;
    for (let y = 0; y < h; y++) {
        const f = raw[rp++];
        const row = raw.slice(rp, rp + stride); rp += stride;
        const out = px.slice(y * stride, (y + 1) * stride);
        const prev = y > 0 ? px.slice((y - 1) * stride, y * stride) : Buffer.alloc(stride);
        for (let x = 0; x < stride; x++) {
            const a = x >= bpp ? out[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
            let v = row[x];
            if (f === 1) v = (v + a) & 255;
            else if (f === 2) v = (v + b) & 255;
            else if (f === 3) v = (v + ((a + b) >> 1)) & 255;
            else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
            out[x] = v;
        }
    }
    const rgba = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
        const s = i * bpp, d = i * 4;
        if (ctype === 6) { rgba[d] = px[s]; rgba[d + 1] = px[s + 1]; rgba[d + 2] = px[s + 2]; rgba[d + 3] = px[s + 3]; }
        else if (ctype === 2) { rgba[d] = px[s]; rgba[d + 1] = px[s + 1]; rgba[d + 2] = px[s + 2]; rgba[d + 3] = 255; }
        else if (ctype === 0) { const g = px[s]; rgba[d] = g; rgba[d + 1] = g; rgba[d + 2] = g; rgba[d + 3] = 255; }
        else if (ctype === 4) { const g = px[s]; rgba[d] = g; rgba[d + 1] = g; rgba[d + 2] = g; rgba[d + 3] = px[s + 1]; }
        else if (ctype === 3) { const idx = px[s]; rgba[d] = plte[idx * 3]; rgba[d + 1] = plte[idx * 3 + 1]; rgba[d + 2] = plte[idx * 3 + 2]; rgba[d + 3] = trns && idx < trns.length ? trns[idx] : 255; }
    }
    return { w, h, data: rgba };
}

const [inPath, cropSpec, outPath, scaleS] = process.argv.slice(2);
const [cx, cy, cw, chh] = cropSpec.split(",").map(Number);
const scale = +(scaleS || 3);
const img = decodePng(fs.readFileSync(inPath));
const out = Buffer.alloc(cw * chh * scale * scale * 4);
for (let y = 0; y < chh * scale; y++) for (let x = 0; x < cw * scale; x++) {
    const sx = Math.min(img.w - 1, cx + (x / scale | 0)), sy = Math.min(img.h - 1, cy + (y / scale | 0));
    const si = (sy * img.w + sx) * 4, di = (y * cw * scale + x) * 4;
    for (let c = 0; c < 4; c++) out[di + c] = img.data[si + c];
}
const FXD = require("./fxdraw.js");
fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
fs.writeFileSync(outPath, FXD.encodePNG(cw * scale, chh * scale, out));
console.log(outPath, cw * scale + "x" + chh * scale);
