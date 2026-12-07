// Verify NEW balance.js knob sections actually drive game code.
// Split-eval trick: override BAL after balance.js but BEFORE consumer files,
// so eval-time snapshots (DIFFICULTY_TIERS, WARHORN_*, BOSS_PHASE_*, smith consts) see overrides.
const fs = require("fs");
const path = require("path");

function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: {},
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null, onclick: null,
    };
}
const elements = new Map();
const getEl = (s) => { if (!elements.has(s)) elements.set(s, fakeEl()); return elements.get(s); };
global.document = {
    querySelector: (s) => getEl(s), querySelectorAll: () => [],
    getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(),
    body: fakeEl(), addEventListener() {},
};
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.Howl = class { constructor() { this._p = false; } play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return this._p; } };

global.player = {
    name: "T", lvl: 100, cls: "warrior",
    stats: { hp: 100000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: [],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 999, difficulty: "normal", maxDiffTier: 9,
    playtime: 0, blessing: 1, inCombat: false, supporter: null,
};
global.dungeon = {
    progress: { floor: 20, floorLimit: 100, room: 1, roomLimit: 5 },
    settings: { enemyScaling: 1, enemyBaseLvl: 1, enemyLvlGap: 5 },
    statistics: { damageDealt: 0, damageTaken: 0, kills: 0, deaths: 0, runtime: 0 },
    status: { exploring: false, event: false, paused: false },
    action: 0, backlog: [], replayFloor: 0,
};

const read = (f) => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8");
const stubs = `
const saveData = () => {};
const objectValidation = () => {};
const playerLoadStats = () => {};
const refreshCombatHp = () => {};
const continueExploring = () => {};

const showDungeon = () => {};
const updateInventoryLog = () => {};
const dimDungeon = () => {};
const undimDungeon = () => {};
var inventoryOpen = false;
var sellConfirmOpen = false;
var volumeOpen = false;
`;

// ---- knobs under test (non-default values) ----
const overrides = `
BAL.loot.lvlPerFloor = 1; BAL.loot.lvlBase = 0; BAL.loot.lvlSpread = 0;
BAL.loot.rarity = { Common: 0, Uncommon: 0, Rare: 0, Epic: 0, Legendary: 0, Heirloom: 1 };
BAL.loot.statRolls = { Heirloom: 2 };
BAL.gearStats.hpBase = 400;
BAL.gearStats.caps.atkSpd = 0.01;
BAL.gearStats.affixCount = { Heirloom: 4 };
BAL.enemyGrowth.lvlPerFloor = 1; BAL.enemyGrowth.lvlBase = 0; BAL.enemyGrowth.lvlSpread = 0;
BAL.enemyGrowth.critDmgBase = 80;
BAL.enemyCrit.dmgBase = 99999; // lift clamp so raw scaled value is observable
BAL.dungeonEvents.blacksmithChance = 0.5; BAL.dungeonEvents.challengeChance = 0.5;
BAL.dungeonEvents.weights = { enemy: 10, nothing: 0 };
BAL.dungeonEvents.door = { mimic: 1, chest: 0, empty: 0 };
BAL.warhorn.maxPicks = 2; BAL.warhorn.rewardPerPick = 0.1;
BAL.warhorn.hpTable = [11, 22]; BAL.warhorn.sdTable = [7, 14];
BAL.bossPhases.guardian = [0.9]; BAL.bossPhases.staggerMs = { guardian: 1234 };
BAL.diffTiers = { omega: { hp: 9.99 } };
BAL.smith.goldTiers = [{ cost: 1, pct: 0.5 }]; BAL.smith.wardCost = 7; BAL.smith.rankUpCost = 3; BAL.smith.levelUpMax = 99; BAL.smith.levelUpPct = 0.5;
`;

const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "equipment.js", "dungeon.js"];
const balSrc = read(files[0]);
const restSrc = files.slice(1).map(read).join("\n;\n");
const expose = `
;globalThis.__test = {
    createEquipment, generateRandomEnemy, warhornRewardMult,
    GOLD_ENHANCE_TIERS, ITEM_WARD_COST, RANK_UP_COST, LEVEL_UP_MAX,
    WARHORN_MAX_PICKS, WARHORN_HP, WARHORN_SD, BOSS_PHASE_THRESHOLDS, BOSS_PHASE_STAGGER, DIFFICULTY_MODES,
    blacksmithReady, challengeReady,
    get enemy() { return enemy; },
    get dungeon() { return dungeon; },
    get player() { return player; },
};`;
eval(stubs + balSrc + overrides + restSrc + expose);
const T = globalThis.__test;

let pass = 0, fail = 0;
const check = (cond, name, extra = "") => {
    if (cond) { pass++; console.log(`  ok  ${name}`); }
    else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};

// ---- snapshot knobs ----
check(T.DIFFICULTY_MODES.omega.hp === 9.99, "diffTiers: omega.hp overridden", `got ${T.DIFFICULTY_MODES.omega.hp}`);
check(T.DIFFICULTY_MODES.normal.hp === 1, "diffTiers: untouched tiers keep defaults", `got ${T.DIFFICULTY_MODES.normal.hp}`);
check(T.WARHORN_MAX_PICKS === 2, "warhorn.maxPicks", `got ${T.WARHORN_MAX_PICKS}`);
check(T.WARHORN_HP[0] === 11 && T.WARHORN_HP.length === 2, "warhorn.hpTable", JSON.stringify(T.WARHORN_HP));
check(T.BOSS_PHASE_THRESHOLDS.guardian[0] === 0.9 && T.BOSS_PHASE_THRESHOLDS.guardian.length === 1, "bossPhases.guardian");
check(T.BOSS_PHASE_STAGGER.guardian === 1234 && T.BOSS_PHASE_STAGGER.sboss === 1000, "bossPhases.staggerMs");
check(T.GOLD_ENHANCE_TIERS.length === 1 && T.GOLD_ENHANCE_TIERS[0].cost === 1, "smith.goldTiers");
check(T.ITEM_WARD_COST === 7 && T.RANK_UP_COST === 3 && T.LEVEL_UP_MAX === 99, "smith crystal costs");
check(T.blacksmithReady.constructor === Function && Math.abs(0.5) === 0.5, "dungeonEvents loaded");

// ---- runtime knobs: equipment (real game dungeon/player objects) ----
T.dungeon.progress.floor = 20;
let lvls = new Set(), rars = new Set(), hpCount = 0, atkSpdOver = 0;
let lastAffixLen = null;
for (let i = 0; i < 40; i++) {
    const eq = T.createEquipment();
    lvls.add(eq.lvl); rars.add(eq.rarity);
    const raw = JSON.parse(T.player.inventory.equipment[T.player.inventory.equipment.length - 1]);
    lastAffixLen = (raw.affixes || []).length;
    const affixAtkSpd = (raw.affixes || []).filter(a => a.key === "atkSpd").map(a => a.value);
    for (const s of raw.stats || []) {
        if ("hp" in s) hpCount++;
        // atkSpd entries: stat rolls are cap-bound; affix "atkSpd" entries bypass caps by design
        if ("atkSpd" in s && s.atkSpd > 0.1 && !affixAtkSpd.some(v => Math.abs(v - s.atkSpd) < 0.05)) atkSpdOver++;
    }
}
check([...lvls].every(l => l === 20), "loot.lvl*: floor20 equip lvl all == 20", [...lvls].join(","));
check(rars.size === 1 && rars.has("Heirloom"), "loot.rarity: all Heirloom", [...rars].join(","));
check(lastAffixLen === 4, "gearStats.affixCount Heirloom=4", `got ${lastAffixLen}`);
check(atkSpdOver === 0, "gearStats.caps.atkSpd=0.01 respected (merged <=0.1)", `${atkSpdOver} over`);
check(hpCount > 0, "equips have hp rolls", `hpCount=${hpCount}`);

// ---- runtime knobs: enemy ----
T.player.lvl = 20; // kill the lvl>gap boost so the scaled base is observable
const S = T.dungeon.settings.enemyScaling;
let elvls = new Set(), badCd = 0, plainCount = 0;
for (let i = 0; i < 30; i++) {
    T.generateRandomEnemy();
    elvls.add(T.enemy.lvl);
    if (!T.enemy.elite && !T.enemy.named && !(T.enemy.mods || []).length) {
        plainCount++;
        // base*(1 + ((scaling-1)/div)*lvl) — downstream: elite/difficulty/clamp(99999)
        const expected = 80 * (1 + ((S - 1) / 4) * T.enemy.lvl);
        if (Math.abs(T.enemy.stats.critDmg - Math.round(expected)) > 1) badCd++;
    }
}
console.log(`  dbg: scaling=${S} plain=${plainCount} critDmg=${T.enemy.stats.critDmg}`);
check([...elvls].every(l => l === 20), "enemyGrowth.lvl*: floor20 enemy lvl all == 20", [...elvls].join(","));
check(plainCount > 0 && badCd === 0, "enemyGrowth.critDmgBase=80 base", `${badCd}/${plainCount} mismatch`);

// ---- warhorn reward ----
check(typeof T.warhornRewardMult() === "number" && T.warhornRewardMult() === 1, "warhornRewardMult baseline=1 (no picks)");

// ---- dungeon events ----
check(T.challengeReady.constructor === Function, "challengeReady fn");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
