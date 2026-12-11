// Contact sheets of the PROCESSED fx sheets (post-recolor/repack verification).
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
const contact = (file, cols, rows, frames, outPath) => {
    const { w, h, px } = decodePng(fs.readFileSync(file));
    const cw = w / cols, ch = h / rows;
    const scale = 0.5, cw2 = Math.round(cw * scale), ch2 = Math.round(ch * scale);
    const gap = 4, rowsOut = Math.ceil(frames / cols);
    const OW = cols * (cw2 + gap) + gap, OH = rowsOut * (ch2 + gap) + gap;
    const out = Buffer.alloc(OW * OH * 4);
    const bg = [26, 26, 40];
    for (let i = 0; i < OW * OH; i++) { out[i * 4] = bg[0]; out[i * 4 + 1] = bg[1]; out[i * 4 + 2] = bg[2]; out[i * 4 + 3] = 255; }
    for (let f = 0; f < frames; f++) {
        const sc = f % cols, sr = Math.floor(f / cols);
        const ox = gap + (f % cols) * (cw2 + gap), oy = gap + Math.floor(f / cols) * (ch2 + gap);
        for (let y = 0; y < ch2; y++) for (let x = 0; x < cw2; x++) {
            const sx = Math.floor(sc * cw + x / scale), sy = Math.floor(sr * ch + y / scale);
            const si = (sy * w + sx) * 4, di = ((oy + y) * OW + ox + x) * 4;
            const al = px[si + 3] / 255;
            for (let cc = 0; cc < 3; cc++) {
                const fgv = px[si + cc], bgv = bg[cc];
                const scr = 255 - (255 - bgv) * (255 - fgv) / 255;
                out[di + cc] = Math.round(bgv * (1 - al) + scr * al);
            }
            out[di + 3] = 255;
        }
    }
    fs.writeFileSync(outPath, encodePng(OW, OH, out));
    console.log("contact:", outPath);
};
contact("assets/effects/shield-slam.png", 5, 5, 23, ".devin/tmp-slam-final.png");
contact("assets/effects/bulwark.png", 5, 4, 17, ".devin/tmp-bulwark-final.png");
