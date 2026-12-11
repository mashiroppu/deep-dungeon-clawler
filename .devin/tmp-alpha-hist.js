// Filter-aware PNG alpha probe.
const fs = require("fs"), zlib = require("zlib");
const decodePng = (buf) => {
    let pos = 8; const idat = []; let w, h, ctype;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos), type = buf.toString("ascii", pos + 4, pos + 8);
        if (type === "IHDR") { w = buf.readUInt32BE(pos + 8); h = buf.readUInt32BE(pos + 12); ctype = buf[pos + 8 + 9]; }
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
const { w, h, px } = decodePng(fs.readFileSync(process.argv[2] || "assets/effects/warcry.png"));
let opaque = 0, semi = 0, zero = 0;
for (let i = 0; i < w * h; i++) { const a = px[i * 4 + 3]; if (a === 0) zero++; else if (a === 255) opaque++; else semi++; }
console.log("w", w, "h", h, "alpha: opaque", opaque, "semi", semi, "zero", zero);
const at = (x, y) => { const o = (y * w + x) * 4; return [px[o], px[o + 1], px[o + 2], px[o + 3]]; };
console.log("disc center(480,288):", at(480, 288), "offcenter(430,288):", at(430, 288), "corner(0,0):", at(0, 0), "bright core(96,96):", at(96, 96));
