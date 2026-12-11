const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));

// ---- 1. balance.js: pressDelayMs knob ----
let bal = rd("assets/js/balance.js");
const balOld = "    //   castMs : オートアビリティの発射間隔ms（1秒に1個・ランダム選出）\n    auto: { plans: [ { min: 10, cost: 10 }, { min: 30, cost: 25 }, { min: 60, cost: 50 }, { min: 120, cost: 100 } ], castMs: 1000 },";
const balNew = "    //   castMs : オートアビリティの発射間隔ms（1秒に1個・ランダム選出）\n    //   pressDelayMs : 選択パネルが出てからオートが押すまでの最低待機ms\n    auto: { plans: [ { min: 10, cost: 10 }, { min: 30, cost: 25 }, { min: 60, cost: 50 }, { min: 120, cost: 100 } ], castMs: 1000, pressDelayMs: 250 },";
if (!bal.includes(balOld)) { console.error("FAIL: balance auto block"); process.exit(1); }
bal = bal.replace(balOld, balNew);
wr("assets/js/balance.js", bal);
console.log("balance.js patched");

// ---- 2. dungeon.js ----
let d = rd("assets/js/dungeon.js");

// 2a. timestamp + setter next to autoChoice declaration
const declOld = "let autoChoice = null;";
const declNew = `let autoChoice = null;
// When the pending choice was created — the auto press waits at least
// BAL.auto.pressDelayMs so the panel is visible before it resolves.
let autoChoiceAt = 0;
const setAutoChoice = (sel) => { autoChoice = sel; autoChoiceAt = Date.now(); };`;
if (!d.includes(declOld)) { console.error("FAIL: autoChoice decl"); process.exit(1); }
d = d.replace(declOld, declNew);

// 2b. resolver: fire only once the wait has elapsed since the choice appeared
const resOld = `const autoResolvePending = () => {
    if (!(dungeon.status.event && autoChoice && !player.inCombat && !endCombatAction)) return;
    const sel = autoChoice;
    autoChoice = null;
    const b = document.querySelector(sel);
    if (b && typeof b.onclick === "function") b.onclick();
    else ignoreEvent(); // panel already re-rendered away — abandon safely
};`;
const resNew = `const autoResolvePending = () => {
    if (!(dungeon.status.event && autoChoice && !player.inCombat && !endCombatAction)) return;
    // Minimum visible time before the auto press. No timers involved — the
    // 1s autoTick re-validates everything, so death/pause mid-wait is safe.
    const wait = Math.max(0, Number(autoCfg().pressDelayMs) || 0);
    if (autoChoiceAt && Date.now() - autoChoiceAt < wait) return;
    const sel = autoChoice;
    autoChoice = null;
    autoChoiceAt = 0;
    const b = document.querySelector(sel);
    if (b && typeof b.onclick === "function") b.onclick();
    else ignoreEvent(); // panel already re-rendered away — abandon safely
};`;
if (!d.includes(resOld)) { console.error("FAIL: resolver block"); process.exit(1); }
d = d.replace(resOld, resNew);

// 2c. clear the timestamp wherever the pending choice is dropped externally
const clears = [
  [`    if (dungeon.status.event) {
        dungeon.status.event = false;
        dungeon.action = 0;
        autoChoice = null;
    }`,
   `    if (dungeon.status.event) {
        dungeon.status.event = false;
        dungeon.action = 0;
        autoChoice = null;
        autoChoiceAt = 0;
    }`],
  [`        autoChoice = null;
        addDungeonLog(t("dgn.autoOff"));`,
   `        autoChoice = null;
        autoChoiceAt = 0;
        addDungeonLog(t("dgn.autoOff"));`],
  [`    autoChoice = null;
    loadAuto();`,
   `    autoChoice = null;
    autoChoiceAt = 0;
    loadAuto();`],
  [`    dungeon.status.event = false;
    autoChoice = null;
    addDungeonLog(t("dgn.log.ignore"));`,
   `    dungeon.status.event = false;
    autoChoice = null;
    autoChoiceAt = 0;
    addDungeonLog(t("dgn.log.ignore"));`],
];
for (const [from, to] of clears) {
  if (!d.includes(from)) { console.error("FAIL: clear site:", JSON.stringify(from.slice(0, 60))); process.exit(1); }
  d = d.replace(from, to);
}

// 2d. route every choice assignment through the setter (fresh timestamp each)
const re = /autoChoice = ("#[^"]+");/g;
const matches = d.match(re) || [];
d = d.replace(re, "setAutoChoice($1);");
console.log("setter-routed assignments:", matches.length, "(expect 9)");
if (matches.length !== 9) { console.error("FAIL: assignment count"); process.exit(1); }

wr("assets/js/dungeon.js", d);
console.log("dungeon.js patched");
