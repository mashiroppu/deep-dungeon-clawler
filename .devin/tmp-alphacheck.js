// Alpha stats for all effect sheets
const fs = require('fs'), zlib = require('zlib');
const analyze = (file) => {
    const buf = fs.readFileSync(file);
    let pos = 8; const idat = [];
    let w, h, ctype;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8);
        if (type === 'IHDR') { w = buf.readUInt32BE(pos + 8); h = buf.readUInt32BE(pos + 12); ctype = buf[pos + 8 + 9]; }
        if (type === 'IDAT') idat.push(buf.slice(pos + 8, pos + 8 + len));
        if (type === 'IEND') break;
        pos += 12 + len;
    }
    if (ctype !== 6) { console.log(file, 'colortype', ctype, '(not RGBA)'); return null; }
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
    let zero = 0, full = 0, partial = 0;
    for (let i = 0; i < w * h; i++) {
        const al = px[i * 4 + 3];
        if (al === 0) zero++; else if (al === 255) full++; else partial++;
    }
    console.log(file.split('/').pop().padEnd(22), 'a0:' + (100*zero/(w*h)).toFixed(1) + '%', 'a255:' + (100*full/(w*h)).toFixed(1) + '%', 'partial:' + (100*partial/(w*h)).toFixed(1) + '%');
};
for (const f of fs.readdirSync('assets/effects')) {
    if (f.endsWith('.png')) analyze('assets/effects/' + f);
}
