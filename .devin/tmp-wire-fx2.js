const fs = require("fs");

// ===== classes.js: fxDef entries =====
let c = fs.readFileSync("assets/js/classes.js", "utf8");

// 1) s_provoke: move to enemy panel — strip ally/panel/zoomAlly
const oldProvoke = '    s_provoke:         { sheet: "./assets/effects/provoke.png?v=1", cols: 5, rows: 3, frames: 10, delay: 55, zoomAlly: 0.85, ally: true, panel: "supporter", dx: 0, dy: 0 },';
if (!c.includes(oldProvoke)) { console.error("MISS provoke entry"); process.exit(1); }
c = c.split(oldProvoke).join('    s_provoke:         { sheet: "./assets/effects/provoke.png?v=1", cols: 5, rows: 3, frames: 10, delay: 55, dx: 0, dy: 0 },');

// 2) add s_slam (enemy panel — damage) + s_bulwark (supporter panel — self buff)
if (!c.includes("s_slam:")) {
    c = c.split('    s_provoke:').join(
        '    s_slam:            { sheet: "./assets/effects/shield-slam.png?v=1", cols: 5, rows: 5, frames: 23, delay: 45, dx: 0, dy: 0 },\n' +
        '    s_bulwark:         { sheet: "./assets/effects/bulwark.png?v=1", cols: 5, rows: 4, frames: 17, delay: 55, zoomAlly: 0.9, ally: true, panel: "supporter", dx: 0, dy: 0 },\n' +
        '    s_provoke:');
}
fs.writeFileSync("assets/js/classes.js", c);
console.log("classes.js wired");

// ===== test_affixes.js: invert provoke assertions, add slam/bulwark =====
let t = fs.readFileSync("test_affixes.js", "utf8");
const lines = t.split("\n");
const out = [];
let dropped = 0;
for (const ln of lines) {
    if (ln.includes("s_provoke fxdef keeps ally:true") || ln.includes("s_provoke fxdef keeps panel:supporter")) { dropped++; continue; }
    out.push(ln);
}
t = out.join("\n");
if (dropped !== 2) { console.error("expected to drop 2 stale assertions, dropped " + dropped); process.exit(1); }
const anchor = '"s_provoke has an fx sheet entry"';
const idx = t.indexOf(anchor);
if (idx < 0) { console.error("MISS anchor"); process.exit(1); }
const eol = t.indexOf("\n", idx);
const add =
    '\n    ok(!/s_provoke:\\s*\\{[^}]*ally/.test(csrc34), "s_provoke has NO ally flag — impact belongs on the enemy panel");' +
    '\n    ok(/s_slam:\\s*\\{[^}]*shield-slam\\.png/.test(csrc34), "s_slam has shield-slam fx sheet");' +
    '\n    ok(!/s_slam:\\s*\\{[^}]*ally/.test(csrc34), "s_slam has NO ally flag — damage fx on enemy panel");' +
    '\n    ok(/s_bulwark:\\s*\\{[^}]*bulwark\\.png/.test(csrc34), "s_bulwark has bulwark fx sheet");' +
    '\n    ok(/s_bulwark:\\s*\\{[^}]*ally:\\s*true/.test(csrc34), "s_bulwark keeps ally:true — self-buff on supporter panel");' +
    '\n    ok(/s_bulwark:\\s*\\{[^}]*panel:\\s*"supporter"/.test(csrc34), "s_bulwark keeps panel:supporter");';
t = t.slice(0, eol) + add + t.slice(eol);
fs.writeFileSync("test_affixes.js", t);
console.log("test34 updated");
