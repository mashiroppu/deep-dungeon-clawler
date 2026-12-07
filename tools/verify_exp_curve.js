// Exp-curve measurement: how many levels does ~20 kills/floor actually grant
// by floor 100? Uses real enemy generation + exp formulas under stubs.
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
    name: "T", lvl: 1, cls: "warrior",
    stats: { hp: 1000, hpMax: 1000, atk: 100, def: 50, atkSpd: 1, vamp: 0, critRate: 5, critDmg: 50 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    equipped: [], inventory: { equipment: [] },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", playtime: 0, blessing: 1, inCombat: false,
};

const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "../assets/js", f), "utf8")).join("\n;\n");
// Functions referenced by loaded files but defined in files we did NOT load.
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
// ---- measurement (runs inside eval scope) ----
const avgExpAt = (floor, n) => {
    dungeon.progress.floor = floor;
    dungeon.settings.enemyScaling = bandCurseScaling(diffTierOfFloor(floor));
    let sum = 0;
    for (let i = 0; i < n; i++) {
        generateRandomEnemy();
        sum += enemy.rewards.exp;
    }
    return sum / n;
};
const _ec = (typeof BAL !== "undefined" && BAL.expCurve) || { growth: 1.1, flat: 100, incCap: 1000000 };
const _cap = (typeof BAL !== "undefined" && BAL.limits && BAL.limits.levelCap) || 150;
const needFor = (L) => {
    let expMax = 100, total = 0;
    for (let l = 1; l < L; l++) {
        let inc = Math.floor((expMax * _ec.growth + _ec.flat) - expMax);
        if (l >= _cap) inc = _ec.incCap;
        expMax += inc;
        total += expMax;
    }
    return total;
};
let expPool = 0;
const checkpoints = [20, 40, 60, 80, 90, 100];
for (let f = 1; f <= 100; f++) {
    const avg = avgExpAt(f, 150);
    expPool += avg * 20;
    if (checkpoints.includes(f)) {
        let L = 1, spent = 0;
        while (L < _cap && spent + (needFor(L + 1) - needFor(L)) <= expPool) { spent += needFor(L + 1) - needFor(L); L++; }
        console.log("floor " + f + ": avgExp/kill=" + Math.round(avg).toLocaleString() + ", cumulative=" + Math.round(expPool).toLocaleString() + ", ~level " + L);
    }
}
console.log("Target: ~level 80 at floor 100");
`;
eval(stubs + "\n" + src + "\n" + measure);
