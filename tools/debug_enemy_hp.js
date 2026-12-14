// Debug: reproduce the reported floor-6 / player-lvl-95 enemy HP inflation.
// Usage: node tools/debug_enemy_hp.js [floor] [playerLvl]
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
const FLOOR = Number(process.argv[2]) || 6;
const PLVL = Number(process.argv[3]) || 95;
global.player = {
    name: "T", lvl: PLVL, cls: "warrior",
    stats: { hp: 1000, hpMax: 1000, atk: 100, def: 50, atkSpd: 1, vamp: 0, critRate: 5, critDmg: 50 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    equipped: [], inventory: { equipment: [] },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", playtime: 0, blessing: 1, inCombat: false, ngPlus: 0,
};

const files = ["balance.js", "balance_override.js", "i18n.js", "utility.js", "elements.js", "music.js", "equipment_icons.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "../assets/js", f), "utf8")).join("\n;\n");
const wanted = [
    "saveData", "objectValidation", "playerLoadStats", "continueExploring",
    "addCombatLog", "addDungeonLog", "blacksmithReady", "challengeReady",
    "updateReplayButton", "startCombat", "engageBattle", "fleeBattle",
    "chestEvent", "ignoreEvent", "nothingEvent", "blessEvent",
    "warhornEvent", "monarchEvent", "treasureEvent", "mimicBattle",
];
const stubs = wanted
    .filter(name => !new RegExp(`(const|let|var|function)\\s+${name}\\b`).test(src))
    .map(name => `${name} = () => false;`)
    .join("\n");

const measure = `
dungeon.progress.floor = ${FLOOR};
dungeon.settings.enemyScaling = bandCurseScaling(diffTierOfFloor(${FLOOR}));
let min = Infinity, max = 0, sum = 0, eliteMax = 0, lvlSum = 0;
const N = 800;
for (let i = 0; i < N; i++) {
    generateRandomEnemy();
    const h = enemy.stats.hpMax;
    sum += h; lvlSum += enemy.lvl;
    if (h < min) min = h;
    if (h > max) max = h;
    if (enemy.elite && h > eliteMax) eliteMax = h;
}
console.log("floor " + ${FLOOR} + ", player.lvl=" + player.lvl + " (" + N + " samples):");
console.log("  avg enemy lvl = " + (lvlSum / N).toFixed(1));
console.log("  hpMax min=" + min.toLocaleString() + " avg=" + Math.round(sum / N).toLocaleString() + " max=" + max.toLocaleString());
console.log("  elite hpMax max=" + eliteMax.toLocaleString());
`;
eval(stubs + "\n" + src + "\n" + measure);
