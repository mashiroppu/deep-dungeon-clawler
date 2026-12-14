// Smoke test: loads the real game scripts under DOM/localStorage stubs and
// exercises the core dungeon/combat flows that have historically broken
// (stage-boss boundary, corrupt-save load, combat entry/exit).
// Run: node test_smoke.js   (also part of `npm test`)
const fs = require("fs");
const path = require("path");

function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: { setProperty() {}, removeProperty() {} },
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
// Cloud-only save model: game-state keys live in __gameSnapshot (the cloud
// payload); localStorage keeps settings/credentials only. Mirror the three
// game keys so the existing localStorage seeds/assertions below unchanged.
global.__gameSnapshot = { playerData: null, dungeonData: null, enemyData: null };
const __gameKeys = ["playerData", "dungeonData", "enemyData"];
const _lsGet = global.localStorage.getItem.bind(global.localStorage);
const _lsSet = global.localStorage.setItem.bind(global.localStorage);
const _lsRemove = global.localStorage.removeItem.bind(global.localStorage);
global.localStorage.getItem = (k) => __gameKeys.includes(k) ? (__gameSnapshot[k] ?? null) : _lsGet(k);
global.localStorage.setItem = (k, v) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = String(v); else _lsSet(k, v); };
global.localStorage.removeItem = (k) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = null; else _lsRemove(k); };
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);

// Howler stub — music.js builds Howl instances; we never want real audio.
global.Howl = class {
    constructor(opts) { this._playing = false; this.opts = opts || {}; }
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
const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "equipment_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");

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
    ABILITIES, ABILITY_SFX, ABILITY_FX,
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

// ---------- Test 4: floorLimit migration ----------
console.log("Test 4: floorLimit migration (pre-change saves)");
localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 150, floorLimit: 200, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 150, `old save floor=150 (on boundary) caps at 150 (got ${d.progress.floorLimit})`);

localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 50, floorLimit: 200, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 100, `old save floor=50 migrates cap to 100 (got ${d.progress.floorLimit})`);

localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 100, floorLimit: 110, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 110, `legit NG+ grown limit 110 is preserved (got ${d.progress.floorLimit})`);

localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 100, floorLimit: 200, room: 1, roomLimit: 20 },
    preReplayFloor: 150,
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 150, `mid-replay save migrates on real floor (got ${d.progress.floorLimit})`);

localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 153, floorLimit: 200, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 160, `old save floor=153 (mid-band) migrates to 160 (got ${d.progress.floorLimit})`);

// New-code legit state: killed the floor-190 cap boss (limit grew 190→200,
// floor not yet advanced). ngPlus>0 marks it as a grown cap — must NOT snap
// back or the same boss would re-grant NG+ on every reload.
const _ngPlusSave = global.player.ngPlus;
global.player.ngPlus = 10;
localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 190, floorLimit: 200, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 200, `grown cap floor=190 limit=200 preserved (got ${d.progress.floorLimit})`);
global.player.ngPlus = 0;
localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 190, floorLimit: 200, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 190, `pre-change floor=190 migrates cap to 190 (got ${d.progress.floorLimit})`);
global.player.ngPlus = _ngPlusSave;

// Corrupt floor>limit: heals up to the next boss boundary instead of stalling
localStorage.setItem("dungeonData", JSON.stringify({
    progress: { floor: 205, floorLimit: 150, room: 1, roomLimit: 20 },
}));
T.initialDungeonLoad();
d = T.dungeon;
ok(d.progress.floorLimit === 210, `floor>limit save heals to 210 (got ${d.progress.floorLimit})`);
T.stopTimers();
localStorage.removeItem("dungeonData");


// ---------- Test: warrior ability sfx/fx wiring ----------
console.log("Test: warrior ability sfx/fx wiring");
const WARRIOR_SFX = {
    cleave: "cleave.mp3", temporal_snare: "temporal_snare.mp3", shield_wall: "shield_wall.mp3",
    warcry: "warcry.mp3", undying_oath: "undying_oath.mp3", execute: "execute.mp3",
};
const pngSize = (p) => { const b = fs.readFileSync(p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
for (const [id, mp3] of Object.entries(WARRIOR_SFX)) {
    ok(T.ABILITIES[id] && T.ABILITIES[id].fxPlay === true, id + " has fxPlay: true");
    const howl = T.ABILITY_SFX[id] && T.ABILITY_SFX[id]();
    ok(howl && howl.opts && Array.isArray(howl.opts.src) && howl.opts.src[0].includes(mp3),
        id + " sfx resolves to per-ability howl " + mp3 + " (got " + (howl && howl.opts && howl.opts.src) + ")");
    const fxd = T.ABILITY_FX[id];
    ok(!!fxd, id + " has ABILITY_FX entry");
    const sheetPath = path.join(__dirname, "..", "assets/effects", fxd.sheet.replace(/^[.\/]*assets\/effects\//, "").split("?")[0]);
    ok(fs.existsSync(sheetPath), id + " sheet exists on disk");
    const [w, h] = pngSize(sheetPath);
    ok(w / 192 === fxd.cols && h / 192 === fxd.rows && fxd.cols * fxd.rows >= fxd.frames,
        id + " sheet " + w + "x" + h + " matches grid " + fxd.cols + "x" + fxd.rows + " frames=" + fxd.frames);
    ok(fxd.frames * fxd.delay <= 2200, id + " fx duration reasonable (" + (fxd.frames * fxd.delay) + "ms)");
}
for (const mp3 of Object.values(WARRIOR_SFX)) {
    ok(fs.existsSync(path.join(__dirname, "..", "assets/sfx", mp3)), "sfx file exists: " + mp3);
}

console.log(`\nALL SMOKE TESTS PASSED (${passed} assertions)`);
process.exit(0);
