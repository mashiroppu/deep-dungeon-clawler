// Debug: replicate test 12 baseline
const fs = require("fs");
const path = require("path");
function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: { setProperty() {}, removeProperty() {} },
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null, onclick: null,
    };
}
const elements = new Map();
const getEl = (sel) => { if (!elements.has(sel)) elements.set(sel, fakeEl()); return elements.get(sel); };
global.document = { querySelector: (s) => getEl(s), querySelectorAll: () => [], getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(), body: fakeEl(), addEventListener() {} };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.Howl = class { constructor() {} play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return false; } };
global.player = {
    name: "Test", lvl: 100, cls: "warrior",
    stats: { hp: 1e6, hpMax: 1e6, atk: 5000, def: 0, atkSpd: 1.5, vamp: 0, critRate: 0, critDmg: 50, dodge: 0 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: [],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", maxDiffTier: 9,
    playtime: 0, blessing: 1, inCombat: false, shield: 0,
};
const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "equipment.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");
src += ";globalThis.__t = { dealPlayerDamage, get enemy() { return enemy; }, set enemy(v) { enemy = v; } };";
eval("const saveData=()=>{};const objectValidation=()=>{};const playerLoadStats=()=>{};const continueExploring=()=>{};const refreshCombatHp=()=>{};const lvlupPopup=()=>{};const calculateStats=()=>{};var inventoryOpen=false;" + src);
const T = globalThis.__t;
Math.random = () => 0.99;
T.enemy = { name: "T", lvl: 1, mods: [], stats: { hp: 1e12, hpMax: 1e12, atk: 0, def: 0, atkSpd: 99, vamp: 0, critRate: 0, critDmg: 50 }, combatDebuffs: [], rewards: {} };
player.stats.critRate = 0; player.combatBuffs = []; player.equippedStats = {};
const out = T.dealPlayerDamage({});
console.log("damage:", out.damage, "crit:", out.crit, "dodged:", out.dodged);
Math.random = () => 0.5;
T.enemy.stats.hp = 1e12;
const out2 = T.dealPlayerDamage({});
console.log("with rand 0.5:", out2.damage);
process.exit(0);
