// One-shot v2 art-direction patch for hall.html (CRLF-aware). Run: node patch-v2.js
const fs = require("fs");
const path = __dirname + "/hall.html";
let s = fs.readFileSync(path, "utf8");
const CRLF = s.includes("\r\n");
const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);
const rep = (a, b) => {
    a = nl(a); b = nl(b);
    if (!s.includes(a)) throw new Error("not found: " + a.slice(0, 70));
    s = s.split(a).join(b);
};

/* 1. preview keeps aspect (viewport is smaller than window in headless) */
rep(
    'view.getContext("2d").drawImage(src, vx, vy, vw, vh, 0, 0, innerWidth, innerHeight);',
    'const sc = Math.min(innerWidth / vw, innerHeight / vh);\n    view.getContext("2d").drawImage(src, vx, vy, vw, vh, 0, 0, vw * sc, vh * sc);'
);

/* 2. cracks: fewer, straighter, finer — v1 read as dark squiggly hairs */
rep("const n = 3 + Math.floor(r() * 4), step = Math.min(w, h) * rr(r, 0.12, 0.22);",
    "const n = 2 + Math.floor(r() * 3), step = Math.min(w, h) * rr(r, 0.1, 0.2);");
rep("ang += rr(r, -0.7, 0.7);", "ang += rr(r, -0.42, 0.42);");
rep("cracks.push({ pts, w: rr(r, 1.1, 1.9) });", "cracks.push({ pts, w: rr(r, 0.9, 1.35) });");
rep("if (r() < 0.36 && w > 60) addCrack", "if (r() < 0.22 && w > 60) addCrack");
rep("if (r() < 0.35) addCrack(r, a + 10", "if (r() < 0.2) addCrack(r, a + 10");
rep("if (r() < 0.3) { const bx = Math.min(q[0][0], q[3][0])", "if (r() < 0.16) { const bx = Math.min(q[0][0], q[3][0])");
rep("if (r() < 0.4) { const bx = Math.min(...sp", "if (r() < 0.25) { const bx = Math.min(...sp");
rep('stroke(pth, { alb: rgb(0.06, 0.065, 0.075, 0.85), hgt: gray(0.1) }, w, { hw: w + 1.4 });',
    'stroke(pth, { alb: rgb(0.06, 0.065, 0.075, 0.55), hgt: gray(0.25) }, w, { hw: w + 1 });');
rep('stroke(pth, { alb: rgb(0.62, 0.66, 0.72, 0.22) }, w * 0.7);',
    'stroke(pth, { alb: rgb(0.66, 0.7, 0.76, 0.3) }, w * 0.7);');

/* 3. banner reads too dark — lift cloth + emblem */
rep("g.addColorStop(0, rgb(0.42, 0.1, 0.12)); g.addColorStop(0.7, rgb(0.36, 0.085, 0.1)); g.addColorStop(1, rgb(0.27, 0.07, 0.08));",
    "g.addColorStop(0, rgb(0.54, 0.12, 0.14)); g.addColorStop(0.7, rgb(0.45, 0.1, 0.12)); g.addColorStop(1, rgb(0.34, 0.08, 0.1));");
rep("const gold = rgb(0.68, 0.51, 0.22), cxm", "const gold = rgb(0.8, 0.61, 0.27), cxm");

/* 4. light rig: cool slate ambient up, warm torch falloff softer + wrap bounce, prop shadows */
rep("...TORCHES.map((t) => ({ x: t.x, y: t.y - 28, z: 70, c: [1.0, 0.6, 0.27], I: 2.7, R: 250, Rmax: 2100 })),",
    "...TORCHES.map((t) => ({ x: t.x, y: t.y - 28, z: 70, c: [1.0, 0.6, 0.27], I: 2.4, R: 320, Rmax: 2300, bounce: 0.16, Rb: 720, shadow: true })),");
rep("c: [0.16, 0.21, 0.32], I: 0.5 }; })();", "c: [0.2, 0.28, 0.44], I: 0.75 }; })();");
rep("const AMB_UP = [0.05, 0.065, 0.105], AMB_DN = [0.025, 0.03, 0.045];",
    "const AMB_UP = [0.1, 0.135, 0.21], AMB_DN = [0.05, 0.06, 0.09];");

/* 5. prop height mask for shadow marching (built once, before lighting) */
rep("const lit = new Float32Array(N * 3);",
    "const lit = new Float32Array(N * 3);\nconst propH = new Float32Array(N).fill(-1);\nfor (let i = 0; i < N; i++) if (tid[i] === T.PROP) propH[i] = pz[i];");

/* 6. lighting loop: warm bounce wrap + soft prop shadows toward the flame */
rep(
    `            const ix = lx / d, iy = ly / d, iz = lz / d;
            const ndl = (nx * ix + ny * iy + nz * iz + 0.12) / 1.12;
            if (ndl <= 0) continue;
            const att = L.I / (1 + d2 / (L.R * L.R)) * (1 - smooth(L.Rmax * 0.55, L.Rmax, d));
            const e = ndl * att * (0.55 + 0.45 * ao);`,
    `            const ix = lx / d, iy = ly / d, iz = lz / d, nd = nx * ix + ny * iy + nz * iz;
            if (L.bounce) { const eb = L.bounce * L.I / (1 + d2 / (L.Rb * L.Rb)) * (nd + 1) * 0.5 * ao; r += ar * L.c[0] * eb; g += ag * L.c[1] * eb; b += ab * L.c[2] * eb; }
            const ndl = (nd + 0.12) / 1.12;
            if (ndl <= 0) continue;
            let shd = 1;
            if (L.shadow && t === T.WALL && d < 470) {
                // soft shadow of the props (sconce, chains) sampled toward three points across the flame
                let hits = 0;
                for (let o = -1; o <= 1; o++) {
                    const ox = lx + o * 9;
                    for (let q = 1; q <= 12; q++) {
                        const f = q / 13 * 0.92, sx = (X + ox * f) | 0, sy = (Y + ly * f) | 0;
                        if (sx < 0 || sy < 0 || sx >= W || sy >= H) break;
                        if (propH[sy * W + sx] > Z + lz * f + 2) { hits++; break; }
                    }
                }
                shd = 1 - 0.27 * hits;
            }
            const att = L.I / (1 + d2 / (L.R * L.R)) * (1 - smooth(L.Rmax * 0.55, L.Rmax, d)) * shd;
            const e = ndl * att * (0.55 + 0.45 * ao);`
);

/* 7. floor torch reflections a touch stronger */
rep('xo.fillStyle = `rgba(255,${Math.round(150 + 50 * fall)},90,${(0.05 + 0.13 * fall) * rr(r, 0.4, 1)})`;',
    'xo.fillStyle = `rgba(255,${Math.round(150 + 50 * fall)},90,${(0.07 + 0.18 * fall) * rr(r, 0.4, 1)})`;');

/* 8. edge darkening lighter (the in-game ambience layer adds its own vignette) */
rep('g.addColorStop(0, "rgba(2,3,6,0.9)");', 'g.addColorStop(0, "rgba(2,3,6,0.78)");');
rep('g3.addColorStop(1, "rgba(0,0,0,0.55)");', 'g3.addColorStop(1, "rgba(0,0,0,0.4)");');

/* 9. sconce rewrite: bigger, clearer silhouette (shield plate, scrolls, funnel cup, wrapped head) */
{
    const start = s.indexOf("function drawSconce(tx, ty) {");
    if (start < 0) throw new Error("drawSconce not found");
    const end = s.indexOf("\n}", start);
    if (end < 0) throw new Error("drawSconce end not found");
    const neo = `function drawSconce(tx, ty) {
    // iron is flat-shaded, brass warm and specular; z lifts the prop toward the torch light
    const iron = (z, sp = 0.4) => ({ alb: rgb(0.2, 0.2, 0.23), nrm: nrm(0, 0, 1), hgt: gray(1), typ: typ(T.PROP, sp, z) });
    const brass = (z, sp = 0.9) => ({ alb: rgb(0.78, 0.58, 0.26), nrm: nrm(0, 0, 1), hgt: gray(1), typ: typ(T.PROP, sp, z) });
    const cyl = (x0, x1) => (c) => { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, gray(0.3)); g.addColorStop(0.45, gray(1)); g.addColorStop(1, gray(0.3)); return g; };
    // shield-shaped back plate with a recessed inner panel and rivets
    shape((c) => { c.moveTo(tx - 30, ty + 58); c.lineTo(tx + 30, ty + 58); c.lineTo(tx + 30, ty + 118); c.quadraticCurveTo(tx + 30, ty + 148, tx, ty + 158); c.quadraticCurveTo(tx - 30, ty + 148, tx - 30, ty + 118); c.closePath(); }, { ...iron(6, 0.35), hgt: gray(0.85) }, { blur: 2 });
    shape((c) => { c.moveTo(tx - 24, ty + 64); c.lineTo(tx + 24, ty + 64); c.lineTo(tx + 24, ty + 116); c.quadraticCurveTo(tx + 24, ty + 140, tx, ty + 149); c.quadraticCurveTo(tx - 24, ty + 140, tx - 24, ty + 116); c.closePath(); }, { ...iron(9, 0.3), alb: rgb(0.16, 0.16, 0.185), hgt: gray(0.7) }, { blur: 1.5 });
    for (const [dx, dy] of [[-19, 70], [19, 70], [-19, 122], [19, 122]]) shape((c) => c.arc(tx + dx, ty + dy, 4.4, 0, Math.PI * 2), { ...iron(12, 0.8), hgt: gray(1) }, { blur: 0.8 });
    // scrollwork curling off the plate sides
    for (const sg of [-1, 1]) stroke((c) => { c.moveTo(tx + sg * 4, ty + 72); c.bezierCurveTo(tx + sg * 30, ty + 74, tx + sg * 38, ty + 56, tx + sg * 26, ty + 48); c.bezierCurveTo(tx + sg * 16, ty + 42, tx + sg * 12, ty + 52, tx + sg * 19, ty + 55); }, iron(26, 0.5), 5.5, { blur: 1 });
    // sweeping arm reaching out to the cup
    stroke((c) => { c.moveTo(tx, ty + 84); c.bezierCurveTo(tx + 24, ty + 66, tx - 20, ty + 52, tx, ty + 34); }, iron(36, 0.55), 12, { blur: 1.6 });
    // funnel cup: wide lip narrowing to a stem, brass rim catching the flame light
    shape(polyPath([[tx - 24, ty + 22], [tx + 24, ty + 22], [tx + 10, ty + 52], [tx - 10, ty + 52]]), { ...iron(52, 0.5), hgt: cyl(tx - 24, tx + 24) }, { blur: 1 });
    shape((c) => c.roundRect(tx - 26, ty + 15, 52, 12, 5), { ...brass(56), hgt: cyl(tx - 26, tx + 26) }, { blur: 0.8 });
    shape((c) => c.ellipse(tx, ty + 21, 25, 6.5, 0, 0, Math.PI * 2), { ...brass(58), alb: rgb(0.86, 0.66, 0.32), nrm: nrm(0, -0.8, 0.6) });
    shape((c) => c.roundRect(tx - 8, ty + 48, 16, 10, 3), { ...iron(50, 0.4), hgt: cyl(tx - 8, tx + 8) });
    // torch shaft rising out of the cup into the charred, cloth-wrapped head the flame sits on
    shape(polyPath([[tx - 8, ty + 4], [tx + 8, ty + 4], [tx + 6, ty + 22], [tx - 6, ty + 22]]), { alb: rgb(0.32, 0.2, 0.11), nrm: nrm(0, 0, 1), hgt: cyl(tx - 8, tx + 8), typ: typ(T.PROP, 0.12, 60) });
    shape((c) => c.roundRect(tx - 12, ty - 12, 24, 20, 6), { alb: rgb(0.1, 0.08, 0.065), nrm: nrm(0, 0, 1), hgt: cyl(tx - 12, tx + 12), typ: typ(T.PROP, 0.05, 62) });
    for (let i = 0; i < 3; i++) stroke((c) => { c.moveTo(tx - 12, ty - 7 + i * 6); c.lineTo(tx + 12, ty - 4 + i * 6); }, { alb: rgb(0.05, 0.04, 0.035), hgt: gray(0.4) }, 2);
}`;
    s = s.slice(0, start) + nl(neo) + s.slice(end + 2);
}

fs.writeFileSync(path, s);
console.log("patched ok, bytes:", s.length);
