// Hate system verification: hate values grow; share = hate/total (sums to 100%)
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
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.Howl = class { play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return false; } };
global.player = { lvl: 20, cls: "warrior",
    stats: { hp: 100000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: ["cleave"],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", maxDiffTier: 9, playtime: 0, blessing: 1, inCombat: false, supporter: null, hate: 0 };

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8");
const stubs = `
const saveData = () => {}; const playerLoadStats = () => {}; const objectValidation = () => {};
const refreshCombatHp = () => {}; const continueExploring = () => {};
var inventoryOpen = false; var sellConfirmOpen = false; var volumeOpen = false;
`;
const files = ["i18n.js", "utility.js", "elements.js", "music.js", "balance.js", "equipment_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "equipment.js", "dungeon.js"];
const expose = `;setVolume();globalThis.__t = { ABILITIES, useAbility, supporterHateShare, renderPlayerHateChip, dealPlayerDamage, supporterAttack, SUPPORTERS, AFFIXES, SPECIAL_AFFIX_KEYS,
    get enemy() { return enemy; }, get enemyDead() { return enemyDead; } };
    enemy = { name: "TestMob", stats: { hp: 1000000, hpMax: 1000000, atk: 100, def: 100, atkSpd: 1, vamp: 0, critRate: 0, critDmg: 0, dodge: 0, acc: 0 }, combatDebuffs: [], image: { name: "test" } };
    enemyDead = false;`;
eval(stubs + files.map(read).join("\n;\n") + expose);
const T = globalThis.__t;
let pass = 0, fail = 0;
const check = (c, n, x = "") => { if (c) { pass++; console.log("  ok  " + n); } else { fail++; console.log(`  FAIL ${n} ${x}`); } };
const close = (a, b, eps = 0.001) => Math.abs(a - b) < eps;

// --- setup: in combat, guardian supporter ---
player.inCombat = true;
player.hate = 0;
player.supporterId = "guardian";
player.supporter = { id: "guardian", hate: T.SUPPORTERS.guardian.hate, dead: false, tauntUntil: 0,
    stats: { hp: 100, hpMax: 100, atk: 50, def: 50, atkSpd: 1, dodge: 0, acc: 0 } };

// 1. ability hate values in the new bands (low 1-2 / mid 3-5 / high 6-9)
check(T.ABILITIES.cleave.hate === 3, "cleave.hate 3", T.ABILITIES.cleave.hate);
check(T.ABILITIES.sanctuary.hate === 9, "sanctuary.hate 9", T.ABILITIES.sanctuary.hate);
check(T.ABILITIES.godspeed.hate === 1, "godspeed.hate 1 (low)", T.ABILITIES.godspeed.hate);
check(Object.values(T.ABILITIES).every(a => typeof a.hate === "number" && a.hate >= 1 && a.hate <= 9), "all 30 hate in 1-9");

// 2. supporter start values: guardian high (20) cleric low (5), growth via hatePerAtk
check(T.SUPPORTERS.guardian.hate === 20 && T.SUPPORTERS.guardian.hatePerAtk === 4, "guardian 20/+4", JSON.stringify([T.SUPPORTERS.guardian.hate, T.SUPPORTERS.guardian.hatePerAtk]));
check(T.SUPPORTERS.cleric.hate === 5 && T.SUPPORTERS.cleric.hatePerAtk === 1, "cleric 5/+1");
// 開始share: guardian例外=supporterSetupで player.hate=0 → 100%、cleric=同値 → 50/50
check(T.SUPPORTERS.guardian.playerHateStart === 0, "guardian playerHateStart 0 -> 100% start");
check(T.SUPPORTERS.cleric.playerHateStart === 5, "cleric playerHateStart 5 -> 50/50 start");

// 3. guardian start: player hate 0 -> supporter draws everything
check(T.supporterHateShare() === 1, "guardian start -> supporter share 100%", T.supporterHateShare());
// 3b. cleric baseline: hate 5 vs player 5 -> 50/50
const savedSup = player.supporter, savedId = player.supporterId;
player.supporterId = "cleric";
player.supporter = { id: "cleric", hate: 5, dead: false, tauntUntil: 0, stats: { hp: 1 } };
player.hate = 5;
check(close(T.supporterHateShare(), 0.5), "cleric start -> 50/50", T.supporterHateShare());
player.supporter = savedSup; player.supporterId = savedId; player.hate = 0;

// 4. ability cast adds its hate value (cleave +3)
T.useAbility("cleave");
check(player.hate === 3, "cleave cast -> hate 3", player.hate);
check(close(T.supporterHateShare(), 20 / 23), "share 20/23 = 87%", T.supporterHateShare());

// 5. hateGain special affix multiplies gain (50% -> 3 becomes 4.5)
player.equippedStats.hateGain = 50;
player.abilityRecs.cleave = 0; player.abilityCharges.cleave = 4;
T.useAbility("cleave");
check(close(player.hate, 7.5), "hateGain +50% -> +4.5 (7.5)", player.hate);
delete player.equippedStats.hateGain;

// 6. no cap — repeated casts keep growing
for (let i = 0; i < 20; i++) { player.abilityRecs.cleave = 0; player.abilityCharges.cleave = 4; T.useAbility("cleave"); }
check(player.hate > 60, "no cap: hate grows past 60", player.hate);
check(close(T.supporterHateShare(), 20 / (20 + player.hate)), "share = hate/total", T.supporterHateShare());

// 7. normal attack adds +1 (hate.normalAtk)
player.hate = 10;
const rnd = Math.random; Math.random = () => 0.99;
T.dealPlayerDamage({ mult: 1, defScale: 1, normal: true });
check(close(player.hate, 11), "normal attack -> +1 hate", player.hate);
Math.random = rnd;

// 8. supporter attack grows its own hate by hatePerAtk
const sh0 = player.supporter.hate;
T.supporterAttack();
check(close(player.supporter.hate, sh0 + 4), "supporter attack -> +4 hate", player.supporter.hate);

// 9. taunt still forces 100%; dead supporter -> 0
player.supporter.tauntUntil = Date.now() + 99999;
check(T.supporterHateShare() === 1, "taunt -> share 1");
player.supporter.tauntUntil = 0;
player.supporter.dead = true;
check(T.supporterHateShare() === 0, "dead supporter -> share 0");
player.supporter.dead = false;

// 10. hateDmg: scales by player's target share (hate 11 vs sup 24 -> player ~31%)
// normal:false = ability hit (no hate drift between the two calls)
player.hate = 11; player.supporter.hate = 24;
player.equippedStats = {};
const rnd2 = Math.random; Math.random = () => 0.99;
const d0 = T.dealPlayerDamage({ mult: 1, defScale: 1, normal: false });
player.equippedStats = { hateDmg: 50 };
const d1 = T.dealPlayerDamage({ mult: 1, defScale: 1, normal: false });
const pShare = 1 - 24 / 35;
check(close(d1.damage / d0.damage, 1 + 0.5 * pShare, 0.01), "hateDmg scales by player share", d1.damage / d0.damage);
Math.random = rnd2;
player.equippedStats = {};

// 11. hateGain is a SPECIAL affix (non-stacking), hateDmg too
check(T.SPECIAL_AFFIX_KEYS.has("hateGain"), "hateGain is special");
check(T.SPECIAL_AFFIX_KEYS.has("hateDmg"), "hateDmg is special");
check(T.AFFIXES.find(a => a.key === "hateGain").w === 0.35, "hateGain w=0.35");

// 12. player chip shows own share% (= target chance)
player.hate = 10; player.supporter.hate = 20; player.supporter.dead = false;
T.renderPlayerHateChip();
check(elements.get("#player-hate-chip").innerHTML === "HT 33%", "chip: player share HT 33%", elements.get("#player-hate-chip").innerHTML);
player.supporter.dead = true;
T.renderPlayerHateChip();
check(elements.get("#player-hate-chip").innerHTML === "HT 100%", "chip: dead sup -> HT 100%", elements.get("#player-hate-chip").innerHTML);
player.supporter.dead = false;

// 13. corrupt hate can't NaN the share
player.hate = -99;
check(Number.isFinite(T.supporterHateShare()), "negative hate -> finite share");
player.hate = 0;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
