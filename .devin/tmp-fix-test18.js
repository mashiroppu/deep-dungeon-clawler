// Fix the Test 18 block inside tmp-patch-testaffix.js before applying it
const fs = require("fs");
let p = fs.readFileSync(".devin/tmp-patch-testaffix.js", "utf8");

// expose combatSeconds getter/setter
p = p.split("    combatSecondTick, abilityMaxUses, playerCritRate, spawnDamageNumber, hateWrite,").join(
    "    combatSecondTick, abilityMaxUses, playerCritRate, spawnDamageNumber, hateWrite,\n    get combatSeconds() { return combatSeconds; },\n    set combatSeconds(v) { combatSeconds = v; },"
);

const oldStart = p.indexOf('console.log("Test 18:');
const oldEnd = p.indexOf("PASS: ", oldStart) - 20;
if (oldStart < 0 || oldEnd < 0) throw new Error("test18 bounds not found: " + oldStart + "/" + oldEnd);

const t18 = `console.log("Test 18: tick-driven effects (moody buffs, decoy grant, poison ticks)");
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

`;

p = p.slice(0, oldStart) + t18 + p.slice(oldEnd);
fs.writeFileSync(".devin/tmp-patch-testaffix.js", p);
console.log("test patch fixed");
