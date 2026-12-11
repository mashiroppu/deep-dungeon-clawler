// Process shield-slam (recolor white->red, repack dropping empty head/tail) and bulwark FX sheets.
const fs = require("fs"), zlib = require("zlib");
const CRC_TABLE = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = (buf) => { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); out.write(type, 4, "ascii"); data.copy(out, 8); out.writeUInt32BE(crc32(out.slice(4, 8 + data.length)), 8 + data.length); return out; };
const decodePng = (buf) => {
    let pos = 8; const idat = []; let w, h;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos), type = buf.toString("ascii", pos + 4, pos + 8);
        if (type === "IHDR") { w = buf.readUInt32BE(pos + 8); h = buf.readUInt32BE(pos + 12); }
        if (type === "IDAT") idat.push(buf.slice(pos + 8, pos + 8 + len));
        if (type === "IEND") break;
        pos += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const stride = w * 4 + 1;
    const px = Buffer.alloc(w * h * 4);
    let prev = Buffer.alloc(w * 4);
    for (let y = 0; y < h; y++) {
        const filt = raw[y * stride];
        const line = raw.slice(y * stride + 1, (y + 1) * stride);
        const outl = px.slice(y * w * 4, (y + 1) * w * 4);
        for (let x = 0; x < w * 4; x++) {
            const a = x >= 4 ? outl[x - 4] : 0, b = prev[x], c = x >= 4 ? prev[x - 4] : 0;
            let v = line[x];
            if (filt === 1) v = (v + a) & 255;
            else if (filt === 2) v = (v + b) & 255;
            else if (filt === 3) v = (v + ((a + b) >> 1)) & 255;
            else if (filt === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
            outl[x] = v;
        }
        prev = Buffer.from(outl);
    }
    return { w, h, px };
};
const encodePng = (w, h, px) => {
    const stride = w * 4;
    const raw = Buffer.alloc(h * (stride + 1));
    for (let y = 0; y < h; y++) { raw[y * (stride + 1)] = 0; px.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride); }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
};
const gammaLut = (gamma) => { const l = new Uint8Array(256); for (let i = 0; i < 256; i++) l[i] = Math.min(255, Math.round(255 * Math.pow(i / 255, gamma))); return l; };
const lut = gammaLut(0.45);

// ===== 1) shield-slam: recolor to red + repack without empty f0/f24 =====
{
    const src = decodePng(fs.readFileSync("C:/Users/aduka/Downloads/effect/sprites/rute_effektset/192×192/[rute]盾_004_白_30.png"));
    const { w, h, px } = src;
    // gamma-boost alpha, then recolor rgb by boosted alpha: core hot (255,200,170) -> deep red edge
    for (let i = 0; i < w * h; i++) {
        const a = lut[px[i * 4 + 3]];
        px[i * 4 + 3] = a;
        const an = a / 255;
        const hot = Math.pow(an, 2.2); // 1 at core, falls fast
        px[i * 4] = 255;
        px[i * 4 + 1] = Math.round(90 * hot + 25 * an);
        px[i * 4 + 2] = Math.round(60 * hot + 15 * an);
    }
    // repack: cells are 192x192 in 5x5. copy source cell (1+i) -> dest cell i for i in 0..22 (23 frames)
    const CW = 192, CH = 192, COLS = 5;
    const out = Buffer.alloc(w * h * 4); // zeros = transparent
    for (let i = 0; i < 23; i++) {
        const sf = i + 1, sc = sf % COLS, sr = Math.floor(sf / COLS);
        const dc = i % COLS, dr = Math.floor(i / COLS);
        for (let y = 0; y < CH; y++) {
            const sRow = ((sr * CH + y) * w + sc * CW) * 4;
            const dRow = ((dr * CH + y) * w + dc * CW) * 4;
            px.copy(out, dRow, sRow, sRow + CW * 4);
        }
    }
    fs.writeFileSync("assets/effects/shield-slam.png", encodePng(w, h, out));
    console.log("shield-slam.png: red recolor + repacked to 23 frames");
}

// ===== 2) bulwark: alpha boost only, no repack (empty cells are tail) =====
{
    const src = decodePng(fs.readFileSync("C:/Users/aduka/Downloads/effect/sprites/rute_effektset/192×192/[rute]強化_008_青_30.png"));
    const { w, h, px } = src;
    for (let i = 0; i < w * h; i++) px[i * 4 + 3] = lut[px[i * 4 + 3]];
    fs.writeFileSync("assets/effects/bulwark.png", encodePng(w, h, px));
    console.log("bulwark.png: alpha gamma-boosted 0.45");
}
