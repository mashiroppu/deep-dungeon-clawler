// Progression persistence test: full script chain (incl. main/equipment) under
// DOM/localStorage stubs. Covers regressions in run-meta persistence:
//   1. title-screen saveData must not wipe clearedTiers/clearedFloors
//   2. curse (enemyScaling) clamps to the band baseline, warhorn resets per band
//   3. blacksmith crystal level-up: cost escalation, cap, gain clamp, no per-visit limit
//   4. roomLimit is adopted from the balance config, not the save
// Run: node test_progression.js   (also part of `npm test`)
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
        onclick: null, focus() {}, setSelectionRange() {}, select() {},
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
    hidden: false,
};
global.localStorage = {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
};
// Cloud-only save model: game-state keys live in __gameSnapshot (the cloud
// payload); localStorage keeps settings/credentials only. Mirror the three
// game keys so existing seeds/assertions stay unchanged.
global.__gameSnapshot = { playerData: null, dungeonData: null, enemyData: null };
const __gameKeys = ["playerData", "dungeonData", "enemyData"];
const _lsGet = global.localStorage.getItem.bind(global.localStorage);
const _lsSet = global.localStorage.setItem.bind(global.localStorage);
const _lsRemove = global.localStorage.removeItem.bind(global.localStorage);
global.localStorage.getItem = (k) => __gameKeys.includes(k) ? (__gameSnapshot[k] ?? null) : _lsGet(k);
global.localStorage.setItem = (k, v) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = String(v); else _lsSet(k, v); };
global.localStorage.removeItem = (k) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = null; else _lsRemove(k); };
global.window = global;
global.__cloudDisabled = true; // cloud_save.js loads but must never hit the network
global.addEventListener = () => {};
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.navigator = { clipboard: { writeText: async () => {} } };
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
global.Howler = { volume() {} };

const cleared = {};
for (let f = 1; f <= 20; f++) cleared[f] = true;
const seedPlayer = () => ({
    name: "Repro", lvl: 50, cls: "warrior", difficulty: "normal",
    stats: { hp: 5000, hpMax: 5000, atk: 500, def: 200, atkSpd: 1.2, vamp: 0, critRate: 10, critDmg: 60, dodge: 0, pen: 0 },
    baseStats: { hp: 5000, atk: 500, def: 200, atkSpd: 1.2, vamp: 0, critRate: 10, critDmg: 60, dodge: 0, pen: 0 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 0, dodge: 0 },
    equippedStats: {},
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    inventory: { consumables: [], equipment: [] }, wardedItems: [], equipped: [],
    gold: 1000, crystals: 500, playtime: 0, kills: 0, deaths: 1, skills: [], ngPlus: 0,
    inCombat: false, abilityRanks: {}, blessing: 1, combatBuffs: [],
});
const seedDungeon = () => ({
    progress: { floor: 1, room: 1, floorLimit: 200, roomLimit: 5 },
    clearedFloors: JSON.parse(JSON.stringify(cleared)),
    clearedTiers: { 0: true },
    replayFloor: 0,
    warhorn: { hp: 0, atk: 0, def: 0 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.0 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 0, runtime: 0, items: 0, goldEarned: 0, damageTaken: 0 },
    backlog: [], action: 0, curseBand: 0,
});

const loadGame = () => {
    const files = ["balance.js", "balance_override.js", "i18n.js", "cloud_save.js", "utility.js", "elements.js", "music.js", "player.js", "equipment_icons.js", "equipment.js", "classes.js", "supporter.js", "combat.js", "dungeon.js", "enemy.js", "transfer.js", "main.js"];
    let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");
    src += `
;hydratePlayer(); hydrateDungeon(); // boot-order hydration (was eval-time via localStorage)
globalThis.__test = {
    initialDungeonLoad, loadDungeonProgress, progressReset, objectValidation,
    maxDiffTier, levelUpItem, lvUpCost, saveData, claimDailyLoginBonus, showLoginBonusModal,
    hydratePlayer, hydrateDungeon, transferSecret, updateTransferBadge,
    createEquipment, AFFIXES, crystalEligibleLineIdx, crystalPickCount,
    rollRoomKillReq, resetRoomKillQuota, incrementRoom, dungeonEvent, hpValidation,
    updateSellSelectedLabel, sellSelectedUids, tagCharLimit, playerExpGain,
    setAutoExplore, autoTick, showDungeonSettingsModal, buyAutoPlan, autoPlans,
    generateRandomEnemy, DIFFICULTY_TIERS,
    get autoExplore() { return autoExplore; },
    get autoChoice() { return autoChoice; }, set autoChoice(v) { autoChoice = v; },
    get sellSelectMode() { return sellSelectMode; }, set sellSelectMode(v) { sellSelectMode = v; },
    set enemy(v) { enemy = v; }, get enemy() { return enemy; }, set enemyDead(v) { enemyDead = v; },
    set endCombatAction(v) { endCombatAction = v; }, set playerDead(v) { playerDead = v; },
    get dungeon() { return dungeon; },
    get player() { return player; },
    stopTimers() { if (dungeonTimer) clearInterval(dungeonTimer); if (playTimer) clearInterval(playTimer); },
    setVolume,
};
`;
    eval(src);
    globalThis.__test.setVolume();
    return globalThis.__test;
};

let passed = 0;
const ok = (cond, name) => {
    if (!cond) throw new Error(`FAIL: ${name}`);
    passed++;
    console.log(`  ok - ${name}`);
};

// ---------- Test 1: title-screen saveData must not wipe dungeon meta ----------
console.log("Test 1: save-wipe regression (hydration)");
localStorage.setItem("playerData", JSON.stringify(seedPlayer()));
localStorage.setItem("dungeonData", JSON.stringify(seedDungeon()));
let T = loadGame();
ok(T.dungeon.clearedTiers && T.dungeon.clearedTiers[0] === true, "dungeon hydrated at script load (clearedTiers present before enterDungeon)");
ok(Object.keys(T.dungeon.clearedFloors || {}).length === 20, `clearedFloors hydrated (got ${Object.keys(T.dungeon.clearedFloors || {}).length})`);
T.objectValidation(); // the allocation-confirm path used to wipe the save here
const afterSave = JSON.parse(localStorage.getItem("dungeonData"));
ok(afterSave.clearedTiers && afterSave.clearedTiers[0] === true, "clearedTiers survives objectValidation saveData");
ok(Object.keys(afterSave.clearedFloors || {}).length === 20, "clearedFloors survives objectValidation saveData");
ok(T.player.maxDiffTier === 1, `difficulty unlock persisted to player (got ${T.player.maxDiffTier})`);
T.stopTimers();

// ---------- Test 1b: orphaned dungeon progress must not carry into a new character ----------
// player.js drops corrupt playerData; a fresh character then starts over — the
// hydration must not adopt the orphaned dungeonData in that case.
console.log("Test 1b: orphan dungeon hydration guard");
localStorage.removeItem("playerData");
localStorage.setItem("dungeonData", JSON.stringify(seedDungeon()));
const T2 = loadGame();
ok(!T2.dungeon.clearedTiers || !T2.dungeon.clearedTiers[0], "orphan dungeon not hydrated without a player");
ok(Object.keys(T2.dungeon.clearedFloors || {}).length === 0, "orphan clearedFloors not hydrated");
T2.stopTimers();
// restore the player-bearing save for the remaining tests on the first context
localStorage.setItem("playerData", JSON.stringify(seedPlayer()));

// ---------- Test 2: curse clamps to band baseline ----------
console.log("Test 2: curse clamp");
const legacy = seedDungeon();
legacy.progress.floor = 5;
legacy.settings.enemyScaling = 1.5; // legacy totem remnant — no longer earnable
delete legacy.curseBand;
localStorage.setItem("dungeonData", JSON.stringify(legacy));
// re-eval fresh so hydration picks up the doctored save — simplest: reload scripts in a fresh context is
// not trivial in one process, so call initialDungeonLoad which re-reads the save
T.initialDungeonLoad();
T.stopTimers();
ok(T.dungeon.settings.enemyScaling === 1.0, `legacy curse clamped to baseline (got ${T.dungeon.settings.enemyScaling})`);
// mid-band manipulation must also clamp on the next progress load
T.dungeon.settings.enemyScaling = 1.9;
T.loadDungeonProgress();
ok(T.dungeon.settings.enemyScaling === 1.0, `mid-band curse clamped (got ${T.dungeon.settings.enemyScaling})`);
// band change still wipes the warhorn
T.dungeon.warhorn = { hp: 3, atk: 2, def: 1 };
T.dungeon.progress.floor = 21; // tier 0 -> 1
T.loadDungeonProgress();
ok(JSON.stringify(T.dungeon.warhorn) === JSON.stringify({ hp: 0, atk: 0, def: 0 }), "warhorn wiped on band change");
ok(T.dungeon.settings.enemyScaling === 1.0, `band scaling correct (got ${T.dungeon.settings.enemyScaling})`);

// ---------- Test 3: blacksmith crystal enhancement (random line boost) ----------
// New system: each purchase picks up to N random lines (N by rarity) from all
// lines EXCEPT special/super affixes and boosts them by +20%. Item levels no
// longer rise; lvUps only counts purchases for cost/cap.
console.log("Test 3: blacksmith crystal enhancement");
T.player.crystals = 500;
// Rare item: base atk + normal hp affix + SPECIAL poison affix (poison must be ineligible)
const mkRareItem = () => JSON.stringify({
    category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Rare",
    lvl: 100, tier: 1, value: 1000,
    stats: [{ atk: 100 }, { hp: 200 }, { poison: 10 }],
    affixes: [{ key: "hp", value: 200 }, { key: "poison", value: 10 }],
    uid: "test_rare",
});
T.player.inventory.equipment = [mkRareItem()];
// pool correctness: base + normal affix eligible, special excluded
{
    const poolTest = JSON.parse(mkRareItem());
    const pool = T.crystalEligibleLineIdx(poolTest);
    ok(pool.length === 2 && pool.includes(0) && pool.includes(1), `pool is base+normal only, special excluded (got ${JSON.stringify(pool)})`);
}
// rarity pick counts mirror the design table
ok(T.crystalPickCount("Common") === 1 && T.crystalPickCount("Uncommon") === 1 && T.crystalPickCount("Rare") === 1, "C/U/R pick 1 line");
ok(T.crystalPickCount("Epic") === 2 && T.crystalPickCount("Legendary") === 3 && T.crystalPickCount("Heirloom") === 4, "E/L/H pick 2/3/4 lines");
// deterministic randomness: rand 0 -> first pool line (base atk)
const realRandom = Math.random;
try {
    Math.random = () => 0;
    ok(T.levelUpItem("inv", 0) === true, "first enhancement succeeds");
    let it = JSON.parse(T.player.inventory.equipment[0]);
    ok(it.stats[0].atk === 120, `base atk 100 -> 120 (+20%) (got ${it.stats[0].atk})`);
    ok(it.stats[1].hp === 200, `hp untouched on this pick (got ${it.stats[1].hp})`);
    ok(it.stats[2].poison === 10, `special poison NEVER boosted (got ${it.stats[2].poison})`);
    ok(it.lvl === 100, `item level does NOT rise anymore (got ${it.lvl})`);
    ok(T.player.crystals === 490, `first cost is 10 (got ${500 - T.player.crystals})`);
    // rand near 1 -> second pool line (hp affix)
    Math.random = () => 0.999;
    ok(T.levelUpItem("inv", 0) === true, "second enhancement succeeds");
    it = JSON.parse(T.player.inventory.equipment[0]);
    ok(it.stats[1].hp === 240, `hp affix 200 -> 240 (+20%) (got ${it.stats[1].hp})`);
    ok(T.player.crystals === 475, `second cost is 15 (total 25, got ${500 - T.player.crystals})`);
} finally { Math.random = realRandom; }
// escalating cost sequence sanity: 10/15/20/25/30 per item
ok(T.lvUpCost({ lvUps: 0 }) === 10 && T.lvUpCost({ lvUps: 4 }) === 30, "cost sequence 10..30");
// cap: 5 enhancements then MAX — item already has 2, burn 3 more
for (let i = 0; i < 3; i++) T.levelUpItem("inv", 0);
let it = JSON.parse(T.player.inventory.equipment[0]);
ok((it.lvUps || 0) === 5, `lvUps counter at 5 (got ${it.lvUps})`);
const crystalsBefore = T.player.crystals;
ok(T.levelUpItem("inv", 0) === false, "6th enhancement denied (cap 5)");
ok(T.player.crystals === crystalsBefore, "denied enhancement costs nothing");
// Heirloom: 4 distinct lines boosted in ONE purchase
T.player.inventory.equipment[1] = JSON.stringify({
    category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Heirloom",
    lvl: 100, tier: 1, value: 1000,
    stats: [{ atk: 100 }, { hp: 100 }, { def: 100 }, { critRate: 5 }, { poison: 10 }],
    affixes: [{ key: "hp", value: 100 }, { key: "def", value: 100 }, { key: "critRate", value: 5 }, { key: "poison", value: 10 }],
    uid: "test_heirloom",
});
{
    const before = T.player.crystals;
    ok(T.levelUpItem("inv", 1) === true, "heirloom enhancement succeeds");
    it = JSON.parse(T.player.inventory.equipment[1]);
    ok(it.stats[0].atk === 120 && it.stats[1].hp === 120 && it.stats[2].def === 120, `heirloom boosts 4 lines at once — all flats +20% (got atk=${it.stats[0].atk} hp=${it.stats[1].hp} def=${it.stats[2].def})`);
    ok(Math.abs(it.stats[3].critRate - 6) < 1e-9, `pct stat 5 -> 6 (+20%, 2-decimal) (got ${it.stats[3].critRate})`);
    ok(it.stats[4].poison === 10, `special poison excluded even on heirloom (got ${it.stats[4].poison})`);
    ok(before - T.player.crystals === 10, `single purchase cost despite multi-line boost (got ${before - T.player.crystals})`);
}
// small flat values still grow (1-decimal rounding)
T.player.inventory.equipment[2] = JSON.stringify({
    category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Common",
    lvl: 5, tier: 1, value: 10, stats: [{ atk: 1 }], affixes: [], uid: "test_small",
});
T.levelUpItem("inv", 2);
it = JSON.parse(T.player.inventory.equipment[2]);
ok(it.stats[0].atk === 1.2, `tiny flat 1 -> 1.2 still grows (got ${it.stats[0].atk})`);
// Common with zero affixes is still enhanceable via its base line (pool non-empty)
ok(T.crystalEligibleLineIdx(JSON.parse(T.player.inventory.equipment[2])).length === 1, "common base line eligible");
// C.DMG is a normal stat — boosts like any other line now (no band re-clamp),
// including past the 5-25 roll band (spec: enhancement exceeds drop caps)
T.player.inventory.equipment[3] = JSON.stringify({
    category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Rare",
    lvl: 100, tier: 1, value: 1000, stats: [{ critDmg: 25 }], affixes: [], uid: "test_cdmg",
});
T.levelUpItem("inv", 3);
it = JSON.parse(T.player.inventory.equipment[3]);
ok(it.stats[0].critDmg === 30, `C.DMG 25 -> 30 boosts BEYOND the roll band (got ${it.stats[0].critDmg})`);
// randomized soak: across many uncontrolled-RNG purchases, special/super lines must NEVER move
{
    const soak = () => JSON.stringify({
        category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Heirloom",
        lvl: 100, tier: 1, value: 1000,
        stats: [{ atk: 100 }, { hp: 100 }, { poison: 10 }, { saDmgUp: 15 }, { def: 100 }],
        affixes: [{ key: "hp", value: 100 }, { key: "poison", value: 10 }, { key: "saDmgUp", value: 15 }, { key: "def", value: 100 }],
        uid: "test_soak",
    });
    T.player.inventory.equipment[4] = soak();
    T.player.crystals = 99999;
    for (let i = 0; i < 5; i++) T.levelUpItem("inv", 4); // unstubbed RNG — hits every line eventually
    it = JSON.parse(T.player.inventory.equipment[4]);
    ok(it.stats[2].poison === 10, `soak: special poison never moved over 5 random purchases (got ${it.stats[2].poison})`);
    ok(it.stats[3].saDmgUp === 15, `soak: super saDmgUp never moved over 5 random purchases (got ${it.stats[3].saDmgUp})`);
    const moved = (it.stats[0].atk !== 100) || (it.stats[1].hp !== 100) || (it.stats[4].def !== 100);
    ok(moved, "soak: eligible lines DID move (sanity that purchases happened)");
}
// SUPER affix lines are ineligible too
{
    const sup = {
        rarity: "Legendary", stats: [{ atk: 50 }, { saDmgUp: 15 }, { hp: 80 }],
        affixes: [{ key: "saDmgUp", value: 15 }, { key: "hp", value: 80 }],
    };
    const pool = T.crystalEligibleLineIdx(sup);
    ok(pool.length === 2 && pool.includes(0) && pool.includes(2), `super affix line excluded from pool (got ${JSON.stringify(pool)})`);
}
// fused-imported lines (middle zone) stay eligible — they are normal stats
{
    const fused = {
        rarity: "Epic", fusedStats: 1,
        stats: [{ atk: 50 }, { vamp: 3 }, { poison: 10 }],
        affixes: [{ key: "poison", value: 10 }],
    };
    const pool = T.crystalEligibleLineIdx(fused);
    ok(pool.length === 2 && pool.includes(0) && pool.includes(1), `fused-imported normal line eligible (got ${JSON.stringify(pool)})`);
}

// ---------- Test 4: roomLimit adopted from config ----------
console.log("Test 4: roomLimit config adoption");
const rl = seedDungeon();
rl.progress.roomLimit = 5; // stale saved value from before the config change
localStorage.setItem("dungeonData", JSON.stringify(rl));
T.initialDungeonLoad();
T.stopTimers();
ok(T.dungeon.progress.roomLimit === 10, `roomLimit follows config (got ${T.dungeon.progress.roomLimit})`);
ok(T.dungeon.progress.room >= 1 && T.dungeon.progress.room <= T.dungeon.progress.roomLimit, "room stays in range");

// ---------- Test 5: equipment C.DMG generation stays in the 5-25 band ----------
console.log("Test 5: equipment C.DMG roll band");
T.player.inventory.equipment = [];
let _seed = 123456789;
const _origRandom = Math.random;
Math.random = () => {
    _seed = (_seed * 1664525 + 1013904223) >>> 0;
    return _seed / 4294967296;
};
try {
    for (let i = 0; i < 300; i++) T.createEquipment();
} finally {
    Math.random = _origRandom;
}
const generated = T.player.inventory.equipment.map(s => JSON.parse(s));
const baseCdmg = [];
const affixCdmg = [];
for (const item of generated) {
    const baseCount = item.stats.length - (item.affixes || []).length;
    for (let i = 0; i < baseCount; i++) {
        if (Number.isFinite(item.stats[i].critDmg)) baseCdmg.push(item.stats[i].critDmg);
    }
    for (const a of item.affixes || []) {
        if (a.key === "critDmg") affixCdmg.push(a.value);
    }
}
ok(baseCdmg.length > 0, "generated at least one base C.DMG roll");
ok(baseCdmg.every(v => v >= 5 && v <= 25), `base C.DMG values in 5-25 (min ${Math.min(...baseCdmg)}, max ${Math.max(...baseCdmg)})`);
ok(affixCdmg.every(v => v >= 5 && v <= 25), `affix C.DMG values in 5-25 (n=${affixCdmg.length})`);
const cdAffixDef = T.AFFIXES.find(a => a.key === "critDmg");
ok(cdAffixDef.min === 5 && cdAffixDef.max === 25 && cdAffixDef.hiMin == null, "critDmg affix config is a single 5-25 band");

// ---------- Test 6: daily login bonus ----------
console.log("Test 6: daily login bonus");
T.player.crystals = 0;
T.player.loginBonus = { lastClaim: null, streak: 0 };
let reward = T.claimDailyLoginBonus(new Date(2026, 0, 1));
ok(reward.claimed && reward.amount === 50 && reward.streak === 1, `first daily claim is +50 streak1 (got ${reward.amount}/${reward.streak})`);
reward = T.claimDailyLoginBonus(new Date(2026, 0, 1));
ok(!reward.claimed && reward.alreadyClaimed && T.player.crystals === 50, "same-day repeat does not pay twice");
for (let d = 2; d <= 7; d++) reward = T.claimDailyLoginBonus(new Date(2026, 0, d));
ok(reward.amount === 150 && reward.streak === 7 && reward.bonus === 100, `7-day milestone pays 50+100 once (got ${reward.amount})`);
ok(T.player.crystals === 450, `day-7 total crystals correct (got ${T.player.crystals})`);
reward = T.claimDailyLoginBonus(new Date(2026, 0, 8));
ok(reward.amount === 50 && reward.bonus === 0 && reward.streak === 8, `continued day-8 streak has no repeated milestone bonus (got ${reward.amount})`);
reward = T.claimDailyLoginBonus(new Date(2026, 0, 10)); // Jan 9 missing
ok(reward.streak === 1 && reward.amount === 50, `missed day resets streak to 1 (got ${reward.streak})`);
for (let d = 11; d <= 16; d++) reward = T.claimDailyLoginBonus(new Date(2026, 0, d));
ok(reward.streak === 7 && reward.bonus === 100, "milestone can be earned again after a reset/rebuilt streak");
// Stamp-card modal renders the claim state (Howls already stub-inited by loadGame)
T.showLoginBonusModal(reward); // streak 7 milestone claim
const lb = document.querySelector("#defaultModal");
ok(lb.innerHTML.includes('id="login-bonus-tab"'), "stamp modal renders");
ok((lb.innerHTML.match(/lb-cell/g) || []).length === 7, `stamp card has 7 cells (got ${(lb.innerHTML.match(/lb-cell/g) || []).length})`);
ok(lb.innerHTML.includes("lb-today") && lb.innerHTML.includes("fa-gift") && lb.innerHTML.includes("lb-tag"), "day-7 cell is today+gift tagged");
ok(lb.innerHTML.includes("lb-done"), "earlier days render stamped");
// streak 8 (past milestone): card renders fully stamped — no fake pending gift
T.showLoginBonusModal({ claimed: true, streak: 8, amount: 50, daily: 50, bonus: 0, streakDays: 7, milestoneBonus: 100 });
ok(!lb.innerHTML.includes("lb-today") && !lb.innerHTML.includes("lb-future"), "post-milestone card shows all stamped (no misleading pending gift)");
ok(lb.innerHTML.includes("login") || lb.innerHTML.includes("legacy-hint"), "post-milestone hint shows daily line");

// ---------- Test 7: room kill quota (door gate) ----------
console.log("Test 7: room kill quota");
// weighted roll distribution: only 3/4/5 at ~30/50/20 (seeded RNG like Test 5)
_seed = 987654321;
Math.random = () => { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; };
const reqCounts = {};
try { for (let i = 0; i < 900; i++) { const r = T.rollRoomKillReq(); reqCounts[r] = (reqCounts[r] || 0) + 1; } } finally { Math.random = _origRandom; }
ok(Object.keys(reqCounts).every(k => ["3", "4", "5"].includes(k)), `quota values only 3/4/5 (got ${JSON.stringify(reqCounts)})`);
ok(Math.abs((reqCounts[3] || 0) / 900 - 0.3) < 0.07 && Math.abs((reqCounts[4] || 0) / 900 - 0.5) < 0.07 && Math.abs((reqCounts[5] || 0) / 900 - 0.2) < 0.07, `quota distribution ~30/50/20 (got ${JSON.stringify(reqCounts)})`);
// incrementRoom resets the counter and re-rolls for the new room
T.dungeon.progress.room = 3; T.dungeon.progress.roomKills = 5; T.dungeon.progress.roomKillReq = 5;
T.incrementRoom();
ok(T.dungeon.progress.room === 4 && T.dungeon.progress.roomKills === 0 && [3, 4, 5].includes(T.dungeon.progress.roomKillReq), `room advance resets quota (room ${T.dungeon.progress.room}, req ${T.dungeon.progress.roomKillReq})`);
// the boss room (roomLimit) is exempt
T.dungeon.progress.room = T.dungeon.progress.roomLimit - 1;
T.incrementRoom();
ok(T.dungeon.progress.room === T.dungeon.progress.roomLimit && T.dungeon.progress.roomKillReq === 0, `boss room exempt (room ${T.dungeon.progress.room}, req ${T.dungeon.progress.roomKillReq})`);
ok(!elements.get("#roomCount").innerHTML.includes("("), `boss room header hides quota (got "${elements.get("#roomCount").innerHTML}")`);
// floor wrap re-rolls for room 1 of the next floor
T.incrementRoom();
ok(T.dungeon.progress.room === 1 && [3, 4, 5].includes(T.dungeon.progress.roomKillReq), `wrap to room 1 rolls fresh quota (floor ${T.dungeon.progress.floor}, req ${T.dungeon.progress.roomKillReq})`);
ok(elements.get("#roomCount").innerHTML.includes("("), `room 1 header shows fresh quota (got "${elements.get("#roomCount").innerHTML}")`);
// the door event is gated on the quota: unmet -> never appears, met -> forced
BAL.dungeonEvents.blacksmithChance = 0; BAL.dungeonEvents.challengeChance = 0;
T.dungeon.status.exploring = true; T.dungeon.status.event = false;
T.dungeon.progress.roomKillReq = 5; T.dungeon.progress.roomKills = 0; T.dungeon.action = 6;
T.dungeon.backlog.length = 0;
for (let i = 0; i < 40; i++) { T.dungeonEvent(); T.dungeon.status.event = false; }
ok(!T.dungeon.backlog.some(m => /扉|door/i.test(m)), "door never appears while quota unmet");
T.dungeon.progress.roomKills = 5; T.dungeon.action = 6;
T.dungeonEvent();
ok(T.dungeon.backlog.slice(-3).some(m => /扉|door/i.test(m)), "door appears immediately once quota met");
BAL.dungeonEvents.blacksmithChance = 0.03; BAL.dungeonEvents.challengeChance = 0.01;
T.dungeon.status.exploring = false;
// old saves without the fields get a fresh quota on load
const noQuota = seedDungeon();
delete noQuota.progress.roomKills; delete noQuota.progress.roomKillReq;
noQuota.progress.room = 3;
localStorage.setItem("dungeonData", JSON.stringify(noQuota));
T.initialDungeonLoad(); T.stopTimers();
ok(T.dungeon.progress.roomKillReq >= 1 && T.dungeon.progress.roomKillReq <= 99 && T.dungeon.progress.roomKills === 0, `old save gets fresh quota (req ${T.dungeon.progress.roomKillReq})`);
// a save parked on the boss room is forced to req 0
const bossSave = seedDungeon();
bossSave.progress.room = 10; bossSave.progress.roomKillReq = 9; bossSave.progress.roomKills = 9;
localStorage.setItem("dungeonData", JSON.stringify(bossSave));
T.initialDungeonLoad(); T.stopTimers();
ok(T.dungeon.progress.roomKillReq === 0, `boss-room save req forced 0 (got ${T.dungeon.progress.roomKillReq})`);
// progressReset (death/new run) starts room 1 with a rolled quota
T.progressReset();
ok(T.dungeon.progress.room === 1 && T.dungeon.progress.roomKills === 0 && [3, 4, 5].includes(T.dungeon.progress.roomKillReq), `progressReset rolls fresh quota (req ${T.dungeon.progress.roomKillReq})`);
// floor-cap guardians don't feed the next room's quota; room enemies do
T.dungeon.progress.room = 2; T.dungeon.progress.roomKills = 0; T.dungeon.progress.roomKillReq = 3;
const mkDead = (name, bossKind) => ({ name, bossKind, stageBoss: false, named: false, mods: [], stats: { hp: 0, hpMax: 100, atk: 0, def: 0, atkSpd: 1, vamp: 0 }, rewards: { exp: 10, gold: 10, drop: false }, crystalDrop: false, challengeSkip: 0 });
T.enemyDead = false; T.player.inCombat = true;
T.enemy = mkDead("Floor Guardian", "guardian");
T.hpValidation();
ok(T.dungeon.progress.roomKills === 0, `guardian kill does not feed next room quota (got ${T.dungeon.progress.roomKills})`);
T.enemyDead = false;
T.enemy = mkDead("Slime", null);
T.hpValidation();
ok(T.dungeon.progress.roomKills === 1, `trash kill counts toward quota (got ${T.dungeon.progress.roomKills})`);

// Challenge skip is a BATTLE budget carried across rooms' kill quotas —
// deterministic quota 3 via patched weights. The victory itself already fed +1.
const _origKillReqW = BAL.dungeonEvents.killReq;
BAL.dungeonEvents.killReq = { 3: 100 };
T.dungeon.progress.roomLimit = 10;
T.dungeon.progress.room = 2; T.dungeon.progress.roomKills = 1; T.dungeon.progress.roomKillReq = 3;
T.enemyDead = false; T.player.inCombat = true;
const chalA = mkDead("Challenger", null); chalA.challengeSkip = 10;
T.enemy = chalA;
T.hpValidation();
// victory +1 (kills 2/3) then budget 10: 1 finishes room 2, 3+3 clear rooms 3-4, 3 fill room 5 exactly
ok(T.dungeon.progress.room === 5 && T.dungeon.progress.roomKills === 3, `challenge skip carries 10 battles across rooms (room ${T.dungeon.progress.room}, kills ${T.dungeon.progress.roomKills})`);
// Exact-fill edge: budget empties exactly on quota — stay in place, the door is the player's
T.dungeon.progress.room = 2; T.dungeon.progress.roomKills = 0; T.dungeon.progress.roomKillReq = 3;
T.enemyDead = false; T.player.inCombat = true;
const chalB = mkDead("Challenger", null); chalB.challengeSkip = 2;
T.enemy = chalB;
T.hpValidation();
ok(T.dungeon.progress.room === 2 && T.dungeon.progress.roomKills === 3, `exact-fill skip leaves full quota behind (room ${T.dungeon.progress.room}, kills ${T.dungeon.progress.roomKills})`);
// Boss-room clamp: leftover budget never auto-crosses into the boss room
T.dungeon.progress.room = 9; T.dungeon.progress.roomKills = 0; T.dungeon.progress.roomKillReq = 3;
T.enemyDead = false; T.player.inCombat = true;
const chalC = mkDead("Challenger", null); chalC.challengeSkip = 10;
T.enemy = chalC;
T.hpValidation();
ok(T.dungeon.progress.room === 9 && T.dungeon.progress.roomKills === 3, `skip halts at the boss-room door (room ${T.dungeon.progress.room}, kills ${T.dungeon.progress.roomKills})`);
BAL.dungeonEvents.killReq = _origKillReqW;
T.dungeon.progress.room = 1; T.dungeon.progress.roomKills = 0; T.dungeon.progress.roomKillReq = 3;

// ---------- Test 8: transfer secret separation + inbox badge ----------
console.log("Test 8: transfer secret separation + inbox badge");
// Legacy saves carried the transfer secret inside playerData (→ the cloud
// payload). It must migrate to the obfuscated credential key on first read.
T.player.transfer = { id: "tester", secret: "legacy-secret-1234", registered: true };
ok(T.transferSecret() === "legacy-secret-1234", "transferSecret reads migrated secret");
ok(!("secret" in T.player.transfer), "secret removed from player payload (won't reach cloud)");
ok(localStorage.getItem("_kc2"), "secret persisted under obfuscated credential key");
// Round-trip: a hydrated player without the field still authenticates
T.player.transfer = { id: "tester", registered: true };
ok(T.transferSecret() === "legacy-secret-1234", "secret restored from credential store");
// Badge mirrors the polled unclaimed count (visibility-toggled, no layout shift)
const badge = document.querySelector("#tr-badge");
T.updateTransferBadge(3);
ok(badge.textContent === "3" && badge.style.visibility === "visible", `badge shows count 3 (got "${badge.textContent}")`);
T.updateTransferBadge(0);
ok(badge.style.visibility === "hidden" && badge.textContent === "0", "badge hides at count 0");
T.updateTransferBadge(12);
ok(badge.textContent === "9+", `badge caps at 9+ (got "${badge.textContent}")`);

// ---------- Test 9: merged sell button + tag length ----------
console.log("Test 9: merged sell button + tag char limit");
// In select mode the single Sell button becomes the selective-sell button
T.sellSelectMode = true;
T.updateSellSelectedLabel();
ok(elements.get("#sell-all").innerHTML.startsWith("Sell Sel.") && elements.get("#sell-all").innerHTML.includes("sell-sel-info"), `sell-all shows selective label in select mode (got "${elements.get("#sell-all").innerHTML}")`);
// With a selected item the label carries count + gold
T.player.inventory.equipment.push(JSON.stringify({ uid: "u-test", value: 123, rarity: "Common", type: "Weapon", locked: false }));
T.sellSelectedUids.add("u-test");
T.updateSellSelectedLabel();
ok(elements.get("#sell-all").innerHTML.includes("(1)"), `sell-all shows selected count (got "${elements.get("#sell-all").innerHTML}")`);
// Leaving select mode restores the normal Sell label
T.sellSelectMode = false;
T.sellSelectedUids.clear();
T.updateSellSelectedLabel();
ok(elements.get("#sell-all").innerHTML === "Sell", `sell-all restores Sell label (got "${elements.get("#sell-all").innerHTML}")`);
// Tag limit: Japanese/full-width chars cap at 8, ASCII keeps 9
ok(T.tagCharLimit("あいうえおかきくけこ") === 8 && T.tagCharLimit("abcdefghi") === 9, "ja tags cap at 8, ascii at 9");
ok(T.tagCharLimit("abcあ") === 8, "mixed tag containing ja caps at 8");

// ---------- Test 10: auto-explore (billing, event resolution, lv deferral) ----------
console.log("Test 10: auto-explore");
const plan0 = T.autoPlans()[0];
// Activation requires prepaid credit — buy a plan first
T.player.crystals = 100;
T.autoExplore.credit = 0;
ok(T.setAutoExplore(true) === false, "auto refuses to start with 0 credit");
ok(T.buyAutoPlan(0) === true, "plan purchase succeeds");
ok(T.player.crystals === 100 - plan0.cost, `purchase deducts ${plan0.cost} (got ${T.player.crystals})`);
ok(T.autoExplore.credit === plan0.min * 60, `credit = ${plan0.min * 60} (got ${T.autoExplore.credit})`);
ok(T.autoExplore.on === false, "purchase does not auto-start");
ok(T.setAutoExplore(true) === true && T.autoExplore.on === true, "auto turns on with credit");
ok(T.player.crystals === 100 - plan0.cost, "start charges nothing (prepaid)");
// Persisted as a settings key (not in the save payload)
ok(JSON.parse(localStorage.getItem("autoExplore")).on === true, "auto state persisted to settings key");
// Pending decision: auto tick clicks the branch's designated button
T.endCombatAction = null; // leftover claim from earlier combat tests
T.dungeon.status.exploring = true;
T.dungeon.status.paused = false;
T.dungeon.status.event = true;
let autoClicked = 0;
document.querySelector("#choice1").onclick = () => { autoClicked++; T.dungeon.status.event = false; };
T.autoChoice = "#choice1";
T.autoTick();
ok(autoClicked === 1 && T.autoChoice === null, "auto tick resolves pending event via autoChoice");
// Victory claim is auto-clicked too
let claimed = 0;
T.endCombatAction = () => { claimed++; };
T.autoTick();
ok(claimed === 1, "auto tick claims combat victory");
// Meter only runs while actively exploring
T.dungeon.status.exploring = false;
const creditPaused = T.autoExplore.credit;
T.autoTick();
ok(T.autoExplore.credit === creditPaused, "meter pauses when not exploring");
T.dungeon.status.exploring = true;
// Meter persists at 5s granularity so a reload loses seconds, not minutes
T.autoExplore.credit = 6;
T.autoTick(); // -> 5, hits the persist mark
ok(JSON.parse(localStorage.getItem("autoExplore")).credit === 5, "credit persisted at 5s mark");
// Expiry -> auto stops itself (no wallet auto-charge)
T.autoExplore.credit = 1;
const cryBefore2 = T.player.crystals;
T.autoTick();
ok(T.autoExplore.on === false && T.autoExplore.credit === 0 && T.player.crystals === cryBefore2, "paid-time expiry stops auto, crystals untouched");
// Deferred level-up: popup suppressed while auto, batch offered on stop
T.autoExplore.credit = 600;
T.setAutoExplore(true);
T.enemy = { rewards: { exp: 500 } };
const lv0 = T.player.lvl;
T.playerExpGain();
ok(T.player.lvl > lv0 && T.player.exp.lvlGained > 0, "levels accumulate during auto");
ok(document.querySelector("#lvlupPanel").style.display !== "flex", "lvlup popup suppressed during auto");
T.setAutoExplore(false);
ok(document.querySelector("#lvlupPanel").style.display === "flex", "bulk lvlup popup opens when auto stops");
// Regression: stale autoChoice must NOT resolve during combat (status.event
// stays true through the fight — consuming it would open the event gate)
T.autoExplore.credit = 600;
T.setAutoExplore(true);
T.dungeon.status.event = true;
T.autoChoice = "#choice1";
T.player.inCombat = true;
T.autoTick();
ok(T.dungeon.status.event === true, "stale autoChoice not consumed mid-combat");
T.player.inCombat = false;
// Regression: stopping auto with a pending panel abandons it (no soft-lock)
T.dungeon.status.event = true;
T.autoChoice = "#choice1";
T.setAutoExplore(false);
ok(T.dungeon.status.event === false && T.autoChoice === null, "auto-off abandons pending panel");
T.dungeon.status.exploring = false;

// ---------- Gold curve: floor-anchored base, difficulty/warhorn stack on top ----------
{
    const rand = Math.random;
    Math.random = () => 0.5; // variance roll lands exactly on 1.0x
    T.dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
    // Restore a fully-shaped enemy shell — earlier tests swap in bare mocks
    // and generateRandomEnemy writes enemy.image.type
    T.enemy = { name: null, lvl: 1, mods: [], stats: { hp: 100, hpMax: 100, atk: 1, def: 0, atkSpd: 1, vamp: 0, critRate: 0, critDmg: 50 }, image: { name: null, type: null, size: null }, rewards: {}, combatDebuffs: [] };
    const tierReward = (floor) => T.DIFFICULTY_TIERS[Math.min(T.DIFFICULTY_TIERS.length - 1, Math.floor((floor - 1) / 10))].reward;
    const expected = (floor, elite) => Math.round(floor * 100 * (1 + (floor - 1) * 0.1) * tierReward(floor) * (elite ? 2.2 : 1));
    const goldAt = (floor) => {
        T.dungeon.progress.floor = floor;
        T.generateRandomEnemy();
        return { gold: T.enemy.rewards.gold, elite: !!T.enemy.elite };
    };
    try {
        for (const f of [1, 2, 3, 6, 11]) {
            const r = goldAt(f);
            ok(r.gold === expected(f, r.elite), `gold floor ${f} = ${expected(f, r.elite)}${r.elite ? " (elite x2.2)" : ""}`, r.gold);
        }
        // spec anchors at NORMAL tier (reward 1.0): f1=100 f2=220 f3=360 f6=900
        const anchors = { 1: 100, 2: 220, 3: 360, 6: 900 };
        for (const f of [1, 2, 3, 6]) {
            const r = goldAt(f);
            if (!r.elite) ok(r.gold === anchors[f], `spec anchor f${f}=${anchors[f]}`, r.gold);
        }
        // rank premiums: guardian x1.25 / sboss x1.5 on the floor-3 base (360)
        T.dungeon.progress.floor = 3;
        T.generateRandomEnemy("guardian");
        ok(T.enemy.rewards.gold === Math.round(360 * 1.25), "guardian gold x1.25 (450)", T.enemy.rewards.gold);
        T.generateRandomEnemy("sboss");
        ok(T.enemy.rewards.gold === Math.round(360 * 1.5), "sboss gold x1.5 (540)", T.enemy.rewards.gold);
        // floor cap: past floorLimit(100) the base must freeze — f150 == f100
        T.dungeon.progress.floor = 150;
        T.generateRandomEnemy();
        const deep = T.enemy.rewards.gold;
        T.dungeon.progress.floor = 100;
        T.generateRandomEnemy();
        ok(deep === T.enemy.rewards.gold, "gold frozen at floorLimit cap (f150 == f100)", deep + " vs " + T.enemy.rewards.gold);
        // NG+ linear strengthening: hp x(1+0.008n) / atk,def x(1+0.004n) simple interest
        const statsAt = (floor) => {
            T.dungeon.progress.floor = floor;
            T.generateRandomEnemy();
            return { hp: T.enemy.stats.hpMax, atk: T.enemy.stats.atk, def: T.enemy.stats.def };
        };
        const s100 = statsAt(100), s101 = statsAt(101), s110 = statsAt(110), s150 = statsAt(150);
        const ratioOk = (got, want, label) => ok(Math.abs(got / want - 1) < 0.005, label + " (want x" + want.toFixed(3) + ")", got.toFixed(4));
        ratioOk(s101.hp / s100.hp, 1.008, "ng+ n=1 hp exactly x1.008");
        ratioOk(s101.atk / s100.atk, 1.004, "ng+ n=1 atk exactly x1.004");
        ratioOk(s110.hp / s100.hp, 1.08, "ng+ n=10 hp x1.08");
        ratioOk(s110.atk / s100.atk, 1.04, "ng+ n=10 atk linear x1.04");
        ratioOk(s150.hp / s100.hp, 1.4, "ng+ n=50 hp linear x1.4 (compounding would be x1.49 — outside tolerance)");
        const s200 = statsAt(200);
        ratioOk(s200.hp / s100.hp, 1.8, "ng+ n=100 hp linear x1.8 (compounding would be x2.2)");
        ratioOk(s200.atk / s100.atk, 1.4, "ng+ n=100 atk linear x1.4");
    } finally {
        Math.random = rand;
        T.dungeon.progress.floor = 1;
    }
}

console.log(`\nALL PROGRESSION TESTS PASSED (${passed} assertions)`);
process.exit(0);
