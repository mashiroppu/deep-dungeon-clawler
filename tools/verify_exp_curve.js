// Exp-curve measurement: what level does a full run reach by floor 100?
// Simulates the real event loop (roomLimit rooms/floor, action-driven rolls)
// and uses real enemy generation + exp formulas under stubs.
// Approximations: every "enemy" event = 1 kill (no fleeing), doors always
// advance, monarch/chest/mimic kills uncounted — errors roughly cancel.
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

const files = ["balance.js", "balance_override.js", "i18n.js", "utility.js", "elements.js", "music.js", "equipment_icons.js", "enemy.js", "dungeon.js"];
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
// Simulate the dungeon event loop for one floor: roomLimit rooms, each
// room rolls actions until a "nextroom" event fires (actions 1-2 can't be
// nextroom; 3-5 add it to the pool; 6+ force it). Counts "enemy" events.
const evW = ((typeof BAL !== "undefined" && BAL.dungeonEvents && BAL.dungeonEvents.weights) || {});
const evDefaults = { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1 };
const basePool = [];
for (const k in evDefaults) {
    const n = Math.max(0, Math.round(evW[k] ?? evDefaults[k]));
    for (let i = 0; i < n; i++) basePool.push(k);
}
const roomLim = ((typeof BAL !== "undefined" && BAL.limits) || {}).roomLimit || 20;
const battlesPerFloor = (rooms) => {
    let kills = 0;
    for (let r = 0; r < rooms; r++) {
        let action = 0;
        while (true) {
            action++;
            let pool = basePool.slice();
            if (action > 2 && action < 6) pool.push("nextroom");
            else if (action > 5) pool = ["nextroom"];
            const ev = pool[Math.floor(Math.random() * pool.length)];
            if (ev === "nextroom") break;
            if (ev === "enemy") kills++;
        }
    }
    return kills;
};
const TRIALS = 40;
let expPool = 0, totalKills = 0;
const checkpoints = [20, 40, 60, 80, 90, 100];
for (let f = 1; f <= 100; f++) {
    const avg = avgExpAt(f, 150);
    let kills = 0;
    for (let t = 0; t < TRIALS; t++) kills += battlesPerFloor(roomLim);
    kills = kills / TRIALS;
    totalKills += kills;
    expPool += avg * kills;
    if (checkpoints.includes(f)) {
        let L = 1, spent = 0;
        while (L < _cap && spent + (needFor(L + 1) - needFor(L)) <= expPool) { spent += needFor(L + 1) - needFor(L); L++; }
        console.log("floor " + f + ": ~" + kills.toFixed(1) + " kills/floor, avgExp=" + Math.round(avg).toLocaleString() + ", cumulative=" + Math.round(expPool).toLocaleString() + ", ~level " + L);
    }
}
console.log("avg kills/floor = " + (totalKills / 100).toFixed(1) + " | Target: ~level 80 at floor 100");
`;
eval(stubs + "\n" + src + "\n" + measure);
