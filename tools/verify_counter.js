const fs = require("fs");
const path = require("path");
const fakeEl = new Proxy({ style: new Proxy({}, { get: (t, p) => t[p] ?? (() => {}) }), classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, children: [] }, {
    get(t, p) { if (p in t) return t[p]; if (p === "innerHTML" || p === "textContent" || p === "value") return ""; if (p === "querySelector") return () => fakeEl; if (p === "querySelectorAll") return () => []; return () => {}; },
    set(t, p, v) { t[p] = v; return true; },
});
global.document = { querySelector: () => fakeEl, querySelectorAll: () => [], getElementById: () => fakeEl, createElement: () => fakeEl, createDocumentFragment: () => fakeEl, addEventListener() {}, body: fakeEl, documentElement: fakeEl };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.Howl = class { play() {} on() {} volume() { return this; } };
global.Howler = { volume() {} };
global.player = {
    name: "T", lvl: 95, cls: "warrior",
    stats: { hp: 50000, hpMax: 50000, atk: 50000, def: 500, atkSpd: 1, vamp: 0, critRate: 5, critDmg: 50 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    equipped: [], inventory: { equipment: [] },
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", playtime: 0, blessing: 1, inCombat: false, ngPlus: 0,
};
const files = ["balance.js", "balance_override.js", "i18n.js", "utility.js", "elements.js", "music.js", "equipment_icons.js", "enemy.js", "dungeon.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "../assets/js", f), "utf8")).join("\n;\n");
const wanted = ["saveData","objectValidation","playerLoadStats","continueExploring","addCombatLog","addDungeonLog","blacksmithReady","challengeReady","updateReplayButton","startCombat","engageBattle","fleeBattle","chestEvent","ignoreEvent","nothingEvent","blessEvent","warhornEvent","monarchEvent","treasureEvent","mimicBattle"];
const stubs = wanted.filter(name => !["const ", "let ", "var ", "function "].some(d => src.includes(d + name))).map(name => `${name} = () => false;`).join("\n");
const measure = `
for (const floor of [6, 60, 100]) {
    dungeon.progress.floor = floor;
    dungeon.settings.enemyScaling = bandCurseScaling(diffTierOfFloor(floor));
    generateRandomEnemy();
    const e = enemy.stats;
    const dmg = e ? (player.stats.atk * (player.stats.atk / (player.stats.atk + e.def))) : 0;
    const eHit = e ? (e.atk * (e.atk / (e.atk + player.stats.def))) : 0;
    console.log("floor" + floor + " | player.atk=" + player.stats.atk + " hpMax=" + player.stats.hpMax);
    console.log("  enemy: hpMax=" + e.hpMax + " def=" + e.def + " atk=" + e.atk);
    console.log("  P->E hit = " + Math.round(dmg) + " = " + (dmg / e.hpMax * 100).toFixed(1) + "% of enemyHP => " + (dmg >= e.hpMax ? "ONE-SHOT" : "no"));
    console.log("  E->P hit = " + Math.round(eHit) + " = " + (eHit / player.stats.hpMax * 100).toFixed(2) + "% of playerHP");
}
`;
eval(stubs + "\n" + src + "\n" + measure);
