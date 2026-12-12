const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
const need = (s, a, tag) => { if (!s.includes(a)) { console.error("FAIL anchor: " + tag); process.exit(1); } };

// ---- 1. balance.js: cooldown knob ----
let b = rd("assets/js/balance.js");
const bOld = `    warhorn: {
        rewardPerPick: 0.05,
        hpPerPick: 30, sdPerPick: 20,
        capHp: 300, capSd: 200,
    },`;
need(b, bOld, "warhorn bal");
b = b.replace(bOld, `    warhorn: {
        rewardPerPick: 0.05,
        hpPerPick: 30, sdPerPick: 20,
        capHp: 300, capSd: 200,
        cooldownActions: 5, // 発生後この回数だけイベント抽選から外れる(連続出現防止)
    },`);
wr("assets/js/balance.js", b);
console.log("balance.js ok");

// ---- 2. dungeon.js ----
let d = rd("assets/js/dungeon.js");

// 2a. helper + pool exclusion
const poolOld = `        for (const k in _evDefaults) {
            const n = Math.max(0, Math.round(_evW[k] ?? _evDefaults[k]));
            for (let i = 0; i < n; i++) eventTypes.push(k);
        }`;
need(d, poolOld, "event pool");
d = d.replace(poolOld, `        for (const k in _evDefaults) {
            if (k === "warhorn" && warhornCooling()) continue; // fired recently — cooling off
            const n = Math.max(0, Math.round(_evW[k] ?? _evDefaults[k]));
            for (let i = 0; i < n; i++) eventTypes.push(k);
        }`);

// 2b. warhornCooling helper — place right before warhornEvent
const whEvOld = `// Warhorn event: empower one enemy stat — harder foes, better loot.`;
need(d, whEvOld, "warhornEvent comment");
d = d.replace(whEvOld, `// Warhorn cooldown: once a horn fires it leaves the event pool for
// cooldownActions event rolls, so back-to-back horns can't spike the floor.
// warhornLastAction lives OUTSIDE dungeon.warhorn — that object resets on a
// curse-band change and would silently clear the cooldown with it.
const warhornCooling = () => {
    const cd = ((typeof BAL !== "undefined" && BAL.warhorn) || {}).cooldownActions ?? 5;
    if (cd <= 0) return false;
    const last = dungeon && dungeon.warhornLastAction;
    if (!(last > 0)) return false; // 0/undefined/garbage = never fired
    return (dungeon.action - last) <= cd;
};

` + whEvOld);

// 2c. record the fire inside warhornEvent — anchor on its first body line
const whBodyOld = `    dungeon.warhorn = dungeon.warhorn || { hp: 0, atk: 0, def: 0 };`;
need(d, whBodyOld, "warhorn body");
d = d.replace(whBodyOld, `    dungeon.warhornLastAction = dungeon.action;
    dungeon.warhorn = dungeon.warhorn || { hp: 0, atk: 0, def: 0 };`);

// 2d. initialDungeonLoad validation — anchor on the roomKillReq numOr line
const valOld = `        let _killReq = Math.floor(numOr(dungeon.progress.roomKillReq, 0));`;
need(d, valOld, "validation anchor");
d = d.replace(valOld, `        dungeon.warhornLastAction = Math.max(0, Math.floor(numOr(dungeon.warhornLastAction, 0)));
` + valOld);

// 2e. combat freeze for the auto-gear countdown
const eqOld = `        const _ap = player.autoPilot;
        if (_ap && _ap.armed) {`;
need(d, eqOld, "equip tick");
d = d.replace(eqOld, `        const _ap = player.autoPilot;
        // Countdown freezes in combat — gear swaps are an exploring-phase
        // activity, so they can neither execute nor charge up mid-fight
        if (_ap && _ap.armed && !player.inCombat) {`);

wr("assets/js/dungeon.js", d);
console.log("dungeon.js ok");

// ---- 3. test_auto.js: exposure + Test 14/15 ----
let t = rd("test_auto.js");
const expOld = "    buyAutoPilot, autoPilotRescueCheck,";
need(t, expOld, "exposure");
t = t.replace(expOld, expOld + " warhornCooling,");

const stopAnchor = "\nT.stopTimers();";
need(t, stopAnchor, "stop anchor");
const tests = `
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

// ---------- Test 15: warhorn cooldown gates re-entry into the event pool ----------
console.log("Test 15: warhorn cooling blocks re-entry for cooldownActions rolls");
{
    const dd = T.dungeon;
    const cd = ((globalThis.BAL || {}).warhorn || {}).cooldownActions ?? 5;
    const a0 = dd.action;
    dd.warhornLastAction = 0;
    ok(T.warhornCooling() === false, "never fired -> not cooling");
    dd.warhornLastAction = a0;
    ok(T.warhornCooling() === true, "just fired -> cooling");
    dd.action = a0 + cd;
    ok(T.warhornCooling() === true, "edge: exactly cd actions later still cooling");
    dd.action = a0 + cd + 1;
    ok(T.warhornCooling() === false, "cd+1 actions later -> back in the pool");
    dd.warhornLastAction = -5;
    ok(T.warhornCooling() === false, "garbage negative -> not cooling");
    dd.warhornLastAction = undefined;
    ok(T.warhornCooling() === false, "undefined -> not cooling");
    // cooldownActions pin: the balance knob is live
    ok(cd === 5, "balance.js carries cooldownActions 5", cd);
}
`;
t = t.replace(stopAnchor, "\n" + tests + stopAnchor);
wr("test_auto.js", t);
console.log("test_auto.js ok");
console.log("ALL PATCHED");
