const fs = require("fs");
let t = fs.readFileSync("test_affixes.js", "utf8");
if (t.includes("keeps ally:true")) { console.log("already strengthened"); process.exit(0); }
const needle = "s_provoke has an fx sheet entry";
const idx = t.indexOf(needle);
if (idx < 0) { console.error("MISS s_provoke test line"); process.exit(1); }
const eol = t.indexOf("\n", idx);
if (eol < 0) { console.error("MISS eol"); process.exit(1); }
// emit lines whose regex source in the test file is: /s_provoke:\s*\{[^}]*ally:\s*true/
// -> in this generator's single-quoted strings, each output backslash needs two source backslashes.
const l1 = '\n    ok(/s_provoke:\\s*\\{[^}]*ally:\\s*true/.test(csrc34), "s_provoke fxdef keeps ally:true (else lands on enemy panel)");';
const l2 = '\n    ok(/s_provoke:\\s*\\{[^}]*panel:\\s*"supporter"/.test(csrc34), "s_provoke fxdef keeps panel:supporter (else lands on player panel)");';
t = t.slice(0, eol) + l1 + l2 + t.slice(eol);
fs.writeFileSync("test_affixes.js", t);
console.log("test34 strengthened");
