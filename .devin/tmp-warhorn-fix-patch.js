const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
const need = (s, a, tag) => { if (!s.includes(a)) { console.error("FAIL anchor: " + tag); process.exit(1); } };

let d = rd("assets/js/dungeon.js");

// -- rework helper: countdown instead of action-diff (action resets per room) --
const helpOld = `// Warhorn cooldown: once a horn fires it leaves the event pool for
// cooldownActions event rolls, so back-to-back horns can't spike the floor.
// warhornLastAction lives OUTSIDE dungeon.warhorn — that object resets on a
// curse-band change and would silently clear the cooldown with it.
const warhornCooling = () => {
    const cd = ((typeof BAL !== "undefined" && BAL.warhorn) || {}).cooldownActions ?? 5;
    if (cd <= 0) return false;
    const last = dungeon && dungeon.warhornLastAction;
    if (!(last > 0)) return false; // 0/undefined/garbage = never fired
    return (dungeon.action - last) <= cd;
};`;
need(d, helpOld, "helper");
d = d.replace(helpOld, `// Warhorn cooldown: once a horn fires it leaves the event pool for
// cooldownActions event rolls, so back-to-back horns can't spike the floor.
// Implemented as a COUNTDOWN, not an action-timestamp diff — dungeon.action
// resets to 0 on every room transition, so a diff would freeze the cooldown
// forever whenever the player keeps moving rooms. warhornCd lives OUTSIDE
// dungeon.warhorn — that object resets on a curse-band change and would
// silently clear the cooldown with it.
const warhornCooling = () => ((dungeon && dungeon.warhornCd) || 0) > 0;
// Called once per event roll where the pool is built: burns one cooldown
// charge per roll AFTER the exclusion check, so exactly cooldownActions
// rolls are blocked before the horn re-enters the lottery.
const warhornTickCooldown = () => {
    if ((dungeon.warhornCd || 0) > 0) dungeon.warhornCd--;
};`);

// -- fire: store the countdown value instead of the action timestamp --
const fireOld = `    dungeon.warhornLastAction = dungeon.action;`;
need(d, fireOld, "fire record");
d = d.replace(fireOld, `    dungeon.warhornCd = Math.max(0, Math.floor(((typeof BAL !== "undefined" && BAL.warhorn) || {}).cooldownActions ?? 5));`);

// -- validation field rename --
const valOld = `        dungeon.warhornLastAction = Math.max(0, Math.floor(numOr(dungeon.warhornLastAction, 0)));`;
need(d, valOld, "validation");
d = d.replace(valOld, `        dungeon.warhornCd = Math.max(0, Math.floor(numOr(dungeon.warhornCd, 0)));`);

// -- per-roll decrement AFTER the pool loop: the exclusion check must see the
// pre-tick value (check then burn), or only cd-1 rolls would be blocked --
const poolOld = `        if (!eventTypes.length) eventTypes.push("nothing");`;
need(d, poolOld, "pool");
d = d.replace(poolOld, `        warhornTickCooldown(); // one roll passes — burn a cooldown charge AFTER the exclusion check
        if (!eventTypes.length) eventTypes.push("nothing");`);

wr("assets/js/dungeon.js", d);
console.log("dungeon.js reworked");

// ---- tests: rewrite Test 15 for countdown semantics + exposure ----
let t = rd("test_auto.js");
t = t.replace("    buyAutoPilot, autoPilotRescueCheck, warhornCooling,",
    "    buyAutoPilot, autoPilotRescueCheck, warhornCooling, warhornTickCooldown,");
const t15start = t.indexOf("// ---------- Test 15:");
const t15end = t.indexOf("T.stopTimers();");
if (t15start < 0 || t15end < 0) { console.error("FAIL test15 bounds"); process.exit(1); }
const t15new = `// ---------- Test 15: warhorn cooldown countdown gates re-entry ----------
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

`;
t = t.slice(0, t15start) + t15new + t.slice(t15end);
wr("test_auto.js", t);
console.log("test_auto.js ok");
