// Regression: game scripts WITHOUT balance.js must fall back to the old literals.
const fs = require("fs");
const path = require("path");
function fakeEl() {
    return { innerHTML: "", textContent: "", className: "", style: {}, dataset: {}, value: "", disabled: false,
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
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.Howl = class { play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return false; } };
global.player = { lvl: 20, cls: "warrior",
    stats: { hp: 100000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: [],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", maxDiffTier: 9, playtime: 0, blessing: 1, inCombat: false, supporter: null };

const read = (f) => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8");
const stubs = `
const saveData = () => {}; const objectValidation = () => {}; const playerLoadStats = () => {};
const refreshCombatHp = () => {}; const continueExploring = () => {};
var inventoryOpen = false; var sellConfirmOpen = false; var volumeOpen = false;
`;
// NOTE: balance.js deliberately omitted
const files = ["i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "equipment.js", "dungeon.js"];
const expose = `;globalThis.__t = { createEquipment, generateRandomEnemy,
    GOLD_ENHANCE_TIERS, ITEM_WARD_COST, RANK_UP_COST, LEVEL_UP_MAX, AFFIX_COUNT,
    WARHORN_MAX_PICKS, WARHORN_HP, BOSS_PHASE_THRESHOLDS, BOSS_PHASE_STAGGER, DIFFICULTY_MODES, gearScaling,
    get enemy() { return enemy; }, get dungeon() { return dungeon; } };`;
eval(stubs + files.map(read).join("\n;\n") + expose);
const T = globalThis.__t;
let pass = 0, fail = 0;
const check = (c, n, x = "") => { if (c) { pass++; console.log("  ok  " + n); } else { fail++; console.log(`  FAIL ${n} ${x}`); } };

check(T.DIFFICULTY_MODES.omega.hp === 2.6, "diffTiers default omega.hp=2.6", T.DIFFICULTY_MODES.omega.hp);
check(T.WARHORN_MAX_PICKS === 5 && T.WARHORN_HP[0] === 45, "warhorn defaults");
check(T.BOSS_PHASE_THRESHOLDS.guardian.length === 2 && T.BOSS_PHASE_STAGGER.sboss === 1000, "bossPhases defaults");
check(T.GOLD_ENHANCE_TIERS.length === 5 && T.GOLD_ENHANCE_TIERS[0].cost === 10000, "smith.goldTiers default");
check(T.ITEM_WARD_COST === 50 && T.RANK_UP_COST === 10 && T.LEVEL_UP_MAX === 10, "smith crystal defaults");
check(T.AFFIX_COUNT.Heirloom === 4, "AFFIX_COUNT default");
check(T.gearScaling() >= 1.1, "gearScaling floor default");

T.dungeon.progress.floor = 20;
let lo = 1e9, hi = 0;
for (let i = 0; i < 20; i++) { const eq = T.createEquipment(); lo = Math.min(lo, eq.lvl); hi = Math.max(hi, eq.lvl); }
check(lo >= 96 && hi <= 100, `equip lvl band 96-100 (got ${lo}-${hi})`);
let eLo = 1e9, eHi = 0;
for (let i = 0; i < 20; i++) { T.generateRandomEnemy(); eLo = Math.min(eLo, T.enemy.lvl); eHi = Math.max(eHi, T.enemy.lvl); }
check(eLo >= 96 && eHi <= 100, `enemy lvl band 96-100 (got ${eLo}-${eHi})`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
