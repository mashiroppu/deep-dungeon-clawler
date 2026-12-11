const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
let s = rd("test_auto.js");

// 1. expose the resolver + setter to the test surface
const expOld = `    autoCast, equippedAbilities, abilityReady,`;
const expNew = `    autoCast, equippedAbilities, abilityReady, autoResolvePending, setAutoChoice,`;
if (!s.includes(expOld)) { console.error("FAIL: exposure block"); process.exit(1); }
s = s.replace(expOld, expNew);

// 2. Test 11: the auto press waits pressDelayMs after the panel appears
const testBlock = `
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
    ok(presses === 1, \`press fires after the delay (\${presses})\`);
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
`;
const anchor = "T.stopTimers();";
if (!s.includes(anchor)) { console.error("FAIL: stopTimers anchor"); process.exit(1); }
s = s.replace(anchor, testBlock + "\n" + anchor);

wr("test_auto.js", s);
console.log("test_auto.js patched");
