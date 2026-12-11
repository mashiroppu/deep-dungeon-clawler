const fs = require('fs');
let t = fs.readFileSync('test_affixes.js', 'utf8');
const nl = t.includes('\r\n') ? '\r\n' : '\n';

// 1. exports
const exAnchor = 'combatSecondTick, abilityMaxUses, playerCritRate, spawnDamageNumber, hateWrite, abilityFxIsSupport,';
if (!t.includes(exAnchor)) throw new Error('export anchor');
if (!t.includes('altarEvent, altarSacrifice')) {
    t = t.split(exAnchor).join(exAnchor + '\n    altarEvent, altarSacrifice, goblinEvent, goblinEscape, rollAffixes,');
}

// 2. tests before PASS print
const sumAnchor = 'console.log(`\\nPASS: ${passed} assertions`);';
if (!t.includes(sumAnchor)) throw new Error('summary anchor');

const tests = `
// =====================================================================
console.log("Test 27: blood altar sacrifice math");
{
    player.stats.hpMax = 1000; player.stats.hp = 1000; player.bonusStats = {};
    T.altarSacrifice("atk", 10, 200, "ATK");
    ok(player.stats.hp === 800, "hp 1000 - 200 cost -> 800 (got " + player.stats.hp + ")");
    ok(player.bonusStats.atk === 10, "bonusStats.atk +10 (got " + player.bonusStats.atk + ")");
    // cost exceeding current hp floors at 1 — a 0-hp save would wipe the run on reload
    player.stats.hp = 100;
    T.altarSacrifice("atk", 5, 500, "ATK");
    ok(player.stats.hp === 1, "hp floored at 1 (got " + player.stats.hp + ")");
    ok(player.bonusStats.atk === 15, "bonusStats accumulates (got " + player.bonusStats.atk + ")");
    ok(dungeon.status.event === false, "event flag cleared after sacrifice");
    player.stats.hp = 1000; player.bonusStats = {};
}

console.log("Test 28: treasure goblin generation shape");
{
    player.inCombat = false;
    T.goblinEvent();
    const e = T.enemy;
    ok(e.isGoblin === true, "isGoblin set");
    ok(e.passive === true, "passive — never attacks");
    ok(typeof e.escapeIn === "number" && e.escapeIn >= 2, "escapeIn countdown set (got " + e.escapeIn + ")");
    ok(e.mods.length === 0, "no volatile/burning mods (got " + e.mods.length + ")");
    ok(e.stats.atk === 0, "atk zeroed");
    ok(e.rewards.drop === true, "guaranteed equipment drop");
    ok(e.crystalDrop === true, "crystal drop flagged");
    ok(e.image && e.image.name === "goblin", "goblin sprite assigned, not stale");
    ok(e.stats.hp > 0 && e.stats.hp === e.stats.hpMax, "hp pool positive and maximized");
    player.inCombat = false;
    if (T.stopTimers) T.stopTimers();
}

console.log("Test 29: goblin super-boost consumption in rollAffixes");
{
    globalThis.__saBoostNext = 10000;
    const eqA = { rarity: "common", affixes: [], stats: [], type: "Weapon" };
    T.rollAffixes(eqA);
    ok(eqA.affixes.some(a => a.super === true), "boosted roll yields a super affix");
    ok(globalThis.__saBoostNext === undefined, "boost consumed after one item");
    let supers = 0;
    for (let i = 0; i < 200; i++) {
        const eqB = { rarity: "common", affixes: [], stats: [], type: "Weapon" };
        T.rollAffixes(eqB);
        if (eqB.affixes.some(a => a.super === true)) supers++;
    }
    ok(supers < 10, "unboosted rate stays rare (got " + supers + "/200)");
}

`;
t = t.split(sumAnchor).join(tests + sumAnchor);
fs.writeFileSync('test_affixes.js', t);
console.log('tests written');
