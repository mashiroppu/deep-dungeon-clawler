// Remove the blood altar event entirely + repoint warcry fx at the new sheet.
// EOL-aware: matches each file's dominant line ending.
const fs = require("fs");
const applyEol = (file, subs) => {
    let src = fs.readFileSync(file, "utf8");
    const crlf = (src.match(/\r\n/g) || []).length;
    const lf = (src.match(/(?<!\r)\n/g) || []).length;
    const eol = crlf >= lf ? "\r\n" : "\n";
    for (const [o, n] of subs) {
        const os = o.replace(/\n/g, eol), ns = (n ?? "").replace(/\n/g, eol);
        if (!src.includes(os)) { console.error("MISS in " + file + ": " + os.slice(0, 60).replace(/\r?\n/g, "\\n")); process.exitCode = 1; continue; }
        src = src.split(os).join(ns);
    }
    fs.writeFileSync(file, src);
    console.log("patched " + file);
};

// ---- dungeon.js: strip altar event, weight, validator, config accessor ----
applyEol("assets/js/dungeon.js", [
    ["    dungeon.altarFloor = Math.max(0, Math.floor(numOr(dungeon.altarFloor, 0)));\n", ""],
    ["const altarCfg = () => ((typeof BAL !== \"undefined\" && BAL.altar) || {});\n", ""],
    ["monarch: 1, altar: 1 };", "monarch: 1 };"],
    [
        '            case "altar":\n' +
        '                if ((dungeon.altarFloor || 0) === dungeon.progress.floor) { nothingEvent(); break; }\n' +
        '                altarEvent();\n' +
        '                break;\n',
        ""
    ],
    [
        '// Blood Altar: sacrifice HP (floored at 1) for a run-permanent bonusStats gain.\n' +
        '// One offer per floor — altarFloor records the floor it fired on, whether accepted or not.\n' +
        'const altarEvent = () => {\n' +
        '    dungeon.status.event = true;\n' +
        '    dungeon.altarFloor = dungeon.progress.floor;\n' +
        '    saveData(); // persist the once-per-floor flag immediately — a reload must not re-offer\n' +
        '    autoChoice = "#al-leave"; // auto: never sacrifice HP silently\n' +
        '    const stats = ["hp", "atk", "def", "atkSpd", "critRate", "critDmg"];\n' +
        '    const buff = stats[Math.floor(Math.random() * stats.length)];\n' +
        '    const a = altarCfg();\n' +
        '    const base = (a.statMin ?? 8) + Math.random() * ((a.statMax ?? 12) - (a.statMin ?? 8));\n' +
        '    const value = Math.round((base + (dungeon.progress.floor || 1) * (a.floorScale ?? 0.5)) * 10) / 10;\n' +
        '    const cost = Math.round(player.stats.hpMax * (a.hpCostPct ?? 20) / 100);\n' +
        '    const labels = { hp: "HP", atk: "ATK", def: "DEF", atkSpd: "ATK.SPD", critRate: "C.RATE", critDmg: "C.DMG" };\n' +
        '    addDungeonLog(tParams("dgn.log.altar", { c: cost, s: labels[buff], v: value }),\n' +
        '        \'<div class="decision-panel"><button id="al-go">\' + t("dgn.c.sacrifice") + \'</button><button id="al-leave">\' + t("dgn.c.ignore") + \'</button></div>\');\n' +
        '    document.querySelector("#al-go").onclick = () => altarSacrifice(buff, value, cost, labels[buff]);\n' +
        '    document.querySelector("#al-leave").onclick = () => ignoreEvent();\n' +
        '};\n' +
        '\n' +
        'const altarSacrifice = (buff, value, cost, label) => {\n' +
        '    sfxBuff.play();\n' +
        '    player.stats.hp = Math.max(1, player.stats.hp - cost);\n' +
        '    player.bonusStats[buff] = (player.bonusStats[buff] || 0) + value;\n' +
        '    addDungeonLog(tParams("dgn.log.altarGain", { s: label, v: value }));\n' +
        '    playerLoadStats();\n' +
        '    dungeon.status.event = false;\n' +
        '    autoChoice = null;\n' +
        '    saveData();\n' +
        '};\n' +
        '\n',
        ""
    ],
]);

// ---- balance.js: altar weight + knobs section ----
applyEol("assets/js/balance.js", [
    ["monarch: 1, altar: 1 },", "monarch: 1 },"],
    [
        '    // ===== 血の祭壇 (altar event) =====\n' +
        '    //   hpCostPct  : 捧げるHP割合(最大HP基準・残りHPは1で下限)\n' +
        '    //   floorScale : フロア毎の強化量上乗せ(%)\n' +
        '    altar: { hpCostPct: 20, floorScale: 0.5, statMin: 8, statMax: 12 },\n' +
        '\n',
        ""
    ],
]);

// ---- i18n.js: altar strings ----
applyEol("assets/js/i18n.js", [
    ['    "dgn.log.altar": { en: "A blood altar demands sacrifice: lose {c} HP to gain {s} +{v}% (permanent this run).", ja: "血の祭壇が生贄を求めている: HP{c}を捧げると{s} +{v}%(このラン中永続)" },\n', ""],
    ['    "dgn.c.sacrifice": { en: "Sacrifice", ja: "捧げる" },\n', ""],
    ['    "dgn.log.altarGain": { en: "The altar drinks deep. {s} +{v}%!", ja: "祭壇が血を啜る。{s} +{v}%!" },\n', ""],
]);

// ---- test_affixes.js: exports + Test 27 ----
applyEol("test_affixes.js", [
    ["    altarEvent, altarSacrifice, goblinEvent, goblinEscape, createEquipment,\n", "    goblinEvent, goblinEscape, createEquipment,\n"],
]);
{
    // Test 27 block spans multiple lines — cut from its console.log to the closing brace before Test 28
    const f = "test_affixes.js";
    let src = fs.readFileSync(f, "utf8");
    const start = src.indexOf('console.log("Test 27: blood altar sacrifice math");');
    const endMark = 'console.log("Test 28: treasure goblin generation shape");';
    const end = src.indexOf(endMark);
    if (start < 0 || end < 0 || end <= start) { console.error("MISS test27 block"); process.exitCode = 1; }
    else {
        // keep the ===== separator line that precedes Test 27 if it exists right before
        src = src.slice(0, start) + src.slice(end);
        fs.writeFileSync(f, src);
        console.log("test27 removed");
    }
}

// ---- classes.js: new warcry sheet geometry (5x3 grid, 12 frames) ----
applyEol("assets/js/classes.js", [
    ['warcry:            { sheet: "./assets/effects/warcry.png?v=2", cols: 5, rows: 5, frames: 21, delay: 46, dx: 0, dy: 0 },',
     'warcry:            { sheet: "./assets/effects/warcry.png?v=3", cols: 5, rows: 3, frames: 12, delay: 55, dx: 0, dy: 0 },'],
]);

// ---- test_affixes.js: update warcry regression assertion ----
applyEol("test_affixes.js", [
    ['    ok(/warcry:\\s*\\{ sheet: "\\.\\/assets\\/effects\\/warcry\\.png\\?v=2", cols: 5, rows: 5, frames: 21/.test(rd("assets/js/classes.js")), "warcry fx config 5x5x21");',
     '    ok(/warcry:\\s*\\{ sheet: "\\.\\/assets\\/effects\\/warcry\\.png\\?v=3", cols: 5, rows: 3, frames: 12/.test(rd("assets/js/classes.js")), "warcry fx config 5x3x12");'],
]);
