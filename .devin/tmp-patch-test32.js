const fs = require("fs");
let src = fs.readFileSync("test_affixes.js", "utf8");

// export itemHasSuperAffix to the test harness
const o = "    altarEvent, altarSacrifice, goblinEvent, goblinEscape, createEquipment,";
if (!src.includes(o)) { console.error("MISS export"); process.exit(1); }
src = src.split(o).join(o + "\n    itemHasSuperAffix,");

// append Test 32 before the PASS line
const tail = "console.log(`\\nPASS: ${passed} assertions`);";
if (!src.includes(tail)) { console.error("MISS tail"); process.exit(1); }

const lines = [];
lines.push('console.log("Test 32: UI polish batch — super-affix detection + source regressions");');
lines.push('{');
lines.push('    // itemHasSuperAffix: affix flag shape (full item)');
lines.push('    ok(T.itemHasSuperAffix({ affixes: [{ key: "echo", value: 5, super: true }] }) === true, "super via affixes flag");');
lines.push('    // stats-key shape (lightweight itemShow used in drop prints)');
lines.push('    const saKey = T.SUPER_AFFIXES[0].key;');
lines.push('    const statObj = {}; statObj[saKey] = 1;');
lines.push('    ok(T.itemHasSuperAffix({ stats: [statObj] }) === true, "super via stats key");');
lines.push('    ok(T.itemHasSuperAffix({ stats: [{ hp: 10 }], affixes: [] }) === false, "normal item not super");');
lines.push('    ok(T.itemHasSuperAffix(null) === false && T.itemHasSuperAffix(undefined) === false && T.itemHasSuperAffix(42) === false, "garbage-safe");');
lines.push('    // end-to-end: forced super roll -> createEquipment itemShow is detectable');
lines.push('    globalThis.__saBoostNext = 100; // pushes chance over 100%');
lines.push('    const drop = T.createEquipment();');
lines.push('    ok(T.itemHasSuperAffix(drop) === true, "boosted drop detectable as super (itemShow shape)");');
lines.push('');
lines.push('    const rd = (f) => require("fs").readFileSync(require("path").join(__dirname, f), "utf8");');
lines.push('    // warcry: new sheet geometry');
lines.push('    ok(/warcry:\\s*\\{ sheet: "\\.\\/assets\\/effects\\/warcry\\.png\\?v=2", cols: 5, rows: 5, frames: 21/.test(rd("assets/js/classes.js")), "warcry fx config 5x5x21");');
lines.push('    // menu: slots/cheat buttons carry no font icons');
lines.push('    const mj = rd("assets/js/main.js");');
lines.push('    ok(!/<button id="slots-btn"><i /.test(mj) && !/<button id="cheat-btn"><i /.test(mj), "menu icons removed");');
lines.push('    // sell-select: filters hidden via visibility (not display)');
lines.push('    const pj = rd("assets/js/player.js");');
lines.push('    ok(/sellRarityElement\\.style\\.visibility = sellSelectMode/.test(pj), "rarity filter visibility toggle");');
lines.push('    ok(/tagFilterElement\\) tagFilterElement\\.style\\.visibility/.test(pj), "tag filter visibility toggle");');
lines.push('    // dungeon log: static loot panels on older lines');
lines.push('    ok(/loot-static/.test(rd("assets/js/dungeon.js")), "loot-static suppression in updateDungeonLog");');
lines.push('    // css: sparkle classes + thinned victory wipe');
lines.push('    const css = rd("assets/css/style.css");');
lines.push('    ok(/\\.sa-frame::after/.test(css) && /\\.sa-shimmer/.test(css) && /\\.loot-drop-panel\\.loot-static/.test(css), "sparkle + loot-static css present");');
lines.push('    ok(/rgba\\(255, 210, 74, 0\\.12\\) 50%/.test(css), "victory wipe thinned to 0.12");');
lines.push('    ok(/\\.smith-item\\.smith-equipped/.test(css) && /\\.equipped-badge/.test(css), "smith equipped styles present");');
lines.push('    // equipment.js: sparkle wired into drop print + inventory rows + detail modal');
lines.push('    const ej = rd("assets/js/equipment.js");');
lines.push('    ok(/sa-frame/.test(ej), "drop print sa-frame hook");');
lines.push('    ok(/sa-shimmer/.test(ej), "inventory name shimmer hook");');
lines.push('    ok(/smith-equipped/.test(ej), "smith equipped class hook");');
lines.push('    ok(/smith\\.equipped/.test(rd("assets/js/i18n.js")), "smith.equipped i18n key");');
lines.push('}');
lines.push('');

src = src.split(tail).join(lines.join("\n") + tail);
fs.writeFileSync("test_affixes.js", src);
console.log("test patched");
