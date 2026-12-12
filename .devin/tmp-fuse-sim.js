// tmp-fuse-sim.js — ユーザーのヒアロームヘルム5件で実際のfuseEquipmentを実行し結果を出力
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
global.playerLoadStats = () => {}; global.saveData = () => {}; global.showInventory = () => {}; global.showEquipment = () => {};
for (const n of ["sfxDeny", "sfxEquip", "sfxConfirm", "sfxOpen", "sfxSell", "sfxDecline", "sfxItem"]) global[n] = { play() {}, pause() {}, currentTime: 0 };
const files = ["balance.js", "balance-override.js", "i18n.js", "utility.js", "elements.js", "eq_icons.js", "enemy.js", "combat.js", "classes.js", "equipment.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");
src += `\nvar inventoryOpen = false;`;
src += `\n;globalThis.__test = { fuseEquipment, trueBaseCount, gearScaling };`;
eval(src);
const T = globalThis.__test;

// ---- ユーザー指定の5件（helm2/4は基礎行未指定のため仮のdef/hp基礎行を補完） ----
const helm = (uid, stats, affixes) => ({
    category: "Great Helm", attribute: "Defense", type: "Helmet", rarity: "Heirloom",
    lvl: 500, tier: 10, value: 1500000, stats, affixes, uid,
});
const af = (key, value, pairKey = null, pairValue = null) => ({ key, value, pairKey, pairValue });

const base = helm("eq_user_helm1", [
    { atk: 1119 }, { hp: 1456 },
    { critDmg: 12.7 }, { penPct: 6.2 }, { vamp: 2.2 }, { abDmg: 14.6 }, { cdr: 9.7 },
    { muscleHead: 62.4, muscleHeadTaken: 25 },
    { saDmgUp: 1 },
], [
    af("critDmg", 12.7), af("penPct", 6.2), af("vamp", 2.2), af("abDmg", 14.6), af("cdr", 9.7),
    af("muscleHead", 62.4, "muscleHeadTaken", 25),
    { key: "saDmgUp", value: 1, super: true },
]);
// helm2: vamp/critHealのみ指定 — 基礎行は仮置き(def 1400, hp 800)
const f2 = helm("eq_user_helm2", [
    { def: 1400 }, { hp: 800 },
    { vamp: 2.7 }, { critHeal: 11.2 },
], [af("vamp", 2.7), af("critHeal", 11.2)]);
const f3 = helm("eq_user_helm3", [
    { atk: 756 },
    { rapidRegen: 0.14 },
], [af("rapidRegen", 0.14)]);
// helm4: vamp/slowのみ指定 — 基礎行は仮置き(def 1450, hp 850)
const f4 = helm("eq_user_helm4", [
    { def: 1450 }, { hp: 850 },
    { vamp: 1.6 }, { slow: 12 },
], [af("vamp", 1.6), af("slow", 12)]);
const f5 = helm("eq_user_helm5", [
    { hp: 921 },
    { muscleHead: 57.9, muscleHeadTaken: 23 },
], [af("muscleHead", 57.9, "muscleHeadTaken", 23)]);

player.inventory.equipment = [base, f2, f3, f4, f5].map(i => JSON.stringify(i));

// ---- 移植不可の事前チェック（実際のルールに照らして） ----
console.log("== 移植可否の事前分析 ==");
console.log("helm2 critHeal is special:", T.SPECIAL_AFFIX_KEYS ? "n/a" : "n/a");
console.log("gearScaling:", T.gearScaling());
console.log("trueBaseCount base:", T.trueBaseCount(JSON.parse(player.inventory.equipment[0])));
console.log("trueBaseCount f2:", T.trueBaseCount(JSON.parse(player.inventory.equipment[1])));
console.log("trueBaseCount f3:", T.trueBaseCount(JSON.parse(player.inventory.equipment[2])));
console.log("trueBaseCount f4:", T.trueBaseCount(JSON.parse(player.inventory.equipment[3])));
console.log("trueBaseCount f5:", T.trueBaseCount(JSON.parse(player.inventory.equipment[4])));

// ---- 合成実行: 最善意図のpick ----
// helm2: statIdx 0 (def 1400仮置き), affix critHeal / helm3: statIdx 0 (atk 756), affix rapidRegen
// helm4: statIdx 0 (def 1450仮置き), affix なし(slow/vampは通常アフィックスで移植不可)
// helm5: statIdx 0 (hp 921), affix なし(muscleHeadはベースと重複で拒否)
const refs = [1, 2, 3, 4].map(i => ({ src: "inv", idx: i }));
const picks = [
    { statIdx: 0, affixKey: "critHeal" },
    { statIdx: 0, affixKey: "rapidRegen" },
    { statIdx: 0, affixKey: null },
    { statIdx: 0, affixKey: null },
];
const crysBefore = player.crystals;
const ok = T.fuseEquipment({ src: "inv", idx: 0 }, refs, picks);
console.log("\n== 合成実行 ==");
console.log("fuseEquipment result:", ok);
console.log("crystals spent:", crysBefore - player.crystals);
console.log("inventory remaining:", player.inventory.equipment.length);

if (ok) {
    const result = JSON.parse(player.inventory.equipment[0]);
    console.log("\n== 結果アイテムJSON ==");
    console.log(JSON.stringify(result, null, 2));
    console.log("\n== 表示行シミュレート ==");
    for (const s of result.stats) console.log("  " + JSON.stringify(s));
}

// ---- 参考: muscle重複pickが実際に拒否されるか ----
player.inventory.equipment = [base, f2, f3, f4, f5].map(i => JSON.stringify(i));
player.crystals = 500;
const okDup = T.fuseEquipment({ src: "inv", idx: 0 }, refs, [
    { statIdx: 0, affixKey: "critHeal" },
    { statIdx: 0, affixKey: "rapidRegen" },
    { statIdx: 0, affixKey: null },
    { statIdx: 0, affixKey: "muscleHead" },
]);
console.log("\n== 検証: muscle重複pickの拒否 ==", okDup === false ? "正しく拒否された" : "!!! 通ってしまった");
// vamp(通常アフィックス)のpickも拒否されるか
const okVamp = T.fuseEquipment({ src: "inv", idx: 0 }, refs, [
    { statIdx: 0, affixKey: "vamp" },
    { statIdx: 0, affixKey: "rapidRegen" },
    { statIdx: 0, affixKey: null },
    { statIdx: 0, affixKey: null },
]);
console.log("== 検証: vamp(通常)pickの拒否 ==", okVamp === false ? "正しく拒否された" : "!!! 通ってしまった");
