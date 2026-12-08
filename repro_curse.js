// Audit: curse (enemyScaling) & warhorn reset behavior across band changes and death
const fs = require("fs");
const path = require("path");
function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: {}, dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null, onclick: null, focus() {}, setSelectionRange() {}, select() {},
    };
}
const elements = new Map();
const getEl = (sel) => { if (!elements.has(sel)) elements.set(sel, fakeEl()); return elements.get(sel); };
global.document = { querySelector: (s) => getEl(s), querySelectorAll: () => [], getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(), body: fakeEl(), addEventListener() {}, hidden: false };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global; global.addEventListener = () => {};
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0); global.cancelAnimationFrame = (id) => clearTimeout(id);
global.navigator = { clipboard: { writeText: async () => {} } };
global.Howl = class { constructor() { this._playing = false; } play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return false; } };
global.Howler = { volume() {} };

const seedPlayer = {
    name: "Repro", lvl: 50, cls: "warrior", difficulty: "normal", allocated: true,
    stats: { hp: 5000, hpMax: 5000, atk: 500, def: 200, atkSpd: 1.2, vamp: 0, critRate: 10, critDmg: 60, dodge: 0, pen: 0 },
    baseStats: { hp: 5000, atk: 500, def: 200, atkSpd: 1.2, vamp: 0, critRate: 10, critDmg: 60, dodge: 0, pen: 0 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 0, dodge: 0 },
    equippedStats: {},
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    inventory: { consumables: [], equipment: [] }, wardedItems: [], equipped: [],
    gold: 1000, crystals: 5, playtime: 0, kills: 0, deaths: 0, skills: [], ngPlus: 0,
    inCombat: false, abilityRanks: {}, blessing: 1, combatBuffs: [], maxDiffTier: 9,
};
localStorage.setItem("playerData", JSON.stringify(seedPlayer));

const files = ["balance.js", "balance-override.js", "i18n.js", "utility.js", "elements.js", "music.js", "player.js", "eq_icons.js", "equipment.js", "classes.js", "supporter.js", "combat.js", "dungeon.js", "enemy.js", "main.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8")).join("\n;\n");
src += `
;globalThis.__test = {
    initialDungeonLoad, loadDungeonProgress, progressReset,
    get dungeon() { return dungeon; }, get player() { return player; },
    stopTimers() { if (dungeonTimer) clearInterval(dungeonTimer); if (playTimer) clearInterval(playTimer); },
    setVolume,
};
`;
eval(src);
const T = globalThis.__test;
T.setVolume();

// Case A: mid-run save at floor 65 (tier 3 ABYSS band, baseline 1.1), warhorn picked
console.log("== Case A: continue run in tier-3 band, then cross into tier 4 ==");
const dgn = {
    progress: { floor: 65, room: 3, floorLimit: 200, roomLimit: 5 },
    clearedFloors: {}, clearedTiers: { 0: true, 1: true, 2: true }, replayFloor: 0,
    warhorn: { hp: 3, atk: 2, def: 0 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.1 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 0, runtime: 0, items: 0, goldEarned: 0, damageTaken: 0 },
    backlog: [], action: 0, curseBand: 3,
};
localStorage.setItem("dungeonData", JSON.stringify(dgn));
T.initialDungeonLoad();
T.stopTimers();
console.log("  load: enemyScaling =", T.dungeon.settings.enemyScaling, "| warhorn =", JSON.stringify(T.dungeon.warhorn), "(expect 1.1 + warhorn kept — same band)");

// simulate floor advancing 65 -> 81 (tier 4): band change 3 -> 4
T.dungeon.progress.floor = 81;
T.loadDungeonProgress();
console.log("  after band change 3->4: enemyScaling =", T.dungeon.settings.enemyScaling, "| warhorn =", JSON.stringify(T.dungeon.warhorn), "(expect 1.1 + warhorn wiped)");

// Case B: death — progressReset with player difficulty normal
console.log("\n== Case B: death, player difficulty = normal ==");
T.player.difficulty = "normal";
T.progressReset();
console.log("  after progressReset: enemyScaling =", T.dungeon.settings.enemyScaling, "| warhorn =", JSON.stringify(T.dungeon.warhorn), "| floor =", T.dungeon.progress.floor, "(expect 1.0, wiped, floor 1)");

// Case C: legacy save with elevated enemyScaling (totem-era remnant), floor 5 (tier 0)
console.log("\n== Case C: legacy save enemyScaling 1.5 at floor 5 ==");
const dgn2 = JSON.parse(JSON.stringify(dgn));
dgn2.progress.floor = 5; dgn2.settings.enemyScaling = 1.5; delete dgn2.curseBand;
localStorage.setItem("dungeonData", JSON.stringify(dgn2));
T.initialDungeonLoad();
T.stopTimers();
console.log("  after load: enemyScaling =", T.dungeon.settings.enemyScaling, "(1.5 = legacy curse kept / 1.0 = reset)");

// Case D: same but crossing a band floor later
console.log("\n== Case D: same save, floor crosses 20 -> 21 (band stays tier 0->1, same curse stage) ==");
console.log("  curseBand now:", T.dungeon.curseBand);
T.dungeon.progress.floor = 21;
T.loadDungeonProgress();
console.log("  after floor 21: enemyScaling =", T.dungeon.settings.enemyScaling, "(tier changed 0->1, both stage 0 — reset fires on tier change)");
process.exit(0);
