// Extend test_affixes.js: expose new internals + append special/super affix tests
const fs = require("fs");
let s = fs.readFileSync("test_affixes.js", "utf8");
const CRLF = s.includes("\r\n");
const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);
const rep = (a, b) => {
    a = nl(a); b = nl(b);
    if (!s.includes(a)) throw new Error("NOT FOUND: " + JSON.stringify(a.slice(0, 80)));
    s = s.split(a).join(b);
};

// ---- 1. widen the __test exposure ----
rep(`    rollAffixes, applyEquipmentStats, enemyAttack, setVolume, generateRandomEnemy, dealPlayerDamage,`,
`    rollAffixes, applyEquipmentStats, enemyAttack, setVolume, generateRandomEnemy, dealPlayerDamage,
    combatSecondTick, abilityMaxUses, playerCritRate, spawnDamageNumber, hateWrite,
    get combatSeconds() { return combatSeconds; },
    set combatSeconds(v) { combatSeconds = v; },
    get SUPER_AFFIXES() { return SUPER_AFFIXES; },
    get SUPER_AFFIX_KEYS() { return SUPER_AFFIX_KEYS; },`);

// ---- 2. append the new test blocks before the PASS summary ----
rep(`console.log(\`\\nPASS: \${passed} assertions\`);`,
`// =====================================================================
// Special affixes (poison/moody/chargeBrake/startDash/decoy/muscleHead)
// and the super affix system
// =====================================================================

// ---------- Registration ----------
console.log("Test 7: six special affixes registered; chargeBrake is Weapon-only");
{
    const SPEC = {
        poison: { min: 1, max: 3 }, moody: { min: 15, max: 45 },
        chargeBrake: { min: 25, max: 75 }, startDash: { min: 15, max: 45 },
        decoy: { min: 2, max: 6 }, muscleHead: { min: 15, max: 45 },
    };
    for (const k in SPEC) {
        const a = T.AFFIXES.find(x => x.key === k);
        ok(a, k + " exists in AFFIXES");
        ok(a.min === SPEC[k].min && a.max === SPEC[k].max, k + " band " + a.min + "-" + a.max);
        ok(T.SPECIAL.has(k), k + " is SPECIAL (slot-excluded)");
    }
    const cb = T.AFFIXES.find(x => x.key === "chargeBrake");
    ok(Array.isArray(cb.types) && cb.types.length === 1 && cb.types[0] === "Weapon", "chargeBrake restricted to Weapon");
    const mh = T.AFFIXES.find(x => x.key === "muscleHead");
    ok(mh.pair && mh.pair.key === "muscleHeadTaken", "muscleHead carries FRAGILE pair");
}

console.log("Test 8: chargeBrake never rolls on non-Weapon gear");
{
    const saved = T.AFFIXES.map(a => ({ a, w: a.w }));
    T.AFFIXES.forEach(a => { a.w = (a.key === "chargeBrake") ? 1 : 0; });
    const armor = { rarity: "Legendary", type: "Armor", stats: [], affixes: [] };
    T.rollAffixes(armor);
    T.AFFIXES.forEach(a => { a.w = saved.find(x => x.a === a).w; });
    ok(!armor.affixes.some(x => x.key === "chargeBrake"), "no chargeBrake on Armor");
    const wep = { rarity: "Legendary", type: "Weapon", stats: [], affixes: [] };
    T.AFFIXES.forEach(a => { a.w = (a.key === "chargeBrake") ? 1 : 0; });
    T.rollAffixes(wep);
    T.AFFIXES.forEach(a => { a.w = saved.find(x => x.a === a).w; });
    ok(wep.affixes.some(x => x.key === "chargeBrake"), "chargeBrake rolls on Weapon");
}

console.log("Test 9: decoy Heirloom does not inflate the interval (lower is stronger)");
{
    const saved = T.AFFIXES.map(a => ({ a, w: a.w }));
    T.AFFIXES.forEach(a => { a.w = (a.key === "decoy") ? 1 : 0; });
    const eq = { rarity: "Heirloom", type: "Armor", stats: [], affixes: [] };
    T.rollAffixes(eq);
    T.AFFIXES.forEach(a => { a.w = saved.find(x => x.a === a).w; });
    const af = eq.affixes.find(x => x.key === "decoy");
    ok(af && af.value <= 6, "decoy interval stays <= 6 on Heirloom (got " + (af && af.value) + ")");
}

// ---------- Supers ----------
console.log("Test 10: 17 super affixes registered with unique keys");
{
    ok(T.SUPER_AFFIXES.length === 17, "17 supers (got " + T.SUPER_AFFIXES.length + ")");
    const keys = T.SUPER_AFFIXES.map(a => a.key);
    ok(new Set(keys).size === 17, "super keys unique");
    ok(keys.every(k => k.startsWith("sa")), "all super keys sa-prefixed");
    ok(!keys.some(k => T.SPECIAL.has(k)), "super keys absent from SPECIAL_AFFIX_KEYS (no slot interplay)");
}

console.log("Test 11: same super dedupes across equipped items");
{
    const mkSuper = () => ({
        type: "Armor", rarity: "Legendary", lvl: 1, tier: 1, value: 0,
        stats: [{ hp: 10 }, { saDmgUp: 1 }],
        affixes: [{ key: "saDmgUp", value: 1, super: true }],
        uid: "eq_sa_" + Math.random().toString(36).slice(2, 8),
    });
    player.equipped = [mkSuper(), mkSuper()];
    T.applyEquipmentStats();
    ok(player.equippedStats.saDmgUp === 1, "two SLAY items aggregate once (got " + player.equippedStats.saDmgUp + ")");
    player.equipped = [];
    T.applyEquipmentStats();
}

// ---------- Live damage behaviors ----------
console.log("Test 12: SLAY +33% / MUSCLE +X% / CANNON ability +50%");
{
    const rand = Math.random;
    Math.random = () => 0.99; // no procs, no crits
    try {
        T.enemyDead = false;
        T.enemy = { name: "T", lvl: 1, mods: [], stats: { hp: 1e12, hpMax: 1e12, atk: 0, def: 0, atkSpd: 99, vamp: 0, critRate: 0, critDmg: 50 }, combatDebuffs: [], rewards: {} };
        player.stats.atk = 5000; player.stats.critRate = 0; player.combatBuffs = [];
        player.chargeBrakeStacks = 0; player.chargeBrakeEmpowered = false;

        player.equippedStats = {};
        let out = T.dealPlayerDamage({});
        ok(out.damage === 10000, "baseline 10000 (got " + out.damage + ")");

        player.equippedStats = { saDmgUp: 1 };
        out = T.dealPlayerDamage({});
        ok(out.damage === 13300, "SLAY -> 13300 (got " + out.damage + ")");

        player.equippedStats = { muscleHead: 20 };
        out = T.dealPlayerDamage({});
        ok(out.damage === 12000, "MUSCLE 20 -> 12000 (got " + out.damage + ")");

        // CANNON: normal hits unchanged, ability hits +50%
        player.equippedStats = { saSlowPower: 1 };
        out = T.dealPlayerDamage({});
        ok(out.damage === 10000, "CANNON normal hit unchanged (got " + out.damage + ")");
        out = T.dealPlayerDamage({ mult: 2 });
        ok(out.damage === 30000, "CANNON ability x2 -> +50% -> 30000 (got " + out.damage + ")");
        player.equippedStats = {};
    } finally { Math.random = rand; }
}

console.log("Test 13: charge brake — 6 attacks empower the 7th");
{
    const rand = Math.random;
    Math.random = () => 0.99;
    try {
        T.enemyDead = false;
        T.enemy = { name: "T", lvl: 1, mods: [], stats: { hp: 1e12, hpMax: 1e12, atk: 0, def: 0, atkSpd: 99, vamp: 0, critRate: 0, critDmg: 50 }, combatDebuffs: [], rewards: {} };
        player.stats.atk = 5000; player.stats.critRate = 0; player.combatBuffs = [];
        player.equippedStats = { chargeBrake: 50 };
        player.chargeBrakeStacks = 0; player.chargeBrakeEmpowered = false;

        for (let i = 1; i <= 6; i++) {
            const out = T.dealPlayerDamage({});
            ok(out.damage === 10000, "hit " + i + " unempowered (got " + out.damage + ")");
        }
        ok(player.chargeBrakeEmpowered === true, "empowered flag set after 6th charge");
        const emp = T.dealPlayerDamage({});
        ok(emp.damage === 15000, "7th hit +50% -> 15000 (got " + emp.damage + ")");
        ok(player.chargeBrakeEmpowered === false, "empowerment consumed");
        ok(player.chargeBrakeStacks === 1, "the empowered hit starts the next cycle (stacks " + player.chargeBrakeStacks + ")");
        player.equippedStats = {};
    } finally { Math.random = rand; }
}

console.log("Test 14: poison proc applies a 5-tick DoT of X% enemy max HP");
{
    const rand = Math.random;
    Math.random = () => 0.5; // poison chance 33% -> 0.5*100=50 fails... force below
    Math.random = () => 0.1; // 10 < 33 -> procs; also forces crit? critRate 0 so no
    try {
        T.enemyDead = false;
        T.enemy = { name: "T", lvl: 1, mods: [], stats: { hp: 100000, hpMax: 100000, atk: 0, def: 0, atkSpd: 99, vamp: 0, critRate: 0, critDmg: 50 }, combatDebuffs: [], rewards: {} };
        player.stats.atk = 100; player.stats.critRate = 0; player.combatBuffs = [];
        player.equippedStats = { poison: 2 };
        player.chargeBrakeStacks = 0;
        T.dealPlayerDamage({});
        ok(T.enemy.affixPoison && T.enemy.affixPoison.ticks === 5, "poison applied with 5 ticks");
        ok(T.enemy.affixPoison.dps === 2000, "dps 2% of 100000 = 2000 (got " + T.enemy.affixPoison.dps + ")");
        player.equippedStats = {};
    } finally { Math.random = rand; }
}

// ---------- Supers: rate/uses/hate ----------
console.log("Test 15: DEADEYE crit 100 / OVERSTOCK +1 use");
{
    player.equippedStats = {};
    ok(T.playerCritRate() === Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 100), player.stats.critRate), "baseline crit rate unchanged");
    player.equippedStats = { saCritFull: 1 };
    ok(T.playerCritRate() === 100, "DEADEYE pins crit at 100");
    player.equippedStats = {};
    const baseUses = T.abilityMaxUses("cleave");
    player.equippedStats = { saAbUse: 1 };
    ok(T.abilityMaxUses("cleave") === baseUses + 1, "OVERSTOCK adds exactly 1 use");
    player.equippedStats = {};
}

console.log("Test 16: MAGNET pins hate writes at 100");
{
    player.equippedStats = {};
    ok(T.hateWrite(5) === 5, "hate passthrough without MAGNET");
    player.equippedStats = { saHateFix: 1 };
    ok(T.hateWrite(5) === 100 && T.hateWrite(400) === 100, "MAGNET pins low AND high writes to 100");
    player.equippedStats = {};
}

// ---------- enemyAttack: BULWARK / FRAGILE / FORTITUDE / decoy ----------
console.log("Test 17: enemyAttack honors super/affix mitigation chain");
{
    const rand = Math.random;
    Math.random = () => 0.5;
    try {
        T.dungeon.statistics = {};
        T.enemyDead = false; T.playerDead = false;
        T.enemy = { name: "T", type: "normal", lvl: 1, mods: [], stats: { hp: 1e12, hpMax: 1e12, atk: 10000, def: 0, atkSpd: 99, vamp: 0, critRate: 0, critDmg: 100 }, combatDebuffs: [], rewards: {} };
        player.inCombat = true;
        player.stats.hp = player.stats.hpMax = 1e6;
        player.stats.def = 0; player.stats.dodge = 0;
        player.shield = 0; player.skills = []; player.combatBuffs = [];
        player.decoyReady = false;

        player.equippedStats = {};
        T.enemyAttack();
        ok(player.stats.hp === 990000, "baseline 10000 hit (hp " + player.stats.hp + ")");

        player.stats.hp = 1e6;
        player.equippedStats = { saDmgDown: 1 };
        T.enemyAttack();
        ok(player.stats.hp === 993300, "BULWARK -> 6700 dmg (hp " + player.stats.hp + ")");

        player.stats.hp = 1e6;
        player.equippedStats = { muscleHeadTaken: 20 };
        T.enemyAttack();
        ok(player.stats.hp === 988000, "FRAGILE 20 -> 12000 dmg (hp " + player.stats.hp + ")");

        // FORTITUDE: 10000 dmg is under 55% of 1e6 — verify the clamp with a huge hit
        T.enemy.stats.atk = 800000;
        player.stats.hp = 1e6;
        player.equippedStats = { saHpGuard: 1 };
        T.enemyAttack();
        ok(player.stats.hp === 1e6 - 550000, "FORTITUDE clamps to 55% maxHP (hp " + player.stats.hp + ")");
        T.enemy.stats.atk = 10000;

        // DECOY: nullifies one hit entirely, then is gone
        player.stats.hp = 1e6;
        player.equippedStats = {};
        player.decoyReady = true;
        T.enemyAttack();
        ok(player.stats.hp === 1e6, "decoy nullifies the hit");
        ok(player.decoyReady === false, "decoy charge consumed");
        T.enemyAttack();
        ok(player.stats.hp === 990000, "next hit lands normally");

        player.inCombat = false;
    } finally {
        Math.random = rand;
        player.inCombat = false;
        player.decoyReady = false;
    }
}

// ---------- combatSecondTick: moody / decoy grant / poison ticks ----------
console.log("Test 18: tick-driven effects (moody buffs, decoy grant, poison ticks)");
{
    const rand = Math.random;
    try {
        T.enemyDead = false; T.playerDead = false;
        T.enemy = { name: "T", type: "normal", lvl: 1, mods: [], stats: { hp: 100000, hpMax: 100000, atk: 0, def: 0, atkSpd: 99, vamp: 0, critRate: 0, critDmg: 50 }, combatDebuffs: [], rewards: {} };
        player.combatBuffs = [];
        player.decoyReady = false;

        // moody at combat second 3: positive roll -> atkMult buff > 1
        Math.random = () => 0.3;
        player.equippedStats = { moody: 30 };
        T.combatSeconds = 2;
        T.combatSecondTick(); // second 3 — moody rolls
        ok(T.combatSeconds === 3, "tick advanced to second 3 (got " + T.combatSeconds + ")");
        const upBuff = (player.combatBuffs || []).find(b => b.type === "atkMult");
        ok(upBuff && upBuff.mult > 1, "positive moody pushes atkMult > 1 (got " + (upBuff && upBuff.mult) + ")");

        // negative roll -> atkMult < 1 plus damageTakenMult compensation
        player.combatBuffs = [];
        Math.random = () => 0.8;
        T.combatSeconds = 5;
        T.combatSecondTick(); // second 6 — moody rolls again
        const dnBuff = (player.combatBuffs || []).find(b => b.type === "atkMult");
        const dtBuff = (player.combatBuffs || []).find(b => b.type === "damageTakenMult");
        ok(dnBuff && dnBuff.mult < 1, "negative moody pushes atkMult < 1 (got " + (dnBuff && dnBuff.mult) + ")");
        ok(dtBuff && dtBuff.mult < 1, "downswing also drops damage taken");
        ok(Math.abs(dnBuff.mult - (1 - 0.30 / 3)) < 1e-9, "downswing -10% for moody 30 (got " + dnBuff.mult + ")");

        // decoy grant: decoy 2 -> grants at even seconds
        player.equippedStats = { decoy: 2 };
        T.combatSeconds = 7;
        T.combatSecondTick(); // second 8 — divisible by 2
        ok(player.decoyReady === true, "decoy granted at divisible second");
        T.combatSecondTick(); // second 9 — not divisible
        ok(player.decoyReady === true, "decoy persists until consumed");
        player.decoyReady = false;

        // poison ticks shave enemy HP and expire the slot
        player.equippedStats = {};
        T.enemy.affixPoison = { dps: 2000, ticks: 5 };
        const hpBefore = T.enemy.stats.hp;
        T.combatSecondTick();
        ok(T.enemy.stats.hp === hpBefore - 2000, "poison tick shaves 2000 (hp " + T.enemy.stats.hp + ")");
        ok(T.enemy.affixPoison.ticks === 4, "ticks decrement");
        for (let i = 0; i < 4; i++) T.combatSecondTick();
        ok(T.enemy.affixPoison === undefined, "poison slot clears after 5 ticks");
    } finally { Math.random = rand; player.equippedStats = {}; player.combatBuffs = []; player.decoyReady = false; T.combatSeconds = 0; }
}



console.log(\`\\nPASS: \${passed} assertions\`);`);

fs.writeFileSync("test_affixes.js", s);
console.log("test_affixes.js extended");
