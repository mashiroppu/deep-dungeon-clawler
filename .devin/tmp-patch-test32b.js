const fs = require("fs");
let src = fs.readFileSync("test_affixes.js", "utf8");

// export saDustHtml to the harness
const ex = "    itemHasSuperAffix,";
if (!src.includes(ex)) { console.error("MISS export anchor"); process.exit(1); }
src = src.split(ex).join("    itemHasSuperAffix, saDustHtml,");

// update css assertion to dust reality
const a1 = '    ok(/\\.sa-frame::after/.test(css) && /\\.sa-shimmer/.test(css) && /\\.loot-drop-panel\\.loot-static/.test(css), "sparkle + loot-static css present");';
if (!src.includes(a1)) { console.error("MISS a1"); process.exit(1); }
src = src.split(a1).join('    ok(/\\.sa-dust/.test(css) && /sa-twinkle/.test(css) && /\\.loot-drop-panel\\.loot-static/.test(css), "dust + loot-static css present");');

// replace shimmer hook assertion with dust wiring
const a2 = '    ok(/sa-shimmer/.test(ej), "inventory name shimmer hook");';
if (!src.includes(a2)) { console.error("MISS a2"); process.exit(1); }
src = src.split(a2).join('    ok(/saDustHtml/.test(ej), "dust generator wired");');

// extend with runtime dust assertions before the closing brace of Test 32
const tail = '    ok(/smith\\.equipped/.test(rd("assets/js/i18n.js")), "smith.equipped i18n key");\n}';
if (!src.includes(tail)) { console.error("MISS tail32"); process.exit(1); }
const add = '    ok(/smith\\.equipped/.test(rd("assets/js/i18n.js")), "smith.equipped i18n key");\n' +
    '\n' +
    '    // saDustHtml runtime shape: overlay span + N particles with inline positions\n' +
    '    const dust = T.saDustHtml(7);\n' +
    '    ok(/class="sa-dust"/.test(dust), "dust overlay wrapper");\n' +
    '    ok((dust.match(/<i class=/g) || []).length === 7, "7 particles emitted (got " + (dust.match(/<i class=/g) || []).length + ")");\n' +
    '    ok(/left:\\d+\\.\\d%/.test(dust) && /animation-delay:/.test(dust), "particles positioned + staggered");\n' +
    '}';
src = src.split(tail).join(add);

fs.writeFileSync("test_affixes.js", src);
console.log("test32 updated");
