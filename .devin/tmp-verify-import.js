// tmp-verify-import.js — 合成済みヘルムJSONがnormalizeImportedItemを通るか実際に検証し、
// 受理される保証付きのペースト用文字列を出力する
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
global.player = { inventory: { equipment: [] }, equipped: [] };
for (const n of ["sfxDeny", "sfxEquip", "sfxConfirm", "sfxOpen", "sfxSell", "sfxDecline", "sfxItem"]) global[n] = { play() {}, pause() {}, currentTime: 0 };
const files = ["balance.js", "balance-override.js", "i18n.js", "utility.js", "elements.js", "eq_icons.js", "enemy.js", "combat.js", "classes.js", "equipment.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");
src += `\nvar inventoryOpen = false;`;
src += `\n;globalThis.__test = { normalizeImportedItem };`;
eval(src);
const T = globalThis.__test;

// ---- 合成結果ヘルム（実際のfuseEquipmentの出力そのまま） ----
const fusedHelm = {
    category: "Great Helm", attribute: "Defense", type: "Helmet", rarity: "Heirloom",
    lvl: 500, tier: 14, value: 3369024,
    stats: [
        { atk: 2011 }, { hp: 2616 },
        { hp: 921 }, { def: 1450 }, { atk: 756 }, { def: 1400 },
        { critDmg: 12.7 }, { penPct: 6.2 }, { vamp: 2.2 }, { abDmg: 14.6 }, { cdr: 9.7 },
        { muscleHead: 62.4, muscleHeadTaken: 25 },
        { saDmgUp: 1 },
        { critHeal: 11.2 },
        { rapidRegen: 0.14 },
    ],
    affixes: [
        { key: "critDmg", value: 12.7, pairKey: null, pairValue: null },
        { key: "penPct", value: 6.2, pairKey: null, pairValue: null },
        { key: "vamp", value: 2.2, pairKey: null, pairValue: null },
        { key: "abDmg", value: 14.6, pairKey: null, pairValue: null },
        { key: "cdr", value: 9.7, pairKey: null, pairValue: null },
        { key: "muscleHead", value: 62.4, pairKey: "muscleHeadTaken", pairValue: 25 },
        { key: "saDmgUp", value: 1, super: true },
        { key: "critHeal", value: 11.2, pairKey: null, pairValue: null },
        { key: "rapidRegen", value: 0.14, pairKey: null, pairValue: null },
    ],
    fusedStats: 4,
    fused: true,
};

// ---- 検証1: importの形式 ({version, items}) でJSON化→parse→normalize ----
const payload = JSON.stringify({ version: 1, items: [fusedHelm] });
const parsed = JSON.parse(payload);
const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.items) ? parsed.items : []);
let accepted = 0, rejected = 0;
list.forEach(raw => {
    const item = T.normalizeImportedItem(raw);
    if (item) {
        accepted++;
        console.log("== normalize結果: 受理 ==");
        console.log("  stats行数:", item.stats.length, "/ affixes:", item.affixes.length);
        console.log("  fused:", item.fused, "/ fusedStats:", item.fusedStats, "/ tier:", item.tier);
        console.log("  super保持:", item.affixes.filter(a => a.super).map(a => a.key).join(",") || "なし");
        console.log("  uid:", item.uid, "(インポート時に新規採番される)");
    } else {
        rejected++;
        console.log("== normalize結果: 拒否 !!! ==");
    }
});
console.log("\n受理:", accepted, "拒否:", rejected);

// ---- 検証2: ユーザーが前回貼ったであろう手書きJSONの診断 — ありがちな失敗の検出 ----
// (a) コードフェンス付きペースト
try { JSON.parse("```json\n" + payload + "\n```"); console.log("\nfence付き: parse通る?!"); }
catch (e) { console.log("\nfence付きペースト: JSON.parse失敗 —", e.message.slice(0, 60), "← これが原因なら```jsonと```を除いて貼れば通る"); }

// ---- 出力: そのまま貼れる最終文字列 ----
console.log("\n== 以下がペースト用JSON（{version,items}形式 — 配列形式でも通る） ==\n");
console.log(JSON.stringify(JSON.parse(payload), null, 1));
