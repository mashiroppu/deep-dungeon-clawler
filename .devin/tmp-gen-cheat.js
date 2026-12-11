// Generate cheat equipment JSON + validate every item through the real normalizeImportedItem.
const fs = require("fs");
const path = require("path");
function fakeEl() {
    return { innerHTML: "", textContent: "", className: "", style: { setProperty() {}, removeProperty() {} }, dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [], scrollTop: 0, scrollHeight: 0, parentNode: null, onclick: null };
}
const elements = new Map();
const getEl = (s) => { if (!elements.has(s)) elements.set(s, fakeEl()); return elements.get(s); };
global.document = { querySelector: (s) => getEl(s), querySelectorAll: () => [], getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(), body: fakeEl(), addEventListener() {} };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.Howl = class { play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return false; } };
global.player = { lvl: 20, cls: "warrior",
    stats: { hp: 80000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    baseStats: { hp: 100, atk: 10, def: 5, atkSpd: 1, critRate: 5, critDmg: 150, vamp: 0, dodge: 0, acc: 0 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, thorns: 0, nAtk: 0, dodge: 0, acc: 0 },
    equippedStats: {}, skills: [], combatBuffs: [],
    equipped: [], inventory: { equipment: [] },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", supporter: null, hate: 0 };
global.dungeon = { settings: { enemyScaling: 1, enemyLvlGap: 5, enemyBaseLvl: 1 }, progress: { floor: 1 }, statistics: {}, status: { paused: false }, backlog: [] };

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8");
const stubs = `
const saveData = () => {}; const playerLoadStats = () => {}; const calculateStats = () => {};
var inventoryOpen = false; var sellConfirmOpen = false; var volumeOpen = false;
`;
const files = ["i18n.js", "utility.js", "elements.js", "balance.js", "eq_icons.js", "equipment.js"];
const expose = `;globalThis.__t = { normalizeImportedItem, applyEquipmentStats, itemName, itemIcon };`;
eval(stubs + files.map(read).join("\n;\n") + expose);
const T = globalThis.__t;

// ===== Cheat set design: full 8 slots, Heirloom, god-tier numbers =====
// units: hp/atk/def flat; atkSpd/vamp/critRate/critDmg percent-style values
const cheat = { version: 1, items: [
    { category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "神殺しの剣", nameColor: 0, iconColor: 6,
        stats: [{ atk: 500000 }, { critRate: 100 }, { critDmg: 500 }, { vamp: 50 }, { atkSpd: 100 }],
        affixes: [{ key: "atkPct", value: 500, super: true }, { key: "penPct", value: 50, super: true }, { key: "cdr", value: 50 }],
        tags: ["cheat"], goldStats: ["atk", "critDmg"], goldTier: 3, warded: true },
    { category: "Plate", attribute: "Defense", type: "Armor", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "神域の鎧", nameColor: 0, iconColor: 6,
        stats: [{ hp: 3000000 }, { def: 100000 }],
        affixes: [{ key: "hpPct", value: 300, super: true }, { key: "defPct", value: 300, super: true }, { key: "thorns", value: 50 }],
        tags: ["cheat"], goldStats: ["hp", "def"], goldTier: 3, warded: true },
    { category: "Tower", attribute: "Defense", type: "Shield", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "断罪の盾", nameColor: 0, iconColor: 6,
        stats: [{ def: 150000 }, { hp: 1000000 }],
        affixes: [{ key: "defPct", value: 300, super: true }, { key: "attackInvuln", value: 10, super: true }],
        tags: ["cheat"], goldStats: ["def", "hp"], goldTier: 3, warded: true },
    { category: "Great Helm", attribute: "Defense", type: "Helmet", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "王神の兜", nameColor: 0, iconColor: 6,
        stats: [{ hp: 1500000 }, { def: 50000 }],
        affixes: [{ key: "hpPct", value: 200, super: true }],
        tags: ["cheat"], goldStats: ["hp", "def"], goldTier: 3, warded: true },
    { category: "Greaves", attribute: "Defense", type: "Legs", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "疾神の具足", nameColor: 0, iconColor: 6,
        stats: [{ hp: 1000000 }, { def: 50000 }, { atkSpd: 50 }],
        affixes: [{ key: "dodge", value: 40, super: true }],
        tags: ["cheat"], goldStats: ["hp", "def"], goldTier: 3, warded: true },
    { category: "Gauntlets", attribute: "Defense", type: "Hands", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "破神の篭手", nameColor: 0, iconColor: 6,
        stats: [{ atk: 200000 }, { critRate: 50 }, { def: 30000 }],
        affixes: [{ key: "atkPct", value: 200, super: true }, { key: "critDmg", value: 200 }],
        tags: ["cheat"], goldStats: ["atk", "critRate"], goldTier: 3, warded: true },
    { category: "Amulet", attribute: "Defense", type: "Charm", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "吸神の護符", nameColor: 0, iconColor: 6,
        stats: [{ vamp: 30 }, { atkSpd: 80 }, { hp: 1000000 }, { atk: 100000 }],
        affixes: [{ key: "goldFind", value: 500, super: true }, { key: "expFind", value: 500, super: true }],
        tags: ["cheat"], goldStats: ["hp", "atk"], goldTier: 3, warded: true },
    { category: "Void Stone", attribute: "Arcane", type: "MagicStone", rarity: "Heirloom", lvl: 999, tier: 10, value: 99999999,
        customName: "虚神の魔石", nameColor: 0, iconColor: 6,
        stats: [{ atk: 300000 }, { hp: 2000000 }, { atkSpd: 50 }, { critDmg: 300 }],
        affixes: [{ key: "abDmg", value: 100, super: true }, { key: "abRegen", value: 50, super: true }],
        tags: ["cheat"], goldStats: ["atk", "hp"], goldTier: 3, warded: true },
]};

// ===== Validate through the real normalizer =====
let bad = 0;
const out = [];
cheat.items.forEach((raw, i) => {
    const item = T.normalizeImportedItem(JSON.parse(JSON.stringify(raw)));
    if (!item) { console.error("REJECTED:", raw.customName); bad++; return; }
    if (!item.stats.length) { console.error("NO STATS:", raw.customName); bad++; return; }
    // verify key fields survived
    const problems = [];
    if (item.rarity !== "Heirloom") problems.push("rarity");
    if (item.type !== raw.type) problems.push("type");
    if ((item.affixes || []).length !== raw.affixes.length) problems.push("affixes " + (item.affixes || []).length + "/" + raw.affixes.length);
    if ((item.tags || []).join() !== "cheat") problems.push("tags");
    if ((item.goldStats || []).length !== 2) problems.push("goldStats");
    if (item.gift !== true) problems.push("gift");
    if (problems.length) { console.error("PROBLEMS", raw.customName, problems.join(",")); bad++; return; }
    out.push(item);
    const statStr = item.stats.map(s => Object.keys(s).map(k => k + ":" + s[k]).join(" ")).join(" | ");
    console.log("ok", raw.type.padEnd(10), raw.customName, "—", statStr.slice(0, 90));
});
if (bad) { console.error(bad + " items invalid — NOT writing"); process.exit(1); }

// affix key sanity: every key must exist in the game's AFFIXES table
const affixKeys = new Set();
eval(files.map(f2 => f2 === "equipment.js" ? "" : "").join("")); // noop
const eqSrc = read("equipment.js");
const keyRe = /\{ key: "([a-zA-Z0-9]+)"/g;
let m; const validKeys = new Set();
while ((m = keyRe.exec(eqSrc))) validKeys.add(m[1]);
const usedKeys = new Set();
cheat.items.forEach(it => it.affixes.forEach(a => usedKeys.add(a.key)));
const unknown = [...usedKeys].filter(k => !validKeys.has(k));
if (unknown.length) { console.error("UNKNOWN AFFIX KEYS:", unknown.join(",")); process.exit(1); }
console.log("affix keys all valid:", [...usedKeys].join(","));

// write paste-ready JSON (the pre-normalization editor form — what the user pastes)
fs.writeFileSync(path.join(__dirname, "..", "cheat-items.json"), JSON.stringify(cheat, null, 1));
console.log("cheat-items.json written —", cheat.items.length, "items, all valid");
