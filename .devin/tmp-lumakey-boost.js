// Lumakey with alpha boost for thin-looking VFX: alpha = gamma-curved max(r,g,b).
// Screen-blend composites weight color by alpha, so linear lumakey (alpha=maxc)
// renders dim flames at ~25% visibility. Gamma 0.6 lifts mid/low range while
// keeping the bright core at 255; floor kills sensor noise.
const fs = require("fs"), zlib = require("zlib");
const { execSync } = require("child_process");
// reuse decode/encode from tmp-lumakey.js by copy-paste of its pure parts
const CRC_TABLE = (() => {
    const t = new Int32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
    return t;
})();
const crc32 = (buf) => { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(type, 4, "ascii"); data.copy(out, 8);
    out.writeUInt32BE(crc32(out.slice(4, 8 + data.length)), 8 + data.length);
    return out;
};
const decodePng = (buf) => {
    let pos = 8; const idat = []; let w, h, ctype;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos), type = buf.toString("ascii", pos + 4, pos + 8);
        if (type === "IHDR") { w = buf.readUInt32BE(pos + 8); h = buf.readUInt32BE(pos + 12); ctype = buf[pos + 8 + 9]; }
        if (type === "IDAT") idat.push(buf.slice(pos + 8, pos + 8 + len));
        if (type === "IEND") break;
        pos += 12 + len;
    }
    if (ctype !== 6) throw new Error("not RGBA");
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
// args: file gamma floor
const file = process.argv[2], gamma = parseFloat(process.argv[3] || "0.6"), floor = parseInt(process.argv[4] || "8");
const { w, h, px } = decodePng(fs.readFileSync(file));
const lut = new Uint8Array(256);
for (let i = 0; i < 256; i++) lut[i] = i < floor ? 0 : Math.min(255, Math.round(255 * Math.pow(i / 255, gamma)));
for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const maxc = Math.max(px[o], px[o + 1], px[o + 2]);
    px[o + 3] = lut[maxc];
}
fs.writeFileSync(file, encodePng(w, h, px));
console.log(file.split("/").pop() + ": alpha=boosted(gamma " + gamma + ", floor " + floor + ")");
