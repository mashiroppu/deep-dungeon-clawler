const fs = require("fs");
let c = fs.readFileSync("assets/js/classes.js", "utf8");

// 1) fxDef entry for s_provoke (skip if already added)
if (!c.includes("s_provoke:")) {
    const re1 = /(    shield_wall:.*dy: 0 \},)/;
    if (!re1.test(c)) { console.error("MISS fxdef"); process.exit(1); }
    c = c.replace(re1, '$1\n    s_provoke:         { sheet: "./assets/effects/provoke.png?v=1", cols: 5, rows: 3, frames: 10, delay: 55, zoomAlly: 0.85, ally: true, panel: "supporter", dx: 0, dy: 0 },');
}

// 2) ally flag extends support detection
if (!c.includes("fxDef.ally === true")) {
    const re2 = /const _support = abilityFxIsSupport\(id\);/;
    if (!re2.test(c)) { console.error("MISS ally"); process.exit(1); }
    c = c.replace(re2, "const _support = abilityFxIsSupport(id) || fxDef.ally === true;");
}

// 3) panel override
if (!c.includes('fxDef.panel === "supporter"')) {
    const needle = 'const _allyPanel = (target === "supporter" && typeof supporterAlive === "function" && supporterAlive())';
    const idx = c.indexOf(needle);
    if (idx < 0) { console.error("MISS panel"); process.exit(1); }
    const after = c.indexOf('"#playerPanel";', idx);
    if (after < 0) { console.error("MISS panel-tail"); process.exit(1); }
    const end = after + '"#playerPanel";'.length;
    const replacement = 'const _allyPanel = fxDef.panel === "supporter"\n        ? "#supporterPanel"\n        : (target === "supporter" && typeof supporterAlive === "function" && supporterAlive())\n            ? "#supporterPanel" : "#playerPanel";';
    c = c.slice(0, idx) + replacement + c.slice(end);
}
fs.writeFileSync("assets/js/classes.js", c);

// 4) supporter.js: fire FX on cast
let s = fs.readFileSync("assets/js/supporter.js", "utf8");
if (!s.includes("playAbilityFx(id, target)")) {
    const anchor = "if (SUPPORTER_ABILITY_RUNS[id]) SUPPORTER_ABILITY_RUNS[id](a, target);";
    const ai = s.indexOf(anchor);
    if (ai < 0) { console.error("MISS supporter"); process.exit(1); }
    const insertAt = ai + anchor.length;
    s = s.slice(0, insertAt) + '\n    if (typeof playAbilityFx === "function") playAbilityFx(id, target);' + s.slice(insertAt);
    fs.writeFileSync("assets/js/supporter.js", s);
}
console.log("wired");
