const fs = require("fs");
let t = fs.readFileSync("test_affixes.js", "utf8");
if (t.includes("Test 34")) { console.log("already present"); process.exit(0); }
const anchor = 'console.log(`\\nPASS: ${passed} assertions`);';
const idx = t.indexOf(anchor);
if (idx < 0) { console.error("MISS anchor"); process.exit(1); }
const test34 = `console.log("Test 34: ability FX sheets — every sheet path exists, supporter FX wired");
{
    const csrc34 = require("fs").readFileSync(require("path").join(__dirname, "assets/js/classes.js"), "utf8");
    const sheets = [...csrc34.matchAll(/sheet: "\\.\\/([^"?]+)(?:\\?v=\\d+)?"/g)].map(m => m[1]);
    ok(sheets.length >= 10, "10+ fx sheets wired (got " + sheets.length + ")");
    for (const p of sheets) {
        ok(require("fs").existsSync(require("path").join(__dirname, p)), "fx sheet exists: " + p);
    }
    ok(/s_provoke:\\s*\\{[^}]*sheet/.test(csrc34), "s_provoke has an fx sheet entry");
    const ssrc34 = require("fs").readFileSync(require("path").join(__dirname, "assets/js/supporter.js"), "utf8");
    ok(/playAbilityFx\\(id, target\\)/.test(ssrc34), "supporter casts fire playAbilityFx");
}
`;
t = t.slice(0, idx) + test34 + t.slice(idx);
fs.writeFileSync("test_affixes.js", t);
console.log("test34 added");
