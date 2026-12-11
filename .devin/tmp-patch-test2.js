// Append durability + FX-routing tests to test_affixes.js
const fs = require("fs");
let s = fs.readFileSync("test_affixes.js", "utf8");
const CRLF = s.includes("\r\n");
const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);

// widen exposure for the FX classifier
const expA = "    combatSecondTick, abilityMaxUses, playerCritRate, spawnDamageNumber, hateWrite,";
const expB = "    combatSecondTick, abilityMaxUses, playerCritRate, spawnDamageNumber, hateWrite, abilityFxIsSupport,";
if (!s.includes(nl(expA))) throw new Error("exposure anchor missing");
s = s.split(nl(expA)).join(nl(expB));

const passMarker = s.includes("\r\n") ? "console.log(`\\nPASS" : "console.log(`\\nPASS";
const idx = s.indexOf("console.log(`\\nPASS");
if (idx < 0) throw new Error("PASS marker missing");

const tests = `
// ---------- DURABILITY ----------
console.log("Test 19: durability — mitigation decays 2 per hit, floors at 0");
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

        // 40% protection: first hit 10000 -> 6000, decaying 2 per hit
        player.equippedStats = { durability: 40 };
        player.durabilityCur = 40;
        T.enemyAttack();
        ok(player.stats.hp === 1e6 - 6000, "hit 1 at 40% -> 6000 dmg (hp " + player.stats.hp + ")");
        ok(player.durabilityCur === 38, "wears to 38 after one hit (got " + player.durabilityCur + ")");
        T.enemyAttack();
        ok(player.stats.hp === 1e6 - 6000 - 6200, "hit 2 at 38% -> 6200 dmg (hp " + player.stats.hp + ")");
        // burn the rest — 19 more hits exhaust it (38/2)
        for (let i = 0; i < 19; i++) T.enemyAttack();
        ok(player.durabilityCur === 0, "protection fully worn (got " + player.durabilityCur + ")");
        const hpBeforeBare = player.stats.hp;
        T.enemyAttack();
        ok(player.stats.hp === hpBeforeBare - 10000, "bare hit lands full 10000 once worn");
        // never goes negative
        ok(player.durabilityCur === 0, "durabilityCur never negative");

        // decoyed hits do NOT wear the protection
        player.durabilityCur = 20;
        player.decoyReady = true;
        const hpBeforeDecoy = player.stats.hp;
        T.enemyAttack();
        ok(player.stats.hp === hpBeforeDecoy, "decoy nullifies");
        ok(player.durabilityCur === 20, "decoyed hit does not wear durability (got " + player.durabilityCur + ")");

        player.inCombat = false;
        player.equippedStats = {};
    } finally {
        Math.random = rand;
        player.inCombat = false;
        player.decoyReady = false;
        player.durabilityCur = 0;
        player.equippedStats = {};
    }
}

// ---------- Ally FX routing ----------
console.log("Test 20: support abilities route to player panel, attacks stay on enemy");
{
    ok(T.abilityFxIsSupport("shield_wall") === true, "shield_wall is support (shield+pbuff)");
    ok(T.abilityFxIsSupport("warcry") === true, "warcry is support (pbuff)");
    ok(T.abilityFxIsSupport("sanctuary") === true, "sanctuary is support (heal+shield+reflect)");
    ok(T.abilityFxIsSupport("aegis_oath") === true, "aegis_oath is support");
    ok(T.abilityFxIsSupport("judgment_counter") === true, "judgment_counter is support");
    ok(T.abilityFxIsSupport("cleave") === false, "cleave is an attack");
    ok(T.abilityFxIsSupport("execute") === false, "execute is an attack");
    ok(T.abilityFxIsSupport("undying_oath") === false, "undying_oath has dmg -> enemy (attack)");
    ok(T.abilityFxIsSupport("holy_strike") === false, "holy_strike has dmg -> enemy (attack)");
    ok(T.abilityFxIsSupport("nonexistent") === false, "unknown id safe-false");
}

`;

s = s.slice(0, idx) + nl(tests) + s.slice(idx);
fs.writeFileSync("test_affixes.js", s);
console.log("tests appended");
