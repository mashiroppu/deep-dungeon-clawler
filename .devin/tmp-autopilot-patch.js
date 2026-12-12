const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
const need = (s, a, tag) => { if (!s.includes(a)) { console.error("FAIL anchor: " + tag); process.exit(1); } };

// ========== A. classes.js — round-robin auto-cast (left-to-right) ==========
let c = rd("assets/js/classes.js");
const aOld = `    const ready = equippedAbilities().filter(a => abilityReady(a.id));
    if (!ready.length) return;
    const a = ready[Math.floor(Math.random() * ready.length)];`;
const aNew = `    const order = equippedAbilities();
    const ready = order.filter(a => abilityReady(a.id));
    if (!ready.length) return;
    // Rotate strictly left-to-right in bar order: the next cast is the first
    // ready ability AFTER the previously cast one — the same ability can
    // never fire twice in a row while any other is ready.
    let a = ready[0];
    const startIdx = order.findIndex(x => x.id === _autoCastLastId);
    if (startIdx >= 0) {
        for (let k = 1; k <= order.length; k++) {
            const cand = order[(startIdx + k) % order.length];
            if (ready.includes(cand)) { a = cand; break; }
        }
    }`;
need(c, aOld, "autocast pick");
c = c.replace(aOld, aNew);
const a2Old = `    useAbility(a.id, tgt);
    _autoCastAt = now;
};`;
const a2New = `    useAbility(a.id, tgt);
    _autoCastAt = now;
    _autoCastLastId = a.id;
};`;
need(c, a2Old, "autocast tail");
c = c.replace(a2Old, a2New);
const a3Old = `// Auto-cast pacing: the last auto-fired cast time (cadence = BAL.auto.castMs)
let _autoCastAt = 0;`;
const a3New = `// Auto-cast pacing: the last auto-fired cast time (cadence = BAL.auto.castMs)
let _autoCastAt = 0;
// Round-robin cursor: id of the ability the auto pilot cast most recently
let _autoCastLastId = null;`;
need(c, a3Old, "cursor decl");
c = c.replace(a3Old, a3New);
wr("assets/js/classes.js", c);
console.log("classes.js ok");

// ========== B. balance.js — autoPilot knobs ==========
let b = rd("assets/js/balance.js");
need(b, "enemyBoostPct", "bal anchor");
if (!b.includes("autoPilot")) {
    // insert right after the auto block's closing — anchor on enemyBoostPct line end
    const lines = b.split("\n");
    const i = lines.findIndex(l => l.includes("enemyBoostPct"));
    lines.splice(i + 1, 0, "    // Auto-pilot: paid rescue+auto-gear system — cost per arm, one arm\n    // per day, consumed when the rescue fires once",
        "    autoPilot: { cost: 50, fleeHpPct: 30, equipSec: 60, checkMs: 250 },");
    b = lines.join("\n");
}
wr("assets/js/balance.js", b);
console.log("balance.js ok");

// ========== C. main.js — objectValidation defaulting ==========
let m = rd("assets/js/main.js");
const mOld = `    if (!player.salvage || typeof player.salvage !== "object") {
        player.salvage = { rarityMax: 0, keepAffixes: [], keepLvl: 0, sellAffixes: [] };
    }`;
need(m, mOld, "salvage validation");
const mNew = mOld + `
    if (!player.autoPilot || typeof player.autoPilot !== "object") {
        player.autoPilot = { armed: false, lastBuy: "", equipIn: 60 };
    }
    player.autoPilot.armed = !!player.autoPilot.armed;
    if (typeof player.autoPilot.lastBuy !== "string") player.autoPilot.lastBuy = "";
    player.autoPilot.equipIn = Math.max(1, Math.floor(Number(player.autoPilot.equipIn) || 60));`;
m = m.replace(mOld, mNew);
wr("assets/js/main.js", m);
console.log("main.js ok");

// ========== D. equipment.js — equipBest silent mode ==========
let e = rd("assets/js/equipment.js");
const eOld = `const equipBest = () => {`;
need(e, eOld, "equipBest sig");
e = e.replace(eOld, `const equipBest = (silent) => {`);
const e2Old = `    player.equipped = newEquipped;
    player.inventory.equipment = restInv;
    sfxEquip.play();
    playerLoadStats();
    saveData();
    showInventory();
    showEquipment();
};`;
need(e, e2Old, "equipBest tail");
const e2New = `    player.equipped = newEquipped;
    player.inventory.equipment = restInv;
    if (!silent) sfxEquip.play();
    playerLoadStats();
    saveData();
    // Silent (auto-pilot) runs skip the UI churn unless the panel is open
    if (!silent || (typeof inventoryOpen !== "undefined" && inventoryOpen)) {
        showInventory();
        showEquipment();
    }
};`;
e = e.replace(e2Old, e2New);
wr("assets/js/equipment.js", e);
console.log("equipment.js ok");

// ========== E. dungeon.js — purchase UI + rescue + equip timer ==========
let d = rd("assets/js/dungeon.js");

// E1. core logic after buyAutoPlan — anchor on its closing `return true;\n};`
const dAnchor = `    saveAuto();
    saveData();
    return true;
};`;
need(d, dAnchor, "buyAutoPlan tail");
const dCore = dAnchor + `

// ========== Auto-pilot: paid rescue + auto-gear (one arm per day) ==========
// Arm with crystals; while armed the auto pilot re-equips the best gear on a
// timer and, if HP drops below the flee threshold mid-combat, force-flees
// (ignoring the 60s gate), retreats one floor and KEEPS auto-exploring.
// The rescue consumes the arm — re-arming is gated to one purchase per day.
const pilotCfg = () => ((typeof BAL !== "undefined" && BAL.autoPilot) || {});
const todayStr = () => {
    const dt = new Date();
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
};
const buyAutoPilot = () => {
    const cost = pilotCfg().cost ?? 50;
    const ap = player.autoPilot;
    if (!ap || ap.armed || ap.lastBuy === todayStr() || (player.crystals || 0) < cost) { sfxDeny.play(); return false; }
    player.crystals -= cost;
    ap.armed = true;
    ap.lastBuy = todayStr();
    ap.equipIn = pilotCfg().equipSec ?? 60;
    addDungeonLog(tParams("dgn.pilotBought", { c: cost }));
    saveData();
    return true;
};
const autoPilotRescueCheck = () => {
    const ap = player && player.autoPilot;
    if (!ap || !ap.armed) return;
    if (typeof autoExplore === "undefined" || !autoExplore.on) return;
    if (!player.inCombat || enemyDead || playerDead) return;
    if (combatSpeed() <= 0) return;
    const hpMax = Math.max(1, player.stats.hpMax || 1);
    if ((player.stats.hp || 0) / hpMax * 100 >= (pilotCfg().fleeHpPct ?? 30)) return;
    // FIRE — consume first so nothing can double-trigger the rescue
    ap.armed = false;
    const fledName = (enemy && enemy.name) || "?";
    fleeCombat();
    if (dungeon.progress.floor > 1) {
        dungeon.progress.floor--;
        if (dungeon.replayFloor > 0) dungeon.replayFloor = dungeon.progress.floor;
        dungeon.progress.room = 1;
        resetRoomKillQuota();
        dungeon.status.event = false;
        dungeon.action = 0;
        autoChoice = null;
        autoChoiceAt = 0;
        loadDungeonProgress();
    }
    addDungeonLog(tParams("dgn.pilotRescue", { name: fledName, floor: dungeon.progress.floor }));
    saveData();
};
// Fast dedicated timer (mirrors autoCast) — a 1s tick can be slower than a
// lethal hit, so the threshold watch must react in combat time
setInterval(autoPilotRescueCheck, pilotCfg().checkMs ?? 250);`;
d = d.replace(dAnchor, dCore);

// E2. equip timer inside autoTick — anchor on the 5s save line
const dTick = "        if (autoExplore.credit % 5 === 0) saveAuto();";
need(d, dTick, "autoTick anchor");
d = d.replace(dTick, dTick + `
        // Auto-pilot gear refresh — counts active exploring seconds only, so
        // pause/death freeze the timer with everything else (quality gate a)
        const _ap = player.autoPilot;
        if (_ap && _ap.armed) {
            _ap.equipIn = (_ap.equipIn || 60) - 1;
            if (_ap.equipIn <= 0) {
                _ap.equipIn = pilotCfg().equipSec ?? 60;
                if (typeof equipBest === "function") equipBest(true);
            }
        }`);

// E3. settings modal purchase row — after the ability checkbox row
const dUi = `        <div class="row auto-opt-row">
            <p>\${t("dgn.autoAbility")}</p>
            <input type="checkbox" id="dset-ability" \${autoExplore.ability !== false ? "checked" : ""}>
        </div>`;
need(d, dUi, "ability row");
// NOTE: nested inside the modal's template literal — inner strings use
// single quotes + concatenation because template interpolation does not
// reach into them
const pilotRow = '${(() => {\n' +
'            const ap = player.autoPilot || { armed: false, lastBuy: "" };\n' +
'            const cost = pilotCfg().cost ?? 50;\n' +
'            if (ap.armed) return \'<div class="row auto-opt-row"><p>\' + t("dgn.pilotLabel") + \'</p><p class="dset-armed">\' + t("dgn.pilotArmed") + \'</p></div>\';\n' +
'            const why = ap.lastBuy === todayStr() || (player.crystals || 0) < cost ? "disabled" : "";\n' +
'            return \'<div class="row auto-opt-row"><p>\' + t("dgn.pilotLabel") + \'</p><button id="dset-pilot" \' + why + \'>\' + gemIcon + \' \' + cost + \'</button></div>\';\n' +
'        })()}';
d = d.replace(dUi, dUi + "\n        " + pilotRow);

// E4. wire the button — after the ability checkbox wiring
const dWire = `        document.querySelector("#dset-ability").onchange = function () {
            autoExplore.ability = this.checked;
            saveAuto();
        };`;
need(d, dWire, "ability wire");
d = d.replace(dWire, dWire + `
        const pilotBtn = document.querySelector("#dset-pilot");
        if (pilotBtn) pilotBtn.onclick = () => { if (buyAutoPilot()) { sfxConfirm.play(); render(); } };`);

wr("assets/js/dungeon.js", d);
console.log("dungeon.js ok");

// ========== F. i18n.js — en/ja keys ==========
let i = rd("assets/js/i18n.js");
if (!i.includes("dgn.pilotLabel")) {
    const iAnchor = '"dgn.autoAbility"';
    const ai = i.indexOf(iAnchor);
    if (ai < 0) { console.error("FAIL i18n anchor"); process.exit(1); }
    // find end of that entry line and insert after
    const eol = i.indexOf("\n", ai);
    const keys = `    "dgn.pilotLabel": { en: "Auto-pilot (rescue + auto-gear)", ja: "自動パイロット（救助+装備）" },
    "dgn.pilotArmed": { en: "ARMED", ja: "起動中" },
    "dgn.pilotBought": { en: "Auto-pilot armed for {c} gems — rescue + auto-gear active", ja: "自動パイロット起動（{c}個）— 救助+装備自動化が有効" },
    "dgn.pilotRescue": { en: "Auto-pilot rescue! Fled {name} — retreating to floor {floor}", ja: "自動パイロット救助発動！{name}から撤退 — フロア{floor}へ後退" },
`;
    i = i.slice(0, eol + 1) + keys + i.slice(eol + 1);
}
wr("assets/js/i18n.js", i);
console.log("i18n.js ok");
console.log("ALL PATCHED");
