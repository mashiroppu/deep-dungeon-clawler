// Ally-target abilities: pure heal/buff casts can target the supporter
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
    stats: { hp: 80000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: ["sanctuary", "cleave"],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "normal", maxDiffTier: 9, playtime: 0, blessing: 1, inCombat: false, supporter: null, hate: 0 };

const read = (f) => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8");
const stubs = `
const saveData = () => {}; const playerLoadStats = () => {}; const objectValidation = () => {};
const refreshCombatHp = () => {}; const continueExploring = () => {};
var inventoryOpen = false; var sellConfirmOpen = false; var volumeOpen = false;
`;
const files = ["i18n.js", "utility.js", "elements.js", "music.js", "balance.js", "eq_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "equipment.js", "dungeon.js"];
const expose = `;setVolume();globalThis.__t = { ABILITIES, runAbilityFx, useAbility, supporterTakeHit, dealSupporterDamage, dealPlayerDamage, supporterDmgMult, supporterBuffMult,
    pushSupporterBuff, useSupporterAbility, requestAbilityCast, requestSupporterCast, clearAllyTargeting, combatSecondTick, SUPPORTERS,
    gearSlowMult, enemyAtkSpdEff,
    get pendingAllyAbility() { return pendingAllyAbility; },
    get enemy() { return enemy; }, get enemyDead() { return enemyDead; } };
    enemy = { name: "TestMob", stats: { hp: 1000000, hpMax: 1000000, atk: 100, def: 100, atkSpd: 1, vamp: 0, critRate: 0, critDmg: 0, dodge: 0, acc: 0 }, combatDebuffs: [], image: { name: "test" } };
    enemyDead = false;`;
eval(stubs + files.map(read).join("\n;\n") + expose);
const T = globalThis.__t;
let pass = 0, fail = 0;
const check = (c, n, x = "") => { if (c) { pass++; console.log("  ok  " + n); } else { fail++; console.log(`  FAIL ${n} ${x}`); } };
const close = (a, b, eps = 0.001) => Math.abs(a - b) < eps;

// --- setup: in combat, cleric supporter ---
player.inCombat = true;
player.hate = 0;
player.supporterId = "cleric";
player.supporter = { id: "cleric", hate: 5, dead: false, tauntUntil: 0, buffs: [], shield: 0,
    abilityCds: {}, abilityRecs: {}, abilityCharges: {},
    stats: { hp: 400, hpMax: 1000, atk: 50, def: 50, atkSpd: 1, critRate: 5, critDmg: 50, dodge: 0, acc: 0 } };

// 1. ally flags: pure heal/buff abilities only — hybrids (dmg+heal/buff) excluded
["sanctuary", "shield_wall", "mana_shield", "godspeed", "aegis_oath"].forEach(id =>
    check(T.ABILITIES[id].ally === true, `${id}.ally = true`));
["cleave", "undying_oath", "fan_of_knives", "deadly_precision", "dragon_thrust", "afterimage", "holy_strike", "thorns_nova", "warcry", "judgment_counter"].forEach(id =>
    check(T.ABILITIES[id].ally !== true, `${id}.ally falsy (hybrid/attack/excluded)`));
check(T.SUPPORTERS.cleric.abilities.find(a => a.id === "s_heal").ally === true, "s_heal.ally = true");
check(T.SUPPORTERS.cleric.abilities.find(a => a.id === "s_blessing").ally === true, "s_blessing.ally = true");
check(T.SUPPORTERS.guardian.abilities.every(a => a.ally !== true), "guardian abilities self-only");

// 2. runAbilityFx target routing: heal -> supporter heals (own hpMax), player untouched
const pHp0 = player.stats.hp, sHp0 = player.supporter.stats.hp;
T.runAbilityFx(T.ABILITIES.sanctuary, 1, m => m, "supporter");
check(player.supporter.stats.hp > sHp0, "sanctuary->supporter: sup HP up", `${sHp0} -> ${player.supporter.stats.hp}`);
check(close(player.supporter.stats.hp, sHp0 + 300), "heal = sup hpMax*30%", player.supporter.stats.hp);
check(player.stats.hp === pHp0, "player HP untouched");
check(player.supporter.shield === 200, "shield = sup hpMax*20%", player.supporter.shield);
check(player.supporter.buffs.some(b => b.type === "reflectPct"), "reflectPct buff on supporter");
check((player.shield || 0) === 0, "player shield untouched");

// 3. same cast on player keeps old behavior
T.runAbilityFx(T.ABILITIES.sanctuary, 1, m => m, "player");
check(player.stats.hp > pHp0, "sanctuary->player: player HP up");
check(player.shield === 20000, "player shield = own hpMax*20%", player.shield);

// 4. fallback: dead supporter target -> effects land on player
player.supporter.dead = true;
player.stats.hp = 100; player.shield = 0;
const pHp1 = player.stats.hp;
T.runAbilityFx(T.ABILITIES.sanctuary, 1, m => m, "supporter");
check(player.stats.hp > pHp1 && player.shield === 20000, "dead supporter -> falls back to player", `${player.stats.hp}/${player.shield}`);
player.supporter.dead = false; player.shield = 0;

// 5. supporterTakeHit: shield absorbs mitigated damage first
player.supporter.buffs = [];
player.supporter.shield = 100; player.supporter.stats.hp = 400;
const res = T.supporterTakeHit(150, 0);
check(player.supporter.shield === 0 && player.supporter.stats.hp === 350, "shield absorbs 100 then hp -50", `${player.supporter.shield}/${player.supporter.stats.hp}`);

// 6. supporter reflectPct buff reflects damage (sanctuary's reflect, add=40 => 40%)
player.supporter.buffs = [];
T.pushSupporterBuff("reflectPct", 1, 10, 40);
const eHp0 = T.enemy.stats.hp;
T.supporterTakeHit(100, 0);
check(T.enemy.stats.hp === eHp0 - 40, "supporter reflect 40% -> enemy -40", eHp0 - T.enemy.stats.hp);
player.supporter.buffs = player.supporter.buffs.filter(b => b.type !== "reflectPct");

// 7. atkMult buff scales supporter damage
// Two independent damage rolls each carry ±10% variance and a crit flip, so
// comparing raw rolls flakes (~3%: high unbuffed roll vs low buffed roll).
// Pin Math.random for both rolls — variance constant, crit outcome identical
// for both — making the ratio exactly the atkMult multiplier.
const _rand7 = Math.random;
Math.random = () => 0.5;
const d0 = T.dealSupporterDamage(1);
T.pushSupporterBuff("atkMult", 1.5, 10);
const d1 = T.dealSupporterDamage(1);
Math.random = _rand7;
check(d1.damage > d0.damage * 1.3, "atkMult x1.5 boosts sup damage", `${d0.damage} -> ${d1.damage}`);
check(close(T.supporterBuffMult("atkMult"), 1.5), "supporterBuffMult reads buff");
player.supporter.buffs = [];

// 8. supporterDmgMult: only damageTakenMult applies (typed migration)
T.pushSupporterBuff("damageTakenMult", 0.5, 10);
check(close(T.supporterDmgMult(), 0.5), "damageTakenMult halves taken", T.supporterDmgMult());
T.pushSupporterBuff("atkMult", 0.5, 10);
check(close(T.supporterDmgMult(), 0.5), "atkMult does NOT reduce taken", T.supporterDmgMult());
player.supporter.buffs = [];

// 9. s_heal target routing (supporter heals own hpMax*, player heals own hpMax*)
player.supporter.stats.hp = 100; player.stats.hp = 100;
T.useSupporterAbility("s_heal", "supporter");
check(player.supporter.stats.hp === 450, "s_heal->sup: 100 + 35%*1000", player.supporter.stats.hp);
check(player.stats.hp === 100, "s_heal->sup: player untouched");
player.supporter.abilityRecs.s_heal = 0; player.supporter.abilityCharges.s_heal = 2; // rec/cd reset for repeat cast
T.useSupporterAbility("s_heal", "player");
check(player.stats.hp === 100 + 35000, "s_heal->player: 100 + 35%*100000", player.stats.hp);

// 10. s_blessing target=supporter -> s.buffs atkMult
player.supporter.abilityRecs.s_blessing = 0; player.supporter.abilityCharges.s_blessing = 1;
T.useSupporterAbility("s_blessing", "supporter");
check(player.supporter.buffs.some(b => b.type === "atkMult" && close(b.mult, 1.2)), "s_blessing->sup: atkMult x1.2");
player.supporter.buffs = [];

// 11. requestAbilityCast: non-ally casts directly; ally+supporter enters targeting
T.requestAbilityCast("cleave");
check(T.pendingAllyAbility === null, "non-ally cast -> no targeting mode");
T.requestAbilityCast("sanctuary");
check(T.pendingAllyAbility && T.pendingAllyAbility.id === "sanctuary" && T.pendingAllyAbility.side === "player", "sanctuary -> targeting mode");
T.requestAbilityCast("sanctuary"); // re-click = cancel
check(T.pendingAllyAbility === null, "re-click cancels targeting");
player.supporter.dead = true;
T.requestAbilityCast("sanctuary");
check(T.pendingAllyAbility === null, "dead supporter -> direct self-cast, no mode");
check(player.stats.hp > 0, "self-cast applied");
player.supporter.dead = false;

// 12. requestSupporterCast: s_heal always offers 2 targets
player.supporter.abilityRecs.s_heal = 0; player.supporter.abilityCharges.s_heal = 2; // rec reset so ready gate passes
T.requestSupporterCast("s_slam");
check(T.pendingAllyAbility === null, "non-ally supporter ability -> direct");
T.requestSupporterCast("s_heal");
check(T.pendingAllyAbility && T.pendingAllyAbility.side === "supporter", "s_heal -> targeting mode");
T.clearAllyTargeting();

// 13. combatSecondTick ticks supporter hot
player.supporter.hot = { dps: 50, ticks: 3 };
player.supporter.stats.hp = 100;
T.combatSecondTick();
check(player.supporter.stats.hp === 150 && player.supporter.hot.ticks === 2, "sup hot ticks +50", `${player.supporter.stats.hp}/${player.supporter.hot.ticks}`);

// 14. legacy untyped buffs still read as damageTakenMult
player.supporter.buffs = [{ mult: 0.5, expire: Date.now() + 9999 }];
check(close(T.supporterDmgMult(), 0.5), "legacy {mult} buff = damageTakenMult");
player.supporter.buffs = [];

// 15. always-hit: leftover dodge/acc fields (legacy saves) are ignored — attacks never miss
T.enemy.stats.dodge = 50; T.enemy.dodge = 20; T.enemy.stats.acc = 50;
player.stats.acc = 0;
check(T.dealSupporterDamage(1).dodged === false, "supporter attack always hits (enemy dodge ignored)");
check(T.dealPlayerDamage({ mult: 0.01 }).dodged === false, "player attack always hits (enemy dodge ignored)");
check(T.ABILITIES.cleave.acc === undefined, "ability defs have no acc field");

// 16. gear slow affix: permanent enemy ATK.SPD reduction, capped at 55%
player.equippedStats = player.equippedStats || {};
player.equippedStats.slow = 0;
check(close(T.gearSlowMult(), 1), "no slow gear = no reduction");
player.equippedStats.slow = 30;
check(close(T.gearSlowMult(), 0.7), "slow 30 = x0.7 enemy atk spd");
player.equippedStats.slow = 999;
check(close(T.gearSlowMult(), 0.45), "slow over cap clamps at 55% (x0.45)");
player.equippedStats.slow = 55;
check(close(T.gearSlowMult(), 0.45), "slow exactly at cap = x0.45");

// enemyAtkSpdEff combines gear slow multiplicatively with debuffs/momentum
player.equippedStats.slow = 30;
T.enemy.stats.atkSpd = 2;
T.enemy.momentumSpd = 0;
T.enemy.combatDebuffs = [];
check(close(T.enemyAtkSpdEff(), 2 * 0.7), "enemyAtkSpdEff = base x slow mult (no debuff/momentum)", T.enemyAtkSpdEff());
T.enemy.combatDebuffs = [{ type: "atkSpdMult", mult: 0.5, expire: Date.now() + 60000 }];
check(close(T.enemyAtkSpdEff(), 2 * 0.7 * 0.5), "multiplicative with atkSpd debuff", T.enemyAtkSpdEff());
T.enemy.momentumSpd = 0.3;
check(close(T.enemyAtkSpdEff(), 2 * 0.7 * 0.5 * 1.3), "multiplicative with momentum ramp", T.enemyAtkSpdEff());
// enemy attack interval scales up inversely: 30% slow on 2.0 atkSpd = 1000/1.4 ≈ 714ms vs 500ms base
check(close(1000 / T.enemyAtkSpdEff(), 1000 / (2 * 0.7 * 0.5 * 1.3)), "attack interval widened by slow factor");
player.equippedStats.slow = 0;
T.enemy.combatDebuffs = [];
T.enemy.momentumSpd = 0;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
