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
    };
}
const elements = new Map();
const getEl = (sel) => { if (!elements.has(sel)) elements.set(sel, fakeEl()); return elements.get(sel); };
global.document = { querySelector: (s) => getEl(s), querySelectorAll: () => [], getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(), body: fakeEl(), addEventListener() {} };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } };
global.window = global;
global.performance = { now: () => Date.now() };
global.player = {
    name: "T", lvl: 100, cls: "warrior", ngPlus: 0,
    stats: { hp: 1e6, hpMax: 1e6, atk: 100, def: 100, atkSpd: 1, vamp: 0, critRate: 0, critDmg: 50 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, critRate: 0, critDmg: 0, vamp: 0, thorns: 0, nAtk: 0 },
    equippedStats: {}, skills: [], combatBuffs: [],
    abilityLoadout: [], equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 1, expCurrLvl: 0, expMaxLvl: 1, lvlGained: 0 },
    gold: 1e9, crystals: 500, difficulty: "normal", maxDiffTier: 0,
};
global.dungeon = {
    progress: { floor: 10, room: 1, floorLimit: 100, roomLimit: 5 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.5 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 0, runtime: 0 }, backlog: [], action: 0,
    enemyMultipliers: { hp: 1.4, atk: 1, def: 1, atkSpd: 1, vamp: 1, critRate: 1, critDmg: 1 },
};
global.enemyDead = false; global.playerDead = false;
global.playerLoadStats=()=>{};global.saveData=()=>{};global.showInventory=()=>{};global.showEquipment=()=>{};
for (const n of ["sfxDeny","sfxEquip","sfxConfirm","sfxOpen","sfxSell","sfxDecline","sfxItem"]) global[n] = { play() {}, pause() {}, currentTime: 0 };
const files = ["balance.js", "balance_override.js", "i18n.js", "utility.js", "elements.js", "equipment_icons.js", "enemy.js", "combat.js", "classes.js", "equipment.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");
src += `
var inventoryOpen = false;
`;src += `\n;globalThis.__test = { fuseEquipment, reforgeEquipment, crystalCapFor, LEVEL_UP_MAX, trueBaseCount, itemAt, fusionCostFor, SPECIAL_AFFIX_KEYS, gearScaling, renderFusionPanel, renderReforgePanel };`;
eval(src);
const T = globalThis.__test;

let pass = 0, fail = 0;
const chk = (label, cond) => { if (cond) { pass++; console.log("ok -", label); } else { fail++; console.log("FAIL -", label); } };
let uidc = 0;
const mk = (over) => Object.assign({
    category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Epic",
    lvl: 100, tier: 5, value: 10000,
    stats: [{ atk: 1000 }, { hp: 5000 }],
    affixes: [], uid: "u" + (++uidc),
}, over);
const reset = () => { player.inventory.equipment = []; player.equipped = []; player.gold = 1e9; player.crystals = 500; };

// --- Test 1: Epic fusion — needs exactly 2 fodder ---
reset();
const base = mk({ uid: "base1" });
const f1 = mk({ uid: "f1", stats: [{ atk: 400 }, { def: 300 }] });
const f2 = mk({ uid: "f2", stats: [{ hp: 2000 }, { atkSpd: 2 }] });
player.inventory.equipment = [JSON.stringify(base), JSON.stringify(f1), JSON.stringify(f2)];
// wrong count first
let r = T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }], [{ statIdx: 0 }]);
chk("wrong fodder count rejected", r === false);
const crysBefore = player.crystals;
const baseAtkBefore = 1000;
const s = T.gearScaling();
const expectRatio = (1 + (s - 1 + 0.1 * 2) * 100) / (1 + (s - 1) * 100);
r = T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 1 }, { statIdx: 0 }]);
chk("epic fusion succeeds with 2 fodder", r === true);
const fused = JSON.parse(player.inventory.equipment[0]);
chk("only base remains in inventory", player.inventory.equipment.length === 1);
chk("crystals deducted by fusion cost", player.crystals === crysBefore - T.fusionCostFor());
chk("tier +2", fused.tier === 7);
chk("fused flag set", fused.fused === true);
chk("base atk rescaled by ratio", Math.abs(fused.stats[0].atk - Math.round(baseAtkBefore * expectRatio)) <= 1);
chk("imported def line present, NOT rescaled", fused.stats.some(x => x.def === 300));
chk("imported hp line present, NOT rescaled", fused.stats.some(x => x.hp === 2000));
chk("fusedStats count = 2", fused.fusedStats === 2);
chk("true base count still 2", T.trueBaseCount(fused) === 2);

// --- Test 2: affix transfer ---
reset();
const b2 = mk({ uid: "b2", rarity: "Rare" });
const fd = mk({ uid: "fd", rarity: "Rare", affixes: [{ key: "echo", value: 20, pairKey: null, pairValue: null }], stats: [{ atk: 500 }, { echo: 20 }] });
player.inventory.equipment = [JSON.stringify(b2), JSON.stringify(fd)];
r = T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }], [{ statIdx: 0, affixKey: "echo" }]);
const f2out = JSON.parse(player.inventory.equipment[0]);
chk("rare fusion with affix transfer succeeds", r === true);
chk("echo affix on base", (f2out.affixes || []).some(a => a.key === "echo" && a.value === 20));
chk("echo stat line appended at end", f2out.stats[f2out.stats.length - 1].echo === 20);

// --- Test 3: validations ---
reset();
const c1 = mk({ uid: "c1", rarity: "Rare" });
const c2 = mk({ uid: "c2", rarity: "Rare", type: "Armor", category: "Plate" });
player.inventory.equipment = [JSON.stringify(c1), JSON.stringify(c2)];
chk("type mismatch rejected", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }], [{ statIdx: 0 }]) === false);
chk("category mismatch rejected (Sword fodder for Flail base)", (() => {
    reset();
    const fb = mk({ uid: "flb", category: "Flail", rarity: "Rare" });
    const sw = mk({ uid: "swf", category: "Sword", rarity: "Rare" });
    player.inventory.equipment = [JSON.stringify(fb), JSON.stringify(sw)];
    return T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }], [{ statIdx: 0 }]) === false;
})());
reset();
const d1 = mk({ uid: "d1", rarity: "Rare", fused: true });
const d2 = mk({ uid: "d2", rarity: "Rare" });
player.inventory.equipment = [JSON.stringify(d1), JSON.stringify(d2)];
chk("fused base rejected", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }], [{ statIdx: 0 }]) === false);
// Common base with otherwise-valid fodder must be rejected (fodder need = 0)
reset();
const cb = mk({ uid: "cb1", rarity: "Common" });
const cf1 = mk({ uid: "cf1", rarity: "Common" });
player.inventory.equipment = [JSON.stringify(cb), JSON.stringify(cf1)];
chk("Common cannot be fusion base", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }], [{ statIdx: 0 }]) === false);

// --- Test 4: crystal cap ---
const cf = mk({ fused: true });
chk("fused crystal cap = MAX+5", T.crystalCapFor(cf) === T.LEVEL_UP_MAX + 5);
chk("normal crystal cap = MAX", T.crystalCapFor(mk({})) === T.LEVEL_UP_MAX);

// --- Test 5: reforge ---
reset();
const ri = mk({ uid: "r1", stats: [{ atk: 777 }], affixes: [{ key: "echo", value: 15 }] });
player.inventory.equipment = [JSON.stringify(ri)];
const gb = player.gold;
r = T.reforgeEquipment({ src: "inv", idx: 0 }, "Armor", "Plate");
const rout = JSON.parse(player.inventory.equipment[0]);
chk("reforge succeeds", r === true);
chk("type changed to Armor", rout.type === "Armor" && rout.category === "Plate");
chk("attribute changed to Defense", rout.attribute === "Defense");
chk("stats preserved exactly", rout.stats[0].atk === 777);
chk("affixes preserved", rout.affixes[0].key === "echo");
chk("cost 100M deducted", player.gold === gb - 100000000);
chk("invalid category rejected", T.reforgeEquipment({ src: "inv", idx: 0 }, "Armor", "Sword") === false);

// --- UI render smoke: exercise the modal template paths ---
reset();
const ub = mk({ uid: "ub1", rarity: "Heirloom" });
const uf1 = mk({ uid: "uf1", rarity: "Heirloom", affixes: [{ key: "echo", value: 10 }] });
const uf2 = mk({ uid: "uf2", rarity: "Heirloom" });
player.inventory.equipment = [JSON.stringify(ub), JSON.stringify(uf1), JSON.stringify(uf2)];
let renderErrors = [];
try {
    // emulate the fusion panel render cycle: pick base -> pick fodder -> picks -> exec disabled state
    const host = fakeEl();
    const children = [];
    host.innerHTML = "";
    // minimal host with querySelectorAll returning empty — render writes innerHTML only
    const renderAll = () => {};
    // simulate three states
    T.renderFusionPanel(host, renderAll);
    chk("fusion panel renders base-pick state without error", typeof host.innerHTML === "string" && host.innerHTML.includes("fusion-pick"));
} catch (e) { chk("fusion panel base render: " + e.message, false); }
try {
    const host2 = fakeEl();
    T.renderReforgePanel(host2, () => {});
    chk("reforge panel renders item-pick state without error", typeof host2.innerHTML === "string");
} catch (e) { chk("reforge panel render: " + e.message, false); }
// --- Test 5b: reviewer hardening regressions ---
reset();
const db0 = mk({ uid: "db0" });
const df1 = mk({ uid: "df1", affixes: [{ key: "echo", value: 10 }] });
const df2 = mk({ uid: "df2", affixes: [{ key: "echo", value: 10 }] });
player.inventory.equipment = [JSON.stringify(db0), JSON.stringify(df1), JSON.stringify(df2)];
player.gold = 1e9;
chk("cross-fodder duplicate affix rejected", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 0, affixKey: "echo" }, { statIdx: 0, affixKey: "echo" }]) === false);
chk("non-canonical src rejected", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "bogus", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 0 }, { statIdx: 0 }]) === false);
chk("null ref rejected without throw", T.fuseEquipment({ src: "inv", idx: 0 }, [null, { src: "inv", idx: 2 }], [{ statIdx: 0 }, { statIdx: 0 }]) === false);
reset();
const lb = mk({ uid: "lb0" });
const lf1 = mk({ uid: "lf1", locked: true });
const lf2 = mk({ uid: "lf2" });
player.inventory.equipment = [JSON.stringify(lb), JSON.stringify(lf1), JSON.stringify(lf2)];
player.gold = 1e9;
chk("locked fodder rejected", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 0 }, { statIdx: 0 }]) === false);
// distinct affixes across fodder still pass
reset();
const eb = mk({ uid: "eb0" });
const ef1 = mk({ uid: "ef1", affixes: [{ key: "echo", value: 10 }] });
const ef2 = mk({ uid: "ef2", affixes: [{ key: "poison", value: 5 }] });
player.inventory.equipment = [JSON.stringify(eb), JSON.stringify(ef1), JSON.stringify(ef2)];
player.gold = 1e9;
chk("distinct cross-fodder affixes accepted", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 0, affixKey: "echo" }, { statIdx: 0, affixKey: "poison" }]) === true);

// --- Test 5c: normal affix transfer (stat-family — duplicates allowed) ---
reset();
const nb = mk({ uid: "nb0", affixes: [{ key: "vamp", value: 2.2, pairKey: null, pairValue: null }], stats: [{ atk: 1000 }, { hp: 5000 }, { vamp: 2.2 }] });
const nf1 = mk({ uid: "nf1", affixes: [{ key: "vamp", value: 2.7, pairKey: null, pairValue: null }], stats: [{ atk: 500 }, { hp: 2000 }, { vamp: 2.7 }] });
const nf2 = mk({ uid: "nf2", affixes: [{ key: "cdr", value: 9.7, pairKey: null, pairValue: null }], stats: [{ def: 300 }, { hp: 1500 }, { cdr: 9.7 }] });
player.inventory.equipment = [JSON.stringify(nb), JSON.stringify(nf1), JSON.stringify(nf2)];
r = T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 0, affixKey: "vamp" }, { statIdx: 0, affixKey: "cdr" }]);
chk("normal affixes transfer accepted", r === true);
const nfout = JSON.parse(player.inventory.equipment[0]);
chk("duplicate vamp stacked on base (normal affixes can repeat)", (nfout.affixes || []).filter(a => a.key === "vamp").length === 2);
chk("cdr affix transferred", (nfout.affixes || []).some(a => a.key === "cdr" && a.value === 9.7));
chk("vamp stat lines both present", nfout.stats.filter(x => typeof x.vamp === "number").length === 2);
// special affix duplicating the base is still rejected
reset();
const sb = mk({ uid: "sb0", affixes: [{ key: "echo", value: 10 }] });
const sf1 = mk({ uid: "sf1", affixes: [{ key: "echo", value: 10 }], stats: [{ atk: 500 }, { echo: 10 }] });
const sf2 = mk({ uid: "sf2" });
player.inventory.equipment = [JSON.stringify(sb), JSON.stringify(sf1), JSON.stringify(sf2)];
chk("special affix duplicating base still rejected", T.fuseEquipment({ src: "inv", idx: 0 }, [{ src: "inv", idx: 1 }, { src: "inv", idx: 2 }], [{ statIdx: 0, affixKey: "echo" }, { statIdx: 0 }]) === false);

// --- Test 6: reforge slot guard for equipped items ---
reset();
const wp = mk({ uid: "w1" });
const armorPiece = mk({ uid: "a1", type: "Armor", category: "Plate" });
player.equipped = [armorPiece];
player.inventory.equipment = [JSON.stringify(wp)];
// weapon is in inventory here — reforge inventory item is fine regardless
chk("inventory reforge to Armor ok even if armor equipped", T.reforgeEquipment({ src: "inv", idx: 0 }, "Armor", "Chain") === true);
reset();
const wp2 = mk({ uid: "w2" });
const armor2 = mk({ uid: "a2", type: "Armor", category: "Plate" });
player.equipped = [wp2, armor2];
chk("equipped reforge into taken slot rejected", T.reforgeEquipment({ src: "eq", idx: 0 }, "Armor", "Chain") === false);
chk("equipped reforge into free slot ok", T.reforgeEquipment({ src: "eq", idx: 0 }, "Helmet", "Great Helm") === true);

console.log(pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
