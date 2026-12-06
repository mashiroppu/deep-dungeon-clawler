// Smoke test: loads the real game scripts under DOM/localStorage stubs and
// exercises the core dungeon/combat flows that have historically broken
// (stage-boss boundary, corrupt-save load, combat entry/exit).
// Run: node test_smoke.js   (also part of `npm test`)
const fs = require("fs");
const path = require("path");

function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: {},
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null,
        onclick: null,
    };
}
const elements = new Map();
const getEl = (sel) => {
    if (!elements.has(sel)) elements.set(sel, fakeEl());
    return elements.get(sel);
};
global.document = {
    querySelector: (s) => getEl(s),
    querySelectorAll: () => [],
    getElementById: (s) => getEl("#" + s),
    createElement: () => fakeEl(),
    body: fakeEl(),
    addEventListener() {},
};
global.localStorage = {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
};
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);

// Howler stub — music.js builds Howl instances; we never want real audio.
global.Howl = class {
    constructor() { this._playing = false; }
    play() { this._playing = true; return 0; }
    pause() { this._playing = false; }
    stop() { this._playing = false; }
    unload() {}
    on() {}
    volume() { return this; }
    rate() { return this; }
    seek() { return this; }
    playing() { return this._playing; }
};

// Game globals the scripts expect (mirrors test_phases.js)
global.player = {
    name: "Test", lvl: 100, cls: "warrior",
    stats: { hp: 100000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: [],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", maxDiffTier: 9,
    playtime: 0, blessing: 1, inCombat: false,
};

// Load scripts in index.html order (subset; main/player/equipment replaced by stubs)
const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8")).join("\n;\n");

// Stubs for functions living in the files we intentionally skip.
// Prepended so they are in scope for every loaded file.
const stubs = `
const saveData = () => {};
const objectValidation = () => {};
const playerLoadStats = () => {};
const continueExploring = () => {};
const stashWardedItems = () => {};
`;

// Expose internals for assertions
src += `
;globalThis.__test = {
    initialDungeonLoad, guardianBattle, fleeCombat, dungeonEvent,
    get dungeon() { return dungeon; },
    get enemy() { return enemy; },
    get player() { return player; },
    stopTimers() { if (dungeonTimer) clearInterval(dungeonTimer); if (playTimer) clearInterval(playTimer); },
    setVolume,
};
`;

eval(stubs + src);

const T = globalThis.__test;
// Initialize Howl instances (browser does this on first user gesture)
T.setVolume();
let passed = 0;
const ok = (cond, name) => {
    if (!cond) throw new Error(`FAIL: ${name}`);
    passed++;
    console.log(`  ok - ${name}`);
};

// ---------- Test 1: corrupt dungeonData is coerced, not crashed ----------
console.log("Test 1: corrupt save load");
localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: -5, floorLimit: 0, room: 99, roomLimit: 0 },
    settings: { enemyBaseLvl: -3, enemyLvlGap: 0 },
    statistics: null,
    backlog: "not-an-array",
    action: "NaN-ish",
}));
T.initialDungeonLoad();
let d = T.dungeon;
ok(d.progress.floor >= 1, `floor clamped >=1 (got ${d.progress.floor})`);
ok(d.progress.roomLimit >= 1, `roomLimit clamped >=1 (got ${d.progress.roomLimit})`);
ok(d.progress.room >= 1 && d.progress.room <= d.progress.roomLimit, `room in range (got ${d.progress.room})`);
ok(d.settings.enemyBaseLvl >= 1, `enemyBaseLvl clamped (got ${d.settings.enemyBaseLvl})`);
ok(Number.isFinite(d.statistics.runtime), "statistics.runtime is finite");
ok(Array.isArray(d.backlog), "backlog is array");
T.stopTimers();

// ---------- Test 2: non-object dungeonData ----------
console.log("Test 2: non-object dungeonData");
localStorage.setItem("dungeonData", "\"just a string\"");
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress && d.progress.floor >= 1, "non-object save recovered");
T.stopTimers();
localStorage.removeItem("dungeonData");

// ---------- Test 3: guardian stage-boss boundary ----------
console.log("Test 3: guardian stageBoss boundary (guardFloor)");
T.initialDungeonLoad();
d = T.dungeon;
d.progress.floorLimit = 200;

// Floor 19 exit guardian: NOT a stage boss (was the off-by-one bug)
d.progress.floor = 19;
d.progress.room = d.progress.roomLimit;
d.status.paused = true;
T.guardianBattle();
let e = T.enemy;
ok(e.guardFloor === 19, `guardFloor=19 (got ${e.guardFloor})`);
ok(e.stageBoss === false, "floor-19 guardian is not stageBoss");
ok(d.progress.floor === 20, `floor advanced to 20 (got ${d.progress.floor})`);
// clean up combat state
T.fleeCombat();
global.player.inCombat = false;

// Floor 20 exit guardian: IS the stage boss
d.progress.floor = 20;
d.progress.room = d.progress.roomLimit;
d.status.paused = true;
T.guardianBattle();
e = T.enemy;
ok(e.guardFloor === 20, `guardFloor=20 (got ${e.guardFloor})`);
ok(e.stageBoss === true, "floor-20 guardian is stageBoss");
T.fleeCombat();
global.player.inCombat = false;
T.stopTimers();

console.log(`\nALL SMOKE TESTS PASSED (${passed} assertions)`);
process.exit(0);
