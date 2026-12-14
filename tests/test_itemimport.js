// Item-import contract: editor-emitted JSON survives normalizeImportedItem
// and applies correctly via applyEquipmentStats (incl. affix-tail alignment
// and cross-item special-affix dedup).
const fs = require("fs");
const path = require("path");
function fakeEl() {
    return { innerHTML: "", textContent: "", className: "", style: { setProperty() {}, removeProperty() {} }, dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [], scrollTop: 0, scrollHeight: 0, parentNode: null, onclick: null };
}
const elements = new Map();
const getEl = (s) => { if (!elements.has(s)) elements.set(s, fakeEl()); return elements.get(s); };
global.document = { querySelector: (s) => getEl(s), querySelectorAll: () => [], getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(), body: fakeEl(), addEventListener() {} };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.Howl = class { play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return false; } };
global.player = { lvl: 20, cls: "warrior",
    stats: { hp: 80000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    baseStats: { hp: 100, atk: 10, def: 5, atkSpd: 1, critRate: 5, critDmg: 150, vamp: 0, dodge: 0, acc: 0 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, thorns: 0, nAtk: 0, dodge: 0, acc: 0 },
    equippedStats: {}, skills: [], combatBuffs: [],
    equipped: [], inventory: { equipment: [] },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", supporter: null, hate: 0 };
global.dungeon = { settings: { enemyScaling: 1, enemyLvlGap: 5, enemyBaseLvl: 1 }, progress: { floor: 1 }, statistics: {}, status: { paused: false }, backlog: [] };

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8");
const stubs = `
const saveData = () => {}; const playerLoadStats = () => {}; const calculateStats = () => {};
var inventoryOpen = false; var sellConfirmOpen = false; var volumeOpen = false;
`;
const files = ["i18n.js", "utility.js", "elements.js", "balance.js", "equipment_icons.js", "equipment.js"];
const expose = `;globalThis.__t = { AFFIXES, SPECIAL_AFFIX_KEYS, ENHANCEABLE_STATS, normalizeImportedItem,
    importItemData, applyEquipmentStats, formatStatLine, itemName, itemIcon, goldEnhancePct, pickWeightedIndex };`;
eval(stubs + files.map(read).join("\n;\n") + expose);
const T = globalThis.__t;
let pass = 0, fail = 0;
const check = (c, n, x = "") => { if (c) { pass++; console.log("  ok  " + n); } else { fail++; console.log(`  FAIL ${n} ${x}`); } };

// ===== 1. editor-canonical JSON round-trips through normalizeImportedItem =====
const editorJson = JSON.stringify({
    category: "Sword", attribute: "Damage", type: "Weapon", rarity: "Heirloom",
    lvl: 100, tier: 10, value: 999999,
    customName: "断罪の剣", nameColor: 0, iconColor: 6,
    stats: [{ atk: 99999 }, { critRate: 30 }, { critDmg: 100 }, { vampThorns: 25 }, { hpTradeDmg: 20, hpRegen: 2 }],
    affixes: [{ key: "vampThorns", value: 25 }, { key: "hpTradeDmg", value: 20, pairKey: "hpRegen", pairValue: 2 }],
    tags: ["god"], goldStats: ["atk", "critDmg"], goldTier: 3, lvUps: 2, lvBase: 98, warded: true,
});
const item = T.normalizeImportedItem(JSON.parse(editorJson));
check(item !== null, "normalizeImportedItem accepts editor JSON");
check(item.stats.length === 5 && item.affixes.length === 2, "stats+affixes survive", JSON.stringify(item.stats));
check(item.affixes[1].pairKey === "hpRegen" && item.affixes[1].pairValue === 2, "pair affix survives");
check(item.gift === true && typeof item.uid === "string", "gift flag + uid assigned");
check(item.nameColor === 0 && item.iconColor === 6 && item.goldTier === 3, "colors/goldTier survive");
check(item.warded === true && item.lvUps === 2 && item.lvBase === 98, "warded/lvUps/lvBase survive");
check(item.goldStats.length === 2, "goldStats survive (present in stats)");

// ===== 2. importItemData pushes into inventory =====
const inv0 = player.inventory.equipment.length;
const got = T.importItemData(editorJson);
check(got !== null && player.inventory.equipment.length === inv0 + 1, "importItemData pushes to inventory");
check(typeof player.inventory.equipment[inv0] === "string", "inventory entry is JSON string");

// ===== 3. applyEquipmentStats applies stats incl. affix tail =====
// Base aggregation math only: unward after the survival check above — the
// ward affix boost itself is covered directly by test_affixes Test 7b.
item.warded = false;
player.equipped = [item];
T.applyEquipmentStats();
const es = player.equippedStats;
const goldMult = 1 + T.goldEnhancePct(item); // goldStats keys get gold enhance multiplier
check(Math.abs(es.atk - 99999 * 1.25 * goldMult) < 0.01, "atk applied w/ wProf x1.25 + goldMult", `${es.atk} vs ${99999*1.25*goldMult}`);
check(es.vampThorns === 25 * 1.25, "affix stat applied (also scaled)", es.vampThorns);
check(es.critDmg === 100 * 1.25 * goldMult, "goldStats stat boosted", es.critDmg);
check(es.hpRegen === 2 * 1.25, "pair stat applied", es.hpRegen);
check(es.hpTradeDmg === 20 * 1.25, "special affix applied", es.hpTradeDmg);
check(es.goldTier === undefined, "goldTier is not a stat");

// ===== 4. special-affix dedup across two equipped items =====
const item2 = JSON.parse(JSON.stringify(item));
item2.affixes = [{ key: "hpTradeDmg", value: 99, pairKey: "hpRegen", pairValue: 9 }];
item2.stats = [{ hpTradeDmg: 99, hpRegen: 9 }];
player.equipped = [item, item2];
T.applyEquipmentStats();
check(player.equippedStats.hpTradeDmg === 20 * 1.25, "dup special: first item wins", player.equippedStats.hpTradeDmg);
player.equipped = [];

// ===== 5. malformed input rejected =====
check(T.normalizeImportedItem(null) === null, "null rejected");
check(T.normalizeImportedItem({ type: "Weapon", rarity: "Rare", stats: [] }) === null, "empty stats rejected");
check(T.importItemData("not json") === null, "non-JSON rejected");
check(T.importItemData('{"stats":[{}]}') === null, "empty-stat-item rejected");

// ===== 6. dangerous keys stripped =====
const dirty = T.normalizeImportedItem(JSON.parse('{"type":"Weapon","rarity":"Rare","stats":[{"atk":10,"__proto__":5,"constructor":1}]}'));
check(dirty !== null && dirty.stats[0].atk === 10 && !Object.prototype.hasOwnProperty.call(dirty.stats[0], "__proto__"), "__proto__ key stripped");
check(dirty !== null && !Object.prototype.hasOwnProperty.call(dirty.stats[0], "constructor"), "constructor key stripped");

// ===== 7. slow affix: definition, registration, weighted roll, aggregation cap =====
const slowDef = T.AFFIXES.find(a => a.key === "slow");
check(slowDef !== undefined, "slow affix registered in AFFIXES");
check(slowDef && slowDef.min === 1 && slowDef.max === 8 && slowDef.w === 1, "slow min/max/weight correct", slowDef && `min${slowDef.min} max${slowDef.max} w${slowDef.w}`);
check(slowDef && JSON.stringify(slowDef.valueWeights) === JSON.stringify([18, 22, 16, 14, 12, 10, 6, 2]), "slow valueWeights table correct", slowDef && JSON.stringify(slowDef.valueWeights));
check(slowDef && slowDef.valueWeights.reduce((s, x) => s + x, 0) === 100, "valueWeights sum to 100");

// Deterministic bucket boundaries: cumulative cuts are 18/40/56/70/82/92/98/100.
// r * 100 landing just inside each bucket must yield that bucket's index.
const boundaries = [
    [0.0, 0], [0.1799, 0],      // value 1 (18%)
    [0.1801, 1], [0.3999, 1],   // value 2 (22%)
    [0.4001, 2], [0.5599, 2],   // value 3 (16%)
    [0.5601, 3], [0.6999, 3],   // value 4 (14%)
    [0.7001, 4], [0.8199, 4],   // value 5 (12%)
    [0.8201, 5], [0.9199, 5],   // value 6 (10%)
    [0.9201, 6], [0.9799, 6],   // value 7 (6%)
    [0.9801, 7], [0.9999, 7],   // value 8 (2%)
];
let boundaryOk = true, boundaryInfo = "";
const realRandom = Math.random;
for (const [r, expected] of boundaries) {
    Math.random = () => r;
    const got = T.pickWeightedIndex(slowDef.valueWeights);
    if (got !== expected) { boundaryOk = false; boundaryInfo = `r=${r} expected idx${expected} got idx${got}`; break; }
}
Math.random = realRandom;
check(boundaryOk, "weighted roll hits exact bucket boundaries", boundaryInfo);

// Statistical sanity (wide tolerance, guards against inverted/broken tables):
// over 20k rolls every bucket must be hit and frequencies must be ordered
// within design bands — bucket 1 most common, bucket 8 rarest.
Math.random = realRandom;
const freq = new Array(8).fill(0);
for (let i = 0; i < 20000; i++) freq[T.pickWeightedIndex(slowDef.valueWeights)]++;
const p = freq.map(f => f / 20000);
check(freq.every(f => f > 0), "all buckets hit over 20k rolls", JSON.stringify(freq));
check(p[1] > p[0] && p[0] > p[7] && p[7] < 0.05, "frequency ordering sane (2>1>>8)", p.map(x => x.toFixed(3)).join(","));
for (let v = 1; v <= 8; v++) {
    const expected = slowDef.valueWeights[v - 1] / 100;
    check(Math.abs(p[v - 1] - expected) < 0.02, `value ${v} within ±2% of design ${slowDef.valueWeights[v - 1]}%`, `got ${(p[v - 1] * 100).toFixed(2)}%`);
}

// Aggregation cap: two items with slow 30+30 must cap at 55 (BAL default)
const mkSlowItem = (v) => ({ type: "Armor", category: "Leather Armor", attribute: "Defense", rarity: "Epic", lvl: 10, tier: 1, value: 100,
    stats: [{ def: 5 }, { slow: v }], affixes: [{ key: "slow", value: v }], goldStats: [], goldTier: 0 });
player.equipped = [mkSlowItem(30), mkSlowItem(30)];
T.applyEquipmentStats();
check(player.equippedStats.slow === 55, "slow aggregation caps at 55", player.equippedStats.slow);
player.equipped = [mkSlowItem(20)];
T.applyEquipmentStats();
check(player.equippedStats.slow === 20, "slow below cap passes through", player.equippedStats.slow);
// Weapon proficiency scales slow like other affixes (warrior Sword = x1.25),
// and the cap applies AFTER that scaling
const mkSlowSword = (v) => ({ type: "Weapon", category: "Sword", attribute: "Damage", rarity: "Epic", lvl: 10, tier: 1, value: 100,
    stats: [{ atk: 5 }, { slow: v }], affixes: [{ key: "slow", value: v }], goldStats: [], goldTier: 0 });
player.equipped = [mkSlowSword(40)];
T.applyEquipmentStats();
check(player.equippedStats.slow === 50, "proficient weapon slow scaled x1.25 (40->50)", player.equippedStats.slow);
player.equipped = [mkSlowSword(50)];
T.applyEquipmentStats();
check(player.equippedStats.slow === 55, "post-scaling total caps at 55 (50x1.25=62.5)", player.equippedStats.slow);
player.equipped = [];

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
