// Verify batch-2 balance knobs + dynamic description text.
const fs = require("fs");
const path = require("path");

function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: {},
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null, onclick: null,
    };
}
const elements = new Map();
const getEl = (s) => { if (!elements.has(s)) elements.set(s, fakeEl()); return elements.get(s); };
global.document = {
    querySelector: (s) => getEl(s), querySelectorAll: () => [],
    getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(),
    body: fakeEl(), addEventListener() {},
};
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.Howl = class { constructor() { this._p = false; } play() { return 0; } pause() {} stop() {} unload() {} on() {} volume() { return this; } rate() { return this; } seek() { return this; } playing() { return this._p; } };

global.__playerStub = {
    name: "T", lvl: 100, cls: "warrior",
    stats: { hp: 100000, hpMax: 100000, atk: 5000, def: 500, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 50, dodge: 0, acc: 0 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, dodge: 0, acc: 0, nAtk: 0 }, equippedStats: {}, skills: [], combatBuffs: [],
    abilityCharges: {}, abilityCds: {}, abilityRecs: {}, abilityLoadout: [],
    equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    gold: 0, crystals: 999, difficulty: "normal", maxDiffTier: 9,
    playtime: 0, blessing: 1, inCombat: false, supporter: null,
};
global.dungeon = {
    progress: { floor: 20, floorLimit: 200, room: 1, roomLimit: 5 },
    settings: { enemyScaling: 1, enemyBaseLvl: 1, enemyLvlGap: 5 },
    statistics: { damageDealt: 0, damageTaken: 0, kills: 0, deaths: 0, runtime: 0 },
    status: { exploring: false, event: false, paused: false },
    action: 0, backlog: [], replayFloor: 0,
};

const read = (f) => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8");
const stubs = `
const saveData = () => {};
const objectValidation = () => {};
const showDungeon = () => {};
const updateInventoryLog = () => {};
const dimDungeon = () => {};
const undimDungeon = () => {};
const calculateStats = () => {};
`;

// ---- batch-2 overrides ----
const overrides = `
BAL.skills.remnantRazor = { dmg: 50, curHp: 9 };
BAL.skills.devastator = { dmg: 99, spd: 44 };
BAL.skills.adrenaline = { thresh: 50, spd: 80, dmg: 60 };
BAL.skills.momentum = { dmg: 7, max: 33 };
BAL.skills.glassCannon = { dmg: 60, hp: 40 };
BAL.skills.ironWill = { thresh: 60, red: 50 };
BAL.petrify = { stacks: 3, sec: 9, dmgTaken: 77, castStacks: 2, linkSec: 15 };
BAL.mech = { executeBelow: 55, cutsHits: 12 };
BAL.invuln = { attackCap: 9, piercePct: 33, adrenalineSec: 11, secondWindSec: 22 };
BAL.vamp = { statCap: 100, div: 10, cap: 9 };
BAL.surge = { windowSec: 42 };
BAL.expCurve = { growth: 2.0, flat: 500, incCap: 7 };
BAL.lvlGain = { hp: 99, atk: 88, def: 77, atkSpd: 0.5, critRate: 5, critDmg: 10 };
BAL.limits.levelCap = 250; BAL.limits.floorLimit = 999; BAL.limits.bossEvery = 10;
BAL.blessing.costBase = 1000; BAL.blessing.costScale = 100; BAL.blessing.costRate = 1;
BAL.blessing.gains = { hp: 55 };
BAL.chest = { mimic: 0, equip: 0, gold: 1, empty: 0, goldMin: 5, goldMax: 5 };
BAL.challenge = { statBoost: 2.0, skip: 9 };
BAL.abilityOverrides = { fireball: { cd: 1.25, uses: 9, vals: [777] } };
BAL.supporter.guardian.abDef = { s_slam: { cd: 2, uses: 9 } };
BAL.supporter.guardian.ab.bulwarkSec = 20; BAL.supporter.cleric.ab.blessingSec = 30;
BAL.supporter.guardian.ab.slamPct = 999;
BAL.diffTiers = { omega: { hp: 9.99 } };
// ---- batch-3 overrides ----
BAL.procCaps = { nAtk: 200, abDmg: 40, vengeance: 40, pen: 50, burstStacks: 5, hunterStacks: 20, afterimageMax: 0 };
BAL.dmgRoll = { min: 2, range: 0 };
BAL.playerAtkSpd = { cap: 3, floor: 0.1 };
BAL.blessingSplit = { offer: 0, nothing: 1 };
BAL.procFx = { burstFrag: 50, thornAtkDiv: 10 };
BAL.supporter.guardian.growth = 0.5;
BAL.supporter.guardian.atkSpd = 1.7; BAL.supporter.guardian.critRate = 33; BAL.supporter.guardian.critDmg = 77;
BAL.dungeonEvents.blacksmithChance = 0; BAL.dungeonEvents.challengeChance = 0;
BAL.dungeonEvents.weights = { blessing: 1, warhorn: 0, treasure: 0, enemy: 0, nothing: 0, monarch: 0 };
`;

const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "music.js", "eq_icons.js", "classes.js", "supporter.js", "combat.js", "enemy.js", "equipment.js", "player.js", "dungeon.js"];
const balSrc = read(files[0]);
const restSrc = files.slice(1).map(read).join("\n;\n");
const expose = `
;globalThis.__test = {
    ABILITIES, SUPPORTERS, skillDescText, diffDescText, supAbDescText,
    levelCap, petrifyDamageMult, vampLifestealPct, abilityEffectiveCd, abilityMaxUses,
    ENEMY_PHASE_EFFECTS, DIFFICULTY_MODES, AFFIXES, DIFFICULTY_TIERS,
    dealPlayerDamage, supporterSetup, dungeonEvent, combatNow,
    get enemy() { return enemy; }, set enemy(v) { enemy = v; },
    get dungeon() { return dungeon; },
    get player() { return player; },
};`;
eval(stubs + balSrc + overrides + restSrc + ";\nplayer = globalThis.__playerStub;\n" + expose);
const T = globalThis.__test;

let pass = 0, fail = 0;
const check = (cond, name, extra = "") => {
    if (cond) { pass++; console.log(`  ok  ${name}`); }
    else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};

// ---- dynamic text ----
const razorDesc = T.skillDescText("Remnant Razor");
check(razorDesc.includes("50") && razorDesc.includes("9"), "skillDescText: Remnant Razor uses BAL.skills", razorDesc);
const devDesc = T.skillDescText("Devastator");
check(devDesc.includes("99") && devDesc.includes("44"), "skillDescText: Devastator uses BAL.skills", devDesc);
const momDesc = T.skillDescText("Momentum");
check(momDesc.includes("231"), "skillDescText: Momentum maxDmg = 7*33 = 231", momDesc);
const swDesc = T.skillDescText("Second Wind");
check(swDesc.includes("22"), "skillDescText: Second Wind uses invuln.secondWindSec=22", swDesc);
const omegaDesc = T.diffDescText("omega");
check(omegaDesc.includes("899") && omegaDesc.includes("181-200"), "diffDescText: omega uses diffTiers hp=9.99", omegaDesc);
const normDesc = T.diffDescText("normal");
check(normDesc.includes("1-20"), "diffDescText: normal range", normDesc);
const slamDesc = T.supAbDescText("s_slam");
check(slamDesc.includes("999"), "supAbDescText: s_slam uses slamPct=999", slamDesc);
const bulDesc = T.supAbDescText("s_bulwark");
check(bulDesc.includes("20") && bulDesc.includes("50"), "supAbDescText: s_bulwark pct+sec", bulDesc);

// ---- ability overrides ----
check(T.ABILITIES.fireball.cd === 1.25 && T.ABILITIES.fireball.uses === 9 && T.ABILITIES.fireball.vals[0] === 777, "abilityOverrides: fireball", JSON.stringify({cd:T.ABILITIES.fireball.cd,uses:T.ABILITIES.fireball.uses,v:T.ABILITIES.fireball.vals}));
check(T.ABILITIES.cleave.cd === 3.2, "abilityOverrides: untouched ability keeps default", `cleave.cd=${T.ABILITIES.cleave.cd}`);

// ---- supporter abDef ----
const slamDef = T.SUPPORTERS.guardian.abilities.find(a => a.id === "s_slam");
check(slamDef.cd === 2 && slamDef.uses === 9, "supporter.abDef: s_slam", JSON.stringify(slamDef));

// ---- mech-driven descT ----
check(T.ABILITIES.execute.descT.includes("55"), "execute descT uses mech.executeBelow", T.ABILITIES.execute.descT);
check(T.ABILITIES.petrify.descT.includes("3 stacks") && T.ABILITIES.petrify.descT.includes("9s") && T.ABILITIES.petrify.descT.includes("77"), "petrify descT uses petrify knobs", T.ABILITIES.petrify.descT);
check(T.ABILITIES.thousand_cuts.descT.includes("12 hits"), "cuts descT uses mech.cutsHits", T.ABILITIES.thousand_cuts.descT);

// ---- limits / expCurve / vamp / petrify ----
check(T.levelCap() === 250, "limits.levelCap=250", T.levelCap());
check(T.dungeon.progress.floorLimit === 999, "limits.floorLimit on fresh dungeon", T.dungeon.progress.floorLimit);
check(T.vampLifestealPct() === 0, "vampLifestealPct with vamp=0", T.vampLifestealPct());
T.player.stats.vamp = 500;
check(T.vampLifestealPct() === 9, "vampLifestealPct capped at 9%", T.vampLifestealPct());
T.enemy = { stats: { hp: 100, hpMax: 100 }, petrifiedUntil: Date.now() + 99999 };
check(T.petrifyDamageMult() === 1.77, "petrifyDamageMult uses dmgTaken=77", T.petrifyDamageMult());

// ---- batch-3: full enumeration keeps defaults ----
check(T.ABILITIES.sanctuary.cd === 8 && T.ABILITIES.sanctuary.uses === 2, "abilityOverrides full-enum: sanctuary unchanged", `cd=${T.ABILITIES.sanctuary.cd}`);
check(T.DIFFICULTY_TIERS.find(d => d.key === "inferno").hp === 1.5, "diffTiers full-enum: inferno.hp unchanged");
check(T.AFFIXES.find(a => a.key === "atkPct").max === 10, "affixRanges full-enum: atkPct.max unchanged");
const healDef = T.SUPPORTERS.cleric.abilities.find(a => a.id === "s_heal");
check(healDef.cd === 16 && healDef.uses === 2, "abDef full-enum: s_heal unchanged");

// ---- batch-3: dmgRoll + procCaps via dealPlayerDamage ----
T.player.stats.critRate = -999; // force no crit for deterministic damage
T.enemy = { stats: { hp: 1e9, hpMax: 1e9, def: 5000, atk: 100, atkSpd: 1, critRate: 0, critDmg: 0, dodge: 0, acc: 0, vamp: 0 }, dodge: 0 };
T.player.equippedStats = { penPct: 999 }; // procCaps.pen=50 -> penFactor 0.5
let hpBefore = T.enemy.stats.hp;
T.dealPlayerDamage({ acc: 200 });
// dmg = 5000*(5000/(5000+5000*0.5)) = 3333.33 -> *2 (dmgRoll) = 6666.67 -> 6667
check(T.enemy.stats.hp === 1e9 - 6667, "dmgRoll + procCaps.pen", `drop=${1e9 - T.enemy.stats.hp}`);

T.enemy.stats.def = 0; // simplify: base dmg = 5000, x2 dmgRoll = 10000
T.player.equippedStats = { abDmg: 100 }; // cap 40
hpBefore = T.enemy.stats.hp;
T.dealPlayerDamage({ acc: 200 }); // 10000 * 1.4 = 14000
check(T.enemy.stats.hp === hpBefore - 14000, "procCaps.abDmg=40", `drop=${hpBefore - T.enemy.stats.hp}`);

T.player.equippedStats = { normAtkPct: 0, secretAtk: 0 }; T.player.bonusStats.nAtk = 300; // cap 200
hpBefore = T.enemy.stats.hp;
T.dealPlayerDamage({ normal: true, acc: 200 }); // 10000 * 3 = 30000
check(T.enemy.stats.hp === hpBefore - 30000, "procCaps.nAtk=200", `drop=${hpBefore - T.enemy.stats.hp}`);
T.player.bonusStats.nAtk = 0;

T.player.equippedStats = { vengeance: 100 }; // cap 40, hp half -> *1.2
T.player.stats.hp = T.player.stats.hpMax / 2;
hpBefore = T.enemy.stats.hp;
T.dealPlayerDamage({ acc: 200 }); // 10000 * 1.2 = 12000
check(T.enemy.stats.hp === hpBefore - 12000, "procCaps.vengeance=40", `drop=${hpBefore - T.enemy.stats.hp}`);
T.player.stats.hp = T.player.stats.hpMax;

T.player.equippedStats = { burst: 99 }; T.player.burstStacks = 5; // procCaps.burstStacks=5
hpBefore = T.enemy.stats.hp;
T.dealPlayerDamage({ normal: true, acc: 200 }); // main 10000 + 5 frags * (10000*50%) = 35000
check(T.player.burstStacks === 5, "procCaps.burstStacks cap=5", T.player.burstStacks);
check(T.enemy.stats.hp === hpBefore - 35000, "procFx.burstFrag=50%", `drop=${hpBefore - T.enemy.stats.hp}`);
T.player.burstStacks = 0;

T.player.equippedStats = {}; T.player.combatBuffs = [{ type: "afterimage", expire: T.combatNow() + 99999, pow: 10 }];
hpBefore = T.enemy.stats.hp;
T.dealPlayerDamage({ normal: true, acc: 200 }); // afterimageMax=0 -> no chains, main 10000 only
check(T.enemy.stats.hp === hpBefore - 10000, "procCaps.afterimageMax=0 blocks chains", `drop=${hpBefore - T.enemy.stats.hp}`);
T.player.combatBuffs = [];

// ---- batch-3: supporter growth + stat knobs ----
T.player.supporterId = "guardian"; T.player.lvl = 100;
T.supporterSetup();
const sup = T.player.supporter;
check(sup.stats.atkSpd === 1.7 && sup.stats.critRate === 43 && sup.stats.critDmg === 117, "supporter stat knobs (knob + gearEq add)", JSON.stringify({a:sup.stats.atkSpd,c:sup.stats.critRate,d:sup.stats.critDmg}));
const supHpExpect = Math.round(100000 * 1.3 * 1.4 * (1 + 0.5 * 99));
check(sup.stats.hpMax === supHpExpect, "supporter growth=0.5 at lvl100", `${sup.stats.hpMax} vs ${supHpExpect}`);
T.player.supporterId = null; T.player.supporter = null;

// ---- batch-3: blessingSplit ----
T.dungeon.action = 0; T.dungeon.status.exploring = true; T.dungeon.status.event = false;
T.dungeonEvent(); // offer=0 -> nothing branch
check(T.dungeon.status.event === false, "blessingSplit offer=0 -> nothing");
BAL.blessingSplit = { offer: 1, nothing: 0 };
T.dungeon.action = 0; T.dungeon.status.event = false;
T.dungeonEvent(); // offer=1 -> offer branch sets event
check(T.dungeon.status.event === true, "blessingSplit offer=1 -> offer");
T.dungeon.status.exploring = false; T.dungeon.status.event = false;

// textual check: playerAtkSpd knob is read in main.js (not loaded here)
const mainSrc = fs.readFileSync(path.join(__dirname, "assets/js", "main.js"), "utf8");
check(mainSrc.includes("BAL.playerAtkSpd"), "playerAtkSpd piped in main.js");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
