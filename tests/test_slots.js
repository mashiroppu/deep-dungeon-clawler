// Parallel-run slots test: full script chain under DOM/localStorage stubs.
// Covers the 同時探索 feature contract:
//   1. run-state snapshot/restore round-trip (run fields travel, combat fields stripped)
//   2. swap semantics — the live run takes the freed slot position
//   3. stash & new — warded gear joins the shared stash BEFORE the snapshot
//   4. slot delete — abandoned run returns its warded gear to the stash
//   5. gates — no slot ops mid-combat / reward pending / at the 5-slot cap
//   6. objectValidation drops malformed slots and truncates to the cap
// Run: node test_slots.js   (part of `npm test`)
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
global.__gameSnapshot = { playerData: null, dungeonData: null, enemyData: null };
const __gameKeys = ["playerData", "dungeonData", "enemyData"];
const _lsGet = global.localStorage.getItem.bind(global.localStorage);
const _lsSet = global.localStorage.setItem.bind(global.localStorage);
const _lsRemove = global.localStorage.removeItem.bind(global.localStorage);
global.localStorage.getItem = (k) => __gameKeys.includes(k) ? (__gameSnapshot[k] ?? null) : _lsGet(k);
global.localStorage.setItem = (k, v) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = String(v); else _lsSet(k, v); };
global.localStorage.removeItem = (k) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = null; else _lsRemove(k); };
global.window = global;
global.__cloudDisabled = true;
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
const seedDungeon = (floor) => ({
    progress: { floor: floor || 1, room: 1, floorLimit: 200, roomLimit: 5, roomKills: 0, roomKillReq: 3 },
    clearedFloors: {},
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
;hydratePlayer(); hydrateDungeon();
globalThis.__test = {
    snapshotRunState, restoreRunState, swapToSlot, stashRunToSlot, deleteRunSlot,
    runSlotBlocked, objectValidation, progressReset, saveData, RUN_SLOT_MAX,
    initialDungeonLoad, applyEquipmentStats, withdrawWardItem,
    get player() { return player; },
    get dungeon() { return dungeon; },
    set playerInCombat(v) { player.inCombat = v; },
    set endCombatAction(v) { endCombatAction = v; },
    get enemyDead() { return enemyDead; }, set enemyDead(v) { enemyDead = v; },
    stopTimers() { if (dungeonTimer) clearInterval(dungeonTimer); if (playTimer) clearInterval(playTimer); },
    setVolume,
};
`;
    eval(src);
    globalThis.__test.setVolume();
    return globalThis.__test;
};

let passed = 0;
const ok = (cond, name, extra) => {
    if (!cond) throw new Error(`FAIL: ${name}${extra !== undefined ? " — got " + extra : ""}`);
    passed++;
    console.log(`  ok - ${name}`);
};

localStorage.setItem("playerData", JSON.stringify(seedPlayer()));
localStorage.setItem("dungeonData", JSON.stringify(seedDungeon(1)));
const T = loadGame();
const P = T.player;
const D = T.dungeon;

// ---------- Test 1: snapshot/restore round-trip ----------
console.log("Test 1: snapshot/restore round-trip");
{
    P.lvl = 42; P.blessing = 3; P.ngPlus = 2; P.skills = ["Iron Will"];
    P.bonusStats = { hp: 10, atk: 20, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 5, dodge: 0, thorns: 7 };
    P.inventory.equipment = [JSON.stringify({ uid: "u1", warded: false, rarity: "Rare" })];
    P.equipped = [{ uid: "eq1", warded: false, rarity: "Epic" }];
    P.inCombat = false; P.supporter = { id: "x" }; P.momentumStacks = 5;
    const snap = T.snapshotRunState();
    // Mutate live state — snapshot must be a deep copy, not a reference
    P.lvl = 99; P.skills.push("Rampager"); P.equipped[0].uid = "MUT";
    ok(snap.lvl === 42, "snapshot is a deep copy (lvl stays 42)", snap.lvl);
    ok(snap.skills.length === 1, "snapshot skills unaffected by later push", snap.skills);
    ok(snap.equipped[0].uid === "eq1", "snapshot equipped unaffected by mutation", snap.equipped[0].uid);

    T.restoreRunState(snap);
    ok(P.lvl === 42, "restore brings lvl back", P.lvl);
    ok(P.bonusStats.atk === 20 && P.bonusStats.nAtk === 5 && P.bonusStats.thorns === 7,
        "restore brings bonusStats (run-scoped level/buff accumulation)", JSON.stringify(P.bonusStats));
    ok(P.blessing === 3 && P.ngPlus === 2, "restore brings blessing/ngPlus", `${P.blessing}/${P.ngPlus}`);
    ok(P.equipped[0].uid === "eq1", "restore brings equipped objects", P.equipped[0].uid);
    ok(P.inventory.equipment.length === 1 && JSON.parse(P.inventory.equipment[0]).uid === "u1",
        "restore brings equipment strings", P.inventory.equipment.length);
    ok(P.inCombat === undefined && P.supporter === undefined && P.momentumStacks === undefined,
        "combat-scoped fields stripped on restore");
}

// ---------- Test 2: swap semantics — live run takes the freed slot ----------
console.log("Test 2: swapToSlot shelves live run into freed slot");
{
    // Reset to a known live run
    T.progressReset();
    P.lvl = 60; P.blessing = 5;
    D.progress.floor = 10; D.statistics.kills = 100;
    P.dungeonSlots = [{
        dungeon: seedDungeon(50),
        player: Object.assign(T.snapshotRunState(), { lvl: 30 }),
        savedAt: 12345,
    }];
    T.swapToSlot(0);
    ok(T.dungeon.progress.floor === 50, "swapped-in dungeon floor restored", T.dungeon.progress.floor);
    ok(P.lvl === 30, "swapped-in player lvl restored", P.lvl);
    ok(P.dungeonSlots.length === 1, "slot count stays 1 after swap", P.dungeonSlots.length);
    const shelved = P.dungeonSlots[0];
    ok(shelved.dungeon.progress.floor === 10, "live run shelved into freed slot (floor 10)", shelved.dungeon.progress.floor);
    ok(shelved.player.lvl === 60, "live player state shelved (lvl 60)", shelved.player.lvl);
    ok(P.inCombat === false || P.inCombat === undefined, "restored run is out of combat");
    T.stopTimers();
}

// ---------- Test 2b: swap also banks warded gear — never trapped in a paused run ----------
console.log("Test 2b: swapToSlot moves warded gear into the shared pool");
{
    T.progressReset();
    P.lvl = 40;
    P.dungeonSlots = [{
        dungeon: seedDungeon(20),
        player: Object.assign(T.snapshotRunState(), { lvl: 15 }),
        savedAt: 999,
    }];
    P.wardedItems = [];
    P.equipped = [{ uid: "we1", warded: true, rarity: "Epic" }];
    P.inventory.equipment = [
        JSON.stringify({ uid: "wi1", warded: true, rarity: "Rare" }),
        JSON.stringify({ uid: "n1", warded: false, rarity: "Common" }),
    ];
    const res = T.swapToSlot(0);
    ok(res === true, "swap succeeds");
    const poolUids = (P.wardedItems || []).map(s => JSON.parse(s).uid).sort();
    ok(poolUids.join(",") === "we1,wi1", "both warded items banked into shared pool", poolUids.join(","));
    const shelved = P.dungeonSlots[0].player;
    ok((shelved.equipped || []).length === 0, "shelved run does not keep equipped warded gear", (shelved.equipped || []).length);
    const shelvedInv = (shelved._equipment || []).map(s => JSON.parse(s).uid);
    ok(shelvedInv.join(",") === "n1", "non-warded item stays inside the shelved run", shelvedInv.join(","));
    T.stopTimers();
}

// ---------- Test 3: stash & new — warded gear joins stash, run resets ----------
console.log("Test 3: stashRunToSlot shelves run then resets to fresh state");
{
    T.progressReset();
    P.lvl = 25;
    // NB: dungeon was reassigned by the earlier swap — read through the getter
    T.dungeon.progress.floor = 7; T.dungeon.statistics.kills = 40;
    P.equipped = [{ uid: "w1", warded: true, rarity: "Epic" }];
    P.inventory.equipment = [JSON.stringify({ uid: "n1", warded: false })];
    P.wardedItems = [];
    P.dungeonSlots = [];
    const res = T.stashRunToSlot();
    ok(res === true, "stashRunToSlot succeeds below cap");
    ok(P.dungeonSlots.length === 1, "slot pushed", P.dungeonSlots.length);
    ok(P.lvl === 1, "fresh run state after stash (lvl 1)", P.lvl);
    // Warded gear lives in the shared stash, NOT in the shelved run —
    // and the pool stays banked: no auto-return since the shared-pool change.
    ok(P.wardedItems.length === 1 && JSON.parse(P.wardedItems[0]).uid === "w1",
        "warded gear stays banked in the shared pool", P.wardedItems.length);
    ok(P.dungeonSlots[0].player.equipped.length === 0,
        "shelved run does not duplicate warded gear", P.dungeonSlots[0].player.equipped.length);
    ok(P.dungeonSlots[0].player.lvl === 25 && P.dungeonSlots[0].dungeon.progress.floor === 7,
        "shelved run kept lvl/floor", `${P.dungeonSlots[0].player.lvl}/F${P.dungeonSlots[0].dungeon.progress.floor}`);
    // Fresh run starts EMPTY — the pool is withdrawn manually per-run now
    ok(P.inventory.equipment.length === 0,
        "fresh run does not auto-withdraw the pool", P.inventory.equipment.length);
    T.stopTimers();
}

// ---------- Test 3b: withdrawWardItem moves pool gear into the run ----------
console.log("Test 3b: manual withdrawal moves stash gear into current run");
{
    P.wardedItems = [JSON.stringify({ uid: "pool1", warded: true, rarity: "Epic" })];
    P.inventory.equipment = [];
    ok(T.withdrawWardItem(5) === false, "out-of-range index refused");
    ok(T.withdrawWardItem(0) === true, "withdraw succeeds");
    ok(P.wardedItems.length === 0, "pool drained");
    ok(P.inventory.equipment.length === 1 && JSON.parse(P.inventory.equipment[0]).uid === "pool1",
        "withdrawn item joined the run inventory");
    ok(T.withdrawWardItem(0) === false, "empty pool refuses");
}

// ---------- Test 4: delete returns slot's warded gear to the stash ----------
console.log("Test 4: deleteRunSlot recovers warded gear into shared stash");
{
    P.dungeonSlots = [{
        dungeon: seedDungeon(33),
        player: {
            lvl: 20,
            equipped: [{ uid: "eqw", warded: true }],
            _equipment: [JSON.stringify({ uid: "invw", warded: true }), JSON.stringify({ uid: "plain", warded: false })],
        },
        savedAt: 1,
    }];
    P.wardedItems = [];
    T.deleteRunSlot(0);
    ok(P.dungeonSlots.length === 0, "slot removed", P.dungeonSlots.length);
    ok(P.wardedItems.length === 2, "warded gear from deleted slot joined stash", P.wardedItems.length);
    ok(P.wardedItems.every(s => JSON.parse(s).warded), "only warded items recovered");
}

// ---------- Test 5: gates — combat, reward pending, slot cap ----------
console.log("Test 5: slot gates refuse during combat / pending reward / at cap");
{
    P.dungeonSlots = [{ dungeon: seedDungeon(5), player: { lvl: 1 }, savedAt: 1 }];
    const before = JSON.stringify(P.dungeonSlots);
    P.inCombat = true;
    ok(T.runSlotBlocked() === true, "blocked while inCombat");
    T.swapToSlot(0);
    ok(JSON.stringify(P.dungeonSlots) === before, "swap refused in combat");
    ok(T.stashRunToSlot() === false, "stash refused in combat");
    T.deleteRunSlot(0);
    ok(P.dungeonSlots.length === 1, "delete refused in combat");
    P.inCombat = false;
    T.endCombatAction = () => {};
    ok(T.runSlotBlocked() === true, "blocked while reward claim pending");
    T.endCombatAction = null;
    ok(T.runSlotBlocked() === false, "unblocked outside combat");
    // Cap: 5 slots refuse a 6th stash
    P.dungeonSlots = [0, 1, 2, 3, 4].map(f => ({ dungeon: seedDungeon(f + 1), player: { lvl: 1 }, savedAt: 1 }));
    ok(T.stashRunToSlot() === false, "stash refused at 5-slot cap");
    ok(P.dungeonSlots.length === 5, "slot count unchanged at cap", P.dungeonSlots.length);
}

// ---------- Test 6: objectValidation sanitizes dungeonSlots ----------
console.log("Test 6: objectValidation drops malformed slots, truncates to cap");
{
    const validSlot = (floor, lvl) => ({ dungeon: seedDungeon(floor), player: { lvl, stats: { hp: 1 }, baseStats: { atk: 1 } }, savedAt: 1 });
    P.dungeonSlots = [
        validSlot(9, 3),                                               // valid
        null,                                                          // junk
        { dungeon: "nope" },                                           // bad dungeon
        { dungeon: { progress: { floor: 4 } } },                       // missing player
        { dungeon: { progress: {} }, player: {} },                     // floor not finite
        { dungeon: seedDungeon(5), player: { lvl: 9 } },               // player missing stats/baseStats
        validSlot(2, 1),                                               // valid (2nd)
    ].concat([validSlot(1, 1), validSlot(1, 1), validSlot(1, 1), validSlot(1, 1), validSlot(1, 1)]);
    T.objectValidation();
    ok(P.dungeonSlots.length === 5, "malformed dropped + truncated to cap", P.dungeonSlots.length);
    ok(P.dungeonSlots[0].dungeon.progress.floor === 9, "first valid entry kept (floor 9)", P.dungeonSlots[0].dungeon.progress.floor);
    ok(P.dungeonSlots.every(s => s.player && typeof s.player === "object"), "all survivors carry a player payload");
}

T.stopTimers();
console.log(`\nPASS: ${passed} assertions`);
process.exit(0);
