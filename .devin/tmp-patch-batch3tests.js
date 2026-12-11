const fs = require('fs');
let t = fs.readFileSync('test_affixes.js', 'utf8');

const sumAnchor = 'console.log(`\\nPASS: ${passed} assertions`);';
if (!t.includes(sumAnchor)) throw new Error('summary anchor');

// exports: need warhornPct/warhornNext/warhornPicks + addCrystals access
const exAnchor = 'altarEvent, altarSacrifice, goblinEvent, goblinEscape, createEquipment,';
if (!t.includes(exAnchor)) throw new Error('export anchor');
if (!t.includes('warhornPct, warhornNext, addCrystals,')) {
    t = t.split(exAnchor).join(exAnchor + '\n    warhornPct, warhornNext, warhornPicks, addCrystals,');
}

const tests = `
// =====================================================================
console.log("Test 30: warhorn cumulative-percent model");
{
    T.dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
    // 3 hp picks -> 3 x 25 = 75%
    T.dungeon.warhorn.hp = 3;
    ok(T.warhornPct("hp") === 75, "hp 3 picks -> 75% (got " + T.warhornPct("hp") + ")");
    // 4 atk picks -> 4 x 20 = 80%
    T.dungeon.warhorn.atk = 4;
    ok(T.warhornPct("atk") === 80, "atk 4 picks -> 80% (got " + T.warhornPct("atk") + ")");
    // cap enforcement: hp 12 picks = 300 cap, 13th pick adds nothing
    T.dungeon.warhorn.hp = 12;
    ok(T.warhornPct("hp") === 300, "hp capped at 300% (got " + T.warhornPct("hp") + ")");
    ok(T.warhornNext("hp") === 0, "hp next is 0 at cap (got " + T.warhornNext("hp") + ")");
    T.dungeon.warhorn.hp = 99;
    ok(T.warhornPct("hp") === 300, "hp over-picks still capped (got " + T.warhornPct("hp") + ")");
    T.dungeon.warhorn.atk = 10;
    ok(T.warhornPct("atk") === 200, "atk capped at 200% (got " + T.warhornPct("atk") + ")");
    // mid-range: next shows per-pick increment
    T.dungeon.warhorn.hp = 0;
    ok(T.warhornNext("hp") === 25, "hp next increment 25 (got " + T.warhornNext("hp") + ")");
    T.dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
}

console.log("Test 31: crystal economy — flat grant + 9999 cap");
{
    player.crystals = 0;
    T.addCrystals(1);
    ok(player.crystals === 1, "add 1 -> 1 (got " + player.crystals + ")");
    T.addCrystals(100);
    ok(player.crystals === 101, "add 100 -> 101 (got " + player.crystals + ")");
    player.crystals = 9990;
    T.addCrystals(100);
    ok(player.crystals === 9999, "capped at 9999 (got " + player.crystals + ")");
    player.crystals = 9999;
    T.addCrystals(1);
    ok(player.crystals === 9999, "cap holds at 9999 (got " + player.crystals + ")");
    T.addCrystals(NaN);
    ok(player.crystals === 9999, "NaN input safe (got " + player.crystals + ")");
    // drop path is flat 1 — source scan: no diffTier scaling remains in the crystal block
    const src = require("fs").readFileSync(require("path").join(__dirname, "assets/js/combat.js"), "utf8");
    const dropBlock = src.slice(src.indexOf("crystalDrop || (enemy.named"), src.indexOf("crystalDrop || (enemy.named") + 700);
    ok(!/diffTierOfFloor/.test(dropBlock), "no difficulty scaling in crystal drop block");
    ok(/const gems = 1/.test(dropBlock), "gems flattened to 1");
    player.crystals = 0;
}

`;
t = t.split(sumAnchor).join(tests + sumAnchor);
fs.writeFileSync('test_affixes.js', t);
console.log('tests added');
