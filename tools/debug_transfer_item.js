// Debug: transferred (claimed) items reportedly apply no stats when equipped.
// Simulates the full path: generate a real item -> JSON round-trip (server
// transit) -> normalizeImportedItem -> inventory -> equip -> applyEquipmentStats,
// then compares equippedStats against the item's own stat sum.
// Usage: node tools/debug_transfer_item.js
const fs = require("fs");
const path = require("path");

const fakeEl = new Proxy({ style: new Proxy({}, { get: (t, p) => t[p] ?? (() => {}) }), classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, children: [] }, {
    get(t, p) {
        if (p in t) return t[p];
        if (p === "innerHTML" || p === "textContent" || p === "value") return "";
        if (p === "querySelector") return () => fakeEl;
        if (p === "querySelectorAll") return () => [];
        return () => {};
    },
    set(t, p, v) { t[p] = v; return true; },
});
global.document = { querySelector: () => fakeEl, querySelectorAll: () => [], getElementById: () => fakeEl, createElement: () => fakeEl, createDocumentFragment: () => fakeEl, addEventListener() {}, body: fakeEl, documentElement: fakeEl };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.Howl = class { play() {} on() {} volume() { return this; } };
global.Howler = { volume() {} };
global.player = {
    name: "T", lvl: 50, cls: "warrior",
    stats: { hp: 1000, hpMax: 1000, atk: 100, def: 50, atkSpd: 1, vamp: 0, critRate: 5, critDmg: 50 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    equipped: [], inventory: { equipment: [] },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", playtime: 0, blessing: 1, inCombat: false, ngPlus: 0,
};
global.dungeon = {
    progress: { floor: 10, room: 1, floorLimit: 100, roomLimit: 20 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.1 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 0, runtime: 0 }, backlog: [], action: 0,
};

const files = ["balance.js", "balance_override.js", "i18n.js", "utility.js", "elements.js", "music.js", "equipment_icons.js", "enemy.js", "dungeon.js", "equipment.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "../assets/js", f), "utf8")).join("\n;\n");
const wanted = [
    "saveData", "objectValidation", "playerLoadStats", "continueExploring",
    "addCombatLog", "addDungeonLog", "blacksmithReady", "challengeReady",
    "updateReplayButton", "startCombat", "engageBattle", "fleeBattle",
    "chestEvent", "ignoreEvent", "nothingEvent", "blessEvent",
    "warhornEvent", "monarchEvent", "treasureEvent", "mimicBattle",
    "applyEquipmentStats", "calculateStats", "showInventory", "showEquipment",
];
const globals = ["inventoryOpen", "equipmentOpen", "selectMode", "sellSelectedUids"];
const stubs = wanted
    .filter(name => !new RegExp(`(const|let|var|function)\\s+${name}\\b`).test(src))
    .map(name => `${name} = () => false;`)
    .concat(globals.filter(name => !new RegExp(`(const|let|var|function)\\s+${name}\\b`).test(src)).map(name => `var ${name};`))
    .join("\n");

const measure = `
const roundTrip = (live, label) => {
    const wire = JSON.parse(JSON.stringify(live));
    const claimed = normalizeImportedItem(wire);
    if (!claimed) { console.log(label + ": CLAIM FAILED (normalize null)"); return; }
    player.equipped.push(claimed);
    applyEquipmentStats();
    const wProf = claimed.type === "Weapon" ? (isProficientWeapon(claimed) ? 1.25 : 0.75) : 1;
    let expected = {};
    claimed.stats.forEach(s => { for (const k in s) expected[k] = (expected[k] || 0) + s[k]; });
    let applied = 0, missing = [];
    for (const k in expected) {
        const got = player.equippedStats[k] || 0;
        if (Math.abs(got - expected[k] * wProf) < Math.max(0.01, Math.abs(expected[k] * wProf) * 0.001)) applied++;
        else missing.push(k + ": exp~" + (expected[k] * wProf).toFixed(1) + " got " + got);
    }
    console.log(label + ":", live.rarity, live.type + "/" + (live.category || "?"), "| stats", live.stats.length, "affixes", (live.affixes || []).length, "| applied", applied + "/" + Object.keys(expected).length, missing.length ? "| MISSING: " + missing.join(" | ") : "");
    player.equipped = [];
};

// Sample items across rarities/types via the real generator
const want = ["Heirloom", "Legendary", "Epic", "Rare", "Uncommon", "Common"];
const seen = {};
for (let i = 0; i < 3000; i++) {
    createEquipmentPrint("combat");
    const o = JSON.parse(player.inventory.equipment[player.inventory.equipment.length - 1]);
    const key = o.rarity + "/" + o.type;
    if (o.stats.length && !seen[key] && (o.affixes || []).length > 0) { seen[key] = o; }
    if (Object.keys(seen).length >= 8) break;
}
player.inventory.equipment = [];
for (const key in seen) roundTrip(seen[key], key);

// Edge cases: legacy-ish shapes the sender's old save could hold
console.log("--- edge cases ---");
const legacyPairs = [
    { type: "Weapon", category: "Sword", rarity: "Epic", lvl: 30, stats: [{ atk: 50 }], affixes: [{ key: "siphon", value: 3 }] },           // affix count != stats affix entries
    { type: "Armor", category: "Plate", rarity: "Rare", lvl: 40, stats: [{ def: 30, hp: 120 }], affixes: [{ key: "vengeance", value: 10 }] }, // multi-key base entry
    { type: "Weapon", category: "Staff", rarity: "Legendary", lvl: 60, stats: [{ atk: 90 }], affixes: [] },                                // off-class weapon (warrior)
    { type: "MagicStone", category: "Mana Stone", rarity: "Epic", lvl: 50, stats: [{ hp: 200, atk: 40 }], affixes: [{ key: "hunterMark", value: 8 }] },
];
legacyPairs.forEach((o, i) => roundTrip(o, "edge" + (i + 1)));
`;
eval(stubs + "\n" + src + "\n" + measure);
