// Auto-explore prepaid-credit tests: plan purchase, credit drain/expiry,
// start gating, and migration from the old metered `secs` blob.
// Run: node test_auto.js   (also part of `npm test`)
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

const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8")).join("\n;\n");

const stubs = `
const saveData = () => {};
const objectValidation = () => {};
const playerLoadStats = () => {};
const continueExploring = () => {};
const stashWardedItems = () => {};
`;

src += `
;globalThis.__test = {
    setAutoExplore, buyAutoPlan, autoTick, loadAuto, autoPlans, setVolume,
    autoCast, equippedAbilities, abilityReady, autoResolvePending, setAutoChoice,
    buyAutoPilot, autoPilotRescueCheck, warhornCooling, warhornTickCooldown,
    get autoExplore() { return autoExplore; },
    get dungeon() { return dungeon; },
    set enemyDead(v) { enemyDead = v; }, set playerDead(v) { playerDead = v; },
    stopTimers() { if (dungeonTimer) clearInterval(dungeonTimer); if (playTimer) clearInterval(playTimer); },
};
`;

// Record setInterval delays at eval time — auto-cast must ride its own
// timer at exactly castMs (500), not the 200ms ability tick
const __intervalDelays = [];
const __realSetInterval = global.setInterval;
global.setInterval = (fn, ms, ...rest) => {
    __intervalDelays.push(ms);
    return __realSetInterval(fn, ms, ...rest);
};
eval(stubs + src);

const T = globalThis.__test;
T.setVolume(); // Howl instances init on first gesture in the real game
let passed = 0;
const ok = (cond, name) => {
    if (!cond) throw new Error(`FAIL: ${name}`);
    passed++;
    console.log(`  ok - ${name}`);
};
const plans = T.autoPlans();
ok(plans.length === 4 && plans[0].min === 10 && plans[3].cost === 100, `plan table loaded (got ${JSON.stringify(plans)})`);

// ---------- Migration: old metered blob -> prepaid credit ----------
console.log("Test 1: old `secs` blob migrates to credit");
localStorage.setItem("autoExplore", JSON.stringify({ on: true, secs: 1800, ability: true }));
T.loadAuto();
ok(T.autoExplore.credit === 1800, `credit = 3600 - 1800 = 1800 (got ${T.autoExplore.credit})`);
ok(T.autoExplore.on === true, "on preserved");

// ---------- Purchase: deducts crystals, adds min*60 ----------
console.log("Test 2: buyAutoPlan deducts & credits");
T.autoExplore.credit = 0;
T.autoExplore.on = false; // reset migrated `on` from Test 1
global.player.crystals = 100;
ok(T.buyAutoPlan(3) === true, "120min/100 plan purchase succeeds");
ok(global.player.crystals === 0, `crystals 100 -> 0 (got ${global.player.crystals})`);
ok(T.autoExplore.credit === 7200, `credit += 7200 (got ${T.autoExplore.credit})`);
ok(T.autoExplore.on === false, "purchase does NOT auto-start (decision: credit only)");

// ---------- Insufficient funds ----------
console.log("Test 3: insufficient crystals rejected");
global.player.crystals = 10;
ok(T.buyAutoPlan(1) === false, "30min/25 rejected at 10 crystals");
ok(global.player.crystals === 10, "crystals untouched on reject");

// ---------- Stacking ----------
console.log("Test 4: purchases stack credit");
ok(T.buyAutoPlan(0) === true, "10min/10 purchase succeeds");
ok(global.player.crystals === 0 && T.autoExplore.credit === 7800, `credit 7200+600=7800 (got ${T.autoExplore.credit})`);

// ---------- Start gating ----------
console.log("Test 5: start requires credit > 0");
T.autoExplore.credit = 0;
ok(T.setAutoExplore(true) === false, "start with 0 credit denied");
ok(T.autoExplore.on === false, "still off");
T.autoExplore.credit = 5;
ok(T.setAutoExplore(true) === true, "start with credit>0 works");
ok(T.autoExplore.on === true, "auto on");
ok(global.player.crystals === 0, "start charges nothing (prepaid)");

// ---------- Tick drains credit, expiry stops ----------
console.log("Test 6: tick drains credit, expiry stops auto");
const d = T.dungeon;
d.status.exploring = true;
d.status.paused = false;
T.autoExplore.credit = 3;
T.autoTick(); // credit 3->2
T.autoTick(); // 2->1
ok(T.autoExplore.on === true && T.autoExplore.credit === 1, `draining (credit=${T.autoExplore.credit})`);
T.autoTick(); // 1->0 -> expire
ok(T.autoExplore.on === false && T.autoExplore.credit === 0, "expired -> auto off, credit clamped 0");

// ---------- Pause does not consume ----------
console.log("Test 7: paused meter does not consume");
T.autoExplore.on = true;
T.autoExplore.credit = 10;
d.status.paused = true;
T.autoTick();
ok(T.autoExplore.credit === 10 && T.autoExplore.on === true, "paused: no drain");

// ---------- Not exploring does not consume ----------
console.log("Test 8: non-exploring state does not consume");
d.status.paused = false;
d.status.exploring = false;
T.autoTick();
ok(T.autoExplore.credit === 10 && T.autoExplore.on === true, "idle: no drain");

// ---------- Persistence: purchase writes the blob, load restores it ----------
console.log("Test 9: save/load round-trip keeps credit");
global.player.crystals = 50;
T.autoExplore.credit = 0; T.autoExplore.on = false; T.autoExplore.ability = true;
T.buyAutoPlan(0); // writes blob: credit 600
const blob = JSON.parse(localStorage.getItem("autoExplore"));
ok(blob.credit === 600 && blob.on === false, `purchase persisted blob (credit=${blob.credit}, on=${blob.on})`);
T.autoExplore.credit = 0; T.autoExplore.on = true; // dirty state must be overwritten
T.loadAuto();
ok(T.autoExplore.credit === 600 && T.autoExplore.on === false, `round-trip restores blob state (credit=${T.autoExplore.credit})`);

// ---------- Auto-cast cadence: one random ready ability per castMs ----------
console.log("Test 10: autoCast fires at most once per castMs, random among ready");
{
    const P = global.player;
    T.autoExplore.on = true; T.autoExplore.ability = true; T.autoExplore.credit = 9999;
    P.inCombat = true; T.enemyDead = false; T.playerDead = false;
    // Two ready abilities (shield_wall + another warrior ability) — both charged
    const abil = T.equippedAbilities().map(a => a.id);
    ok(abil.includes("shield_wall"), `loadout contains shield_wall (got ${abil})`);
    for (const id of abil) { P.abilityCharges[id] = 2; delete P.abilityCds[id]; }
    const chargesOf = () => abil.map(id => P.abilityCharges[id] ?? 0).join(",");
    const before = chargesOf();
    const CM = ((globalThis.BAL || {}).auto || {}).castMs ?? 500;
    const T0 = CM * 4; // comfortably past the initial gate
    T.autoCast(T0);
    const after1 = chargesOf();
    ok(before !== after1, `first autoCast consumed a charge (${before} -> ${after1})`);
    const used1 = abil.filter((id, i) => (P.abilityCharges[id] ?? 0) !== 2);
    ok(used1.length === 1, `exactly one ability fired (got ${used1})`);
    T.autoCast(T0 + Math.floor(CM * 0.5)); // half a cadence later — inside the gate
    const after2 = chargesOf();
    ok(after2 === after1, `cadence gate blocks second cast within castMs (${after2})`);
    T.autoCast(T0 + CM + 1); // a full cadence + 1ms after the successful cast
    ok(chargesOf() !== after1, `cast resumes after castMs elapsed (${chargesOf()})`);
    const after3 = chargesOf();
    T.autoCast(T0 + CM + 1 + Math.round(CM * 0.9)); // exactly the 0.9 boundary -> allowed
    ok(chargesOf() !== after3, `cast at exactly the 0.9 boundary allowed by jitter tolerance (${chargesOf()})`);
    ok(__intervalDelays.filter(d => d === CM).length === 1,
        `dedicated auto-cast timer registered once at castMs=${CM} (delays: ${__intervalDelays})`);
    // Gates: not in combat / enemy dead / ability off / auto off
    T.autoCast(2100);
    const mid = chargesOf();
    P.inCombat = false; T.autoCast(2600);
    ok(chargesOf() === mid, "no cast when out of combat");
    P.inCombat = true; T.enemyDead = true; T.autoCast(2600);
    ok(chargesOf() === mid, "no cast when enemy dead");
    T.enemyDead = false; T.autoExplore.ability = false; T.autoCast(2600);
    ok(chargesOf() === mid, "no cast when ability toggle off");
    T.autoExplore.ability = true; T.autoExplore.on = false; T.autoCast(2600);
    ok(chargesOf() === mid, "no cast when auto off");
    // Empty ready pool: no fire, no cadence advance
    T.autoExplore.on = true;
    for (const id of abil) { P.abilityCharges[id] = 0; P.abilityCds[id] = 1e15; }
    const emptyStr = chargesOf();
    T.autoCast(3000); T.autoCast(3600);
    ok(chargesOf() === emptyStr, "empty ready pool fires nothing");
    P.inCombat = false;
}

// Production knob regression: balance.js must carry the user-tuned cadence
{
    const balSrc = fs.readFileSync(path.join(__dirname, "assets/js/balance.js"), "utf8");
    const m = balSrc.match(/castMs:\s*(\d+)/);
    ok(m && Number(m[1]) === 1000, `balance.js castMs is 1000 (got ${m && m[1]})`);
}


// ---------- Auto resolve: press waits pressDelayMs after panel appears ----------
console.log("Test 11: auto choice press waits pressDelayMs");
{
    const P = global.player;
    (globalThis.BAL.auto = globalThis.BAL.auto || {}).pressDelayMs = 250;
    T.autoExplore.on = true; P.inCombat = false;
    let presses = 0;
    const btn = document.querySelector("#choice1");
    btn.onclick = () => { presses++; };
    T.dungeon.status.event = true;
    T.setAutoChoice("#choice1");
    T.autoResolvePending();
    ok(presses === 0, "no instant press — panel gets its visible time first");
    // busy-wait past the delay (sync test, one-time cost)
    const until = Date.now() + 300;
    while (Date.now() < until) {}
    T.autoResolvePending();
    ok(presses === 1, `press fires after the delay (${presses})`);
    // a fresh choice re-arms the delay
    T.dungeon.status.event = true;
    T.setAutoChoice("#choice1");
    T.autoResolvePending();
    ok(presses === 1, "fresh choice re-arms the delay");
    const until2 = Date.now() + 300;
    while (Date.now() < until2) {}
    T.autoResolvePending();
    ok(presses === 2, "second press after re-armed delay");
    // zero wait = immediate resolution (knob off)
    globalThis.BAL.auto.pressDelayMs = 0;
    T.dungeon.status.event = true;
    T.setAutoChoice("#choice1");
    T.autoResolvePending();
    ok(presses === 3, "pressDelayMs 0 resolves immediately");
    T.dungeon.status.event = false;
    btn.onclick = null;
}


// ---------- Test 11: round-robin auto-cast never repeats while others ready ----------
console.log("Test 12: autoCast rotates left-to-right in exact bar order");
{
    const P = global.player;
    T.autoExplore.on = true; T.autoExplore.ability = true; T.autoExplore.credit = 9999;
    P.inCombat = true; T.enemyDead = false; T.playerDead = false;
    const abil = T.equippedAbilities().map(a => a.id);
    for (const id of abil) { P.abilityCharges[id] = 9; delete P.abilityCds[id]; } P.abilityRecs = {};
    const CM = ((globalThis.BAL || {}).auto || {}).castMs ?? 500;
    let snap = Object.fromEntries(abil.map(id => [id, 9]));
    let tNow = CM * 30;
    const seq = [];
    for (let k = 0; k < Math.min(abil.length + 1, 5); k++) {
        tNow += CM + 5;
        T.autoCast(tNow);
        const cur = Object.fromEntries(abil.map(id => [id, P.abilityCharges[id] ?? 0]));
        const diff = abil.filter(id => cur[id] === snap[id] - 1);
        if (diff.length === 1) seq.push(diff[0]);
        snap = cur;
    }
    ok(seq.length >= 2, "rotation produced a cast sequence");
    // Pin exact bar order — random selection could never repeat either (the
    // rec lockout blocks it), so only the ordered sequence proves rotation
    let inOrder = true;
    for (let k = 0; k < seq.length; k++) if (seq[k] !== abil[k]) inOrder = false;
    ok(inOrder, "casts follow exact bar order: " + seq.join(">") + " vs " + abil.join(">"));
    let noRepeat = true;
    for (let k = 1; k < seq.length; k++) if (seq[k] === seq[k - 1]) noRepeat = false;
    ok(noRepeat, "no consecutive repeat while others ready");
    P.inCombat = false;
}

// ---------- Test 12: auto-pilot purchase gates + rescue fire/consume/retreat ----------
console.log("Test 13: auto-pilot purchase gates and rescue");
{
    const P = global.player;
    const D = T.dungeon;
    P.autoPilot = { armed: false, lastBuy: "", equipIn: 60 };
    P.crystals = 100;
    const today = new Date();
    const todayStr = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    ok(T.buyAutoPilot() === true, "purchase succeeds with gems + no prior buy");
    ok(P.autoPilot.armed === true && P.crystals === 50, "armed + charged 50", P.crystals);
    P.crystals = 100;
    ok(T.buyAutoPilot() === false, "second purchase same day refused");
    P.autoPilot.lastBuy = "2000-01-01";
    ok(T.buyAutoPilot() === false, "already armed refuses even on a new day");
    P.autoPilot.armed = false; P.crystals = 10;
    ok(T.buyAutoPilot() === false, "insufficient gems refused");

    // Rescue: armed, auto on, in combat, hp below 30%
    P.autoPilot = { armed: true, lastBuy: "2000-01-01", equipIn: 60 };
    T.autoExplore.on = true; T.autoExplore.credit = 9999;
    P.inCombat = true; T.enemyDead = false; T.playerDead = false;
    P.stats.hpMax = 1000; P.stats.hp = 500;
    const floorBefore = D.progress.floor;
    if (floorBefore < 3) { D.progress.floor = 5; }
    const f0 = D.progress.floor;
    T.autoPilotRescueCheck();
    ok(P.autoPilot.armed === true, "healthy hp does not fire", P.stats.hp / P.stats.hpMax);
    P.stats.hp = 200; // 20% < 30% threshold
    T.autoPilotRescueCheck();
    ok(P.autoPilot.armed === false, "low hp fires and consumes the arm");
    ok(P.inCombat === false, "combat fled");
    ok(D.progress.floor === f0 - 1, "retreated one floor", f0 + "->" + D.progress.floor);
    // Unarmed: no fire even when dying
    P.inCombat = true; P.stats.hp = 100;
    const f1 = D.progress.floor;
    T.autoPilotRescueCheck();
    ok(P.inCombat === true && D.progress.floor === f1, "unarmed never fires");
    // Auto off: no fire
    P.autoPilot.armed = true;
    T.autoExplore.on = false;
    T.autoPilotRescueCheck();
    ok(P.inCombat === true, "auto off never fires");
    P.inCombat = false; T.autoExplore.on = true;
}


// ---------- Test 14: auto-gear countdown freezes during combat ----------
console.log("Test 14: auto-pilot gear timer never runs in combat");
{
    const P = global.player;
    const dd = T.dungeon;
    T.autoExplore.on = true; T.autoExplore.credit = 9999;
    dd.status.exploring = true; dd.status.paused = false;
    P.autoPilot = { armed: true, lastBuy: "2000-01-01", equipIn: 5 };
    P.inCombat = true;
    T.autoTick(); T.autoTick();
    ok(P.autoPilot.equipIn === 5, "in combat: countdown frozen", P.autoPilot.equipIn);
    P.inCombat = false;
    T.autoTick();
    ok(P.autoPilot.equipIn === 4, "out of combat: countdown resumes", P.autoPilot.equipIn);
    // Execution also cannot happen in combat even at zero
    P.autoPilot.equipIn = 1;
    P.inCombat = true;
    T.autoTick();
    ok(P.autoPilot.equipIn === 1, "at zero in combat: still frozen, no execution");
    P.inCombat = false;
    dd.status.exploring = false;
}

// ---------- Test 15: warhorn cooldown countdown gates re-entry ----------
console.log("Test 15: warhorn cooling blocks exactly cooldownActions rolls");
{
    const dd = T.dungeon;
    const cd = ((globalThis.BAL || {}).warhorn || {}).cooldownActions ?? 5;
    ok(cd === 5, "balance.js carries cooldownActions 5", cd);
    dd.warhornCd = 0;
    ok(T.warhornCooling() === false, "cd 0 -> in the pool");
    dd.warhornCd = cd; // as warhornEvent sets it on fire
    let blocked = 0;
    for (let roll = 0; roll < cd + 2; roll++) {
        const excluded = T.warhornCooling();
        T.warhornTickCooldown(); // mirrors the pool construction order: check then burn
        if (excluded) blocked++;
    }
    ok(blocked === cd, "exactly cooldownActions rolls blocked then re-enters", blocked);
    ok(T.warhornCooling() === false, "countdown exhausted -> back in the pool");
    // garbage/legacy states never block
    dd.warhornCd = undefined;
    ok(T.warhornCooling() === false, "undefined -> not cooling");
    dd.warhornCd = -3;
    ok(T.warhornCooling() === false, "negative -> not cooling");
    dd.warhornCd = 0;
}

T.stopTimers();
console.log(`\nALL AUTO TESTS PASSED (${passed} assertions)`);
process.exit(0);
