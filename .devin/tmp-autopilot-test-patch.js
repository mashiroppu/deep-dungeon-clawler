const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
let t = rd("test_auto.js");

const expOld = "    autoCast, equippedAbilities, abilityReady, autoResolvePending, setAutoChoice,";
if (!t.includes(expOld)) { console.error("FAIL exposure"); process.exit(1); }
t = t.replace(expOld, expOld + "\n    buyAutoPilot, autoPilotRescueCheck, equipBest,");

// Append tests before the final summary print — anchor on a stable tail marker
const tailMarkers = ["process.exit", "console.log(`PASS", 'console.log("PASS'];
let anchor = null;
for (const m of tailMarkers) { const i = t.lastIndexOf(m); if (i >= 0) { anchor = i; break; } }
// safer: append at end of file
const tests = `
// ---------- Test 11: round-robin auto-cast never repeats while others ready ----------
console.log("Test 11: autoCast rotates left-to-right, no immediate repeat");
{
    const P = global.player;
    T.autoExplore.on = true; T.autoExplore.ability = true; T.autoExplore.credit = 9999;
    P.inCombat = true; T.enemyDead = false; T.playerDead = false;
    const abil = T.equippedAbilities().map(a => a.id);
    for (const id of abil) { P.abilityCharges[id] = 9; delete P.abilityCds[id]; }
    const CM = ((globalThis.BAL || {}).auto || {}).castMs ?? 500;
    const firedOf = (snap) => abil.filter(id => (P.abilityCharges[id] ?? 0) < snap[id]);
    let snap = Object.fromEntries(abil.map(id => [id, 9]));
    let tNow = CM * 30;
    const seq = [];
    for (let k = 0; k < Math.min(abil.length + 1, 5); k++) {
        tNow += CM + 5;
        T.autoCast(tNow);
        const f = abil.filter(id => (P.abilityCharges[id] ?? 0) === snap[id] - 1 && !seq.includes(id + "@" + k));
        // identify by delta vs previous snapshot
        const cur = Object.fromEntries(abil.map(id => [id, P.abilityCharges[id] ?? 0]));
        const diff = abil.filter(id => cur[id] === snap[id] - 1);
        if (diff.length === 1) seq.push(diff[0]);
        snap = cur;
    }
    ok(seq.length >= 2, "rotation produced a cast sequence", seq.join(">"));
    let noRepeat = true;
    for (let k = 1; k < seq.length; k++) if (seq[k] === seq[k - 1]) noRepeat = false;
    ok(noRepeat, "no consecutive repeat while others ready: " + seq.join(">"));
    if (abil.length >= 2 && seq.length >= 2) {
        ok(seq[0] !== seq[1], "second cast differs from first (round-robin)");
    }
    P.inCombat = false;
}

// ---------- Test 12: auto-pilot purchase gates + rescue fire/consume/retreat ----------
console.log("Test 12: auto-pilot purchase gates and rescue");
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
`;
const stopAnchor = "\nT.stopTimers();";
if (!t.includes(stopAnchor)) { console.error("FAIL stop anchor"); process.exit(1); }
t = t.replace(stopAnchor, "\n" + tests + stopAnchor);
wr("test_auto.js", t);
console.log("test_auto.js patched");
