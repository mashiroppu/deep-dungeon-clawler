const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));
let t = rd("test_affixes.js");

// expose autoExplore for the boost test
const expOld = "    get invulnCfgF() { return invulnCfg; },";
const expNew = "    get invulnCfgF() { return invulnCfg; },\n    get autoExplore() { return typeof autoExplore !== \"undefined\" ? autoExplore : null; },";
if (!t.includes(expOld)) { console.error("FAIL exposure anchor"); process.exit(1); }
t = t.replace(expOld, expNew);

const anchor = "// ---------- Supporter path: player gear mitigation must NOT apply ----------";
const tests = `// ---------- Ward affix boost: warded gear normal affixes count +25% ----------
console.log("Test 7b: warded items boost normal affixes x1.25 at calc time");
{
    const mk = (warded) => ({
        type: "Weapon", rarity: "Epic", category: "sword", warded,
        stats: [{ atk: 100 }, { critRate: 10 }, { saHealShare: 1 }],
        affixes: [{ key: "critRate", value: 10 }, { key: "saHealShare", value: 1, super: true }],
    });
    const savedEq = player.equipped;
    try {
        player.equipped = [mk(false)];
        T.applyEquipmentStats();
        const baseCrit = player.equippedStats.critRate || 0;
        const baseShare = player.equippedStats.saHealShare || 0;
        player.equipped = [mk(true)];
        T.applyEquipmentStats();
        const wCrit = player.equippedStats.critRate || 0;
        const wShare = player.equippedStats.saHealShare || 0;
        const wAtk = player.equippedStats.atk || 0;
        ok(Math.abs(wCrit - baseCrit * 1.25) < 0.001, \`normal affix x1.25 when warded (\${baseCrit} -> \${wCrit})\`);
        ok(Math.abs(wShare - baseShare) < 0.001, \`super affix NOT boosted (\${baseShare} -> \${wShare})\`);
        // base stat lines (not affix lines) stay unboosted
        player.equipped = [mk(false)];
        T.applyEquipmentStats();
        const bAtk = player.equippedStats.atk || 0;
        ok(Math.abs(wAtk - bAtk) < 0.001, \`base atk line unboosted (\${bAtk} -> \${wAtk})\`);
    } finally { player.equipped = savedEq; T.applyEquipmentStats(); }
}

// ---------- Auto handicap: enemies spawn x1.25 hp/atk/def while auto is on ----------
console.log("Test 7c: auto-explore enemy boost x1.25 terminal stats");
{
    const rand = Math.random;
    const ae = T.autoExplore;
    if (!ae) { console.log("  skip - autoExplore unavailable"); }
    else try {
        Math.random = () => 0.5;
        T.enemy = {
            name: null, type: null, lvl: null,
            stats: { hp: null, hpMax: null, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0 },
            image: { name: null, type: null, size: null },
            rewards: { exp: null, gold: null, drop: null },
        };
        ae.on = false;
        T.generateRandomEnemy();
        const off = { hp: T.enemy.stats.hpMax, atk: T.enemy.stats.atk, def: T.enemy.stats.def };
        ae.on = true;
        T.generateRandomEnemy();
        const on = { hp: T.enemy.stats.hpMax, atk: T.enemy.stats.atk, def: T.enemy.stats.def };
        const ratio = (a, b) => a / b;
        ok(Math.abs(ratio(on.hp, off.hp) - 1.25) < 0.02, \`hp x1.25 in auto (\${off.hp} -> \${on.hp})\`);
        ok(Math.abs(ratio(on.atk, off.atk) - 1.25) < 0.02, \`atk x1.25 in auto (\${off.atk} -> \${on.atk})\`);
        ok(Math.abs(ratio(on.def, off.def) - 1.25) < 0.02, \`def x1.25 in auto (\${off.def} -> \${on.def})\`);
        ae.on = false;
        T.generateRandomEnemy();
        ok(Math.abs(T.enemy.stats.hpMax - off.hp) <= 1, "boost gone when auto off");
    } finally { Math.random = rand; if (ae) ae.on = false; }
}

` + anchor;
if (!t.includes(anchor)) { console.error("FAIL test8 anchor"); process.exit(1); }
t = t.replace(anchor, tests);
wr("test_affixes.js", t);
console.log("test_affixes.js patched");
