const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));

// ---- 1. equipment.js: extract withdrawWardItem for testability ----
let e = rd("assets/js/equipment.js");
const oldClick = `// Ward stash pool: account-shared bank of warded gear. Clicking an entry
// withdraws it into the CURRENT run's inventory (one-way — re-warding at the
// smith is how gear becomes death-proof again).
const showWardStash = () => {`;
const newClick = `// Ward stash pool: account-shared bank of warded gear. Withdrawal moves an
// entry into the CURRENT run's inventory (one-way — re-warding at the smith
// is how gear becomes death-proof again). Returns true when it moved.
const withdrawWardItem = (idx) => {
    const stash = player.wardedItems || [];
    if (idx < 0 || idx >= stash.length) return false;
    let item = null;
    try { item = JSON.parse(stash[idx]); } catch (e) { return false; }
    if (!item || typeof item !== "object") return false;
    stash.splice(idx, 1);
    player.inventory.equipment.push(JSON.stringify(item));
    saveData();
    return true;
};

const showWardStash = () => {`;
if (!e.includes(oldClick)) { console.error("FAIL stash header"); process.exit(1); }
e = e.replace(oldClick, newClick);

const oldHandler = `        itemDiv.addEventListener("click", function () {
            sfxConfirm.play();
            player.wardedItems.splice(idx, 1);
            player.inventory.equipment.push(JSON.stringify(item));
            saveData();
            showInventory();
        });`;
const newHandler = `        itemDiv.addEventListener("click", function () {
            if (!withdrawWardItem(idx)) { sfxDeny.play(); return; }
            sfxConfirm.play();
            showInventory();
        });`;
if (!e.includes(oldHandler)) { console.error("FAIL click handler"); process.exit(1); }
e = e.replace(oldHandler, newHandler);
wr("assets/js/equipment.js", e);
console.log("equipment.js refactor ok");

// ---- 2. test_slots.js: expose + update Test 3 + withdrawal test ----
let t = rd("test_slots.js");

const expOld = "    initialDungeonLoad, applyEquipmentStats,";
const expNew = "    initialDungeonLoad, applyEquipmentStats, withdrawWardItem,";
if (!t.includes(expOld)) { console.error("FAIL slots exposure"); process.exit(1); }
t = t.replace(expOld, expNew);

// Test 3: new spec — pool persists, no auto-withdrawal
const t3Old = `    // Warded gear lives in the shared stash, NOT in the shelved run —
    // progressReset then merges the stash into the fresh run's equipment.
    ok(P.wardedItems.length === 0, "stash emptied into the fresh run", P.wardedItems.length);`;
const t3New = `    // Warded gear lives in the shared stash, NOT in the shelved run —
    // and the pool stays banked: no auto-return since the shared-pool change.
    ok(P.wardedItems.length === 1 && JSON.parse(P.wardedItems[0]).uid === "w1",
        "warded gear stays banked in the shared pool", P.wardedItems.length);`;
if (!t.includes(t3Old)) { console.error("FAIL test3 a"); process.exit(1); }
t = t.replace(t3Old, t3New);

const t3bOld = `    // Fresh run inherits the stash (progressReset moves warded -> equipment)
    ok(P.inventory.equipment.length === 1 && JSON.parse(P.inventory.equipment[0]).uid === "w1",
        "fresh run starts with the warded stash");`;
const t3bNew = `    // Fresh run starts EMPTY — the pool is withdrawn manually per-run now
    ok(P.inventory.equipment.length === 0,
        "fresh run does not auto-withdraw the pool", P.inventory.equipment.length);`;
if (!t.includes(t3bOld)) { console.error("FAIL test3 b"); process.exit(1); }
t = t.replace(t3bOld, t3bNew);

// Withdrawal test appended before Test 4
const t4Anchor = "// ---------- Test 4: delete returns slot's warded gear to the stash ----------";
const withdrawTest = `// ---------- Test 3b: withdrawWardItem moves pool gear into the run ----------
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

`;
if (!t.includes(t4Anchor)) { console.error("FAIL test4 anchor"); process.exit(1); }
t = t.replace(t4Anchor, withdrawTest + t4Anchor);

wr("test_slots.js", t);
console.log("test_slots.js ok");
