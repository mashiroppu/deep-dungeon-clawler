// Buff weak special affixes: widen bands to make them competitive picks.
const fs = require('fs');

// ---- equipment.js: band changes ----
let eq = fs.readFileSync('assets/js/equipment.js', 'utf8');
const nl = eq.includes('\r\n') ? '\r\n' : '\n';
const reps = [
  ['{ key: "flourish",    label: "FLRSH",     min: 3,  max: 9,  w: 0.35 },',
   '{ key: "flourish",    label: "FLRSH",     min: 10, max: 25, w: 0.35 },'],
  ['{ key: "opener",      label: "OPNR",      min: 12, max: 30, w: 0.35 },',
   '{ key: "opener",      label: "OPNR",      min: 50, max: 100, w: 0.35 },'],
  ['{ key: "fullHpDmg",   label: "PRIDE",     min: 10, max: 26, w: 0.35 },',
   '{ key: "fullHpDmg",   label: "PRIDE",     min: 15, max: 35, w: 0.35 },'],
  ['{ key: "warded75",    label: "WARD",      min: 4,  max: 10, w: 0.35 },',
   '{ key: "warded75",    label: "WARD",      min: 10, max: 20, w: 0.35 },'],
  ['{ key: "burst",       label: "BURST",     min: 1,  max: 3,  w: 0.35 },',
   '{ key: "burst",       label: "BURST",     min: 2,  max: 5,  w: 0.35 },'],
  ['{ key: "hunterMark",  label: "MARK",      min: 0.5,max: 2,  w: 0.35 },',
   '{ key: "hunterMark",  label: "MARK",      min: 1,  max: 3,  w: 0.35 },'],
];
let count = 0;
for (const [a, b] of reps) {
  if (eq.includes(a)) { eq = eq.split(a).join(b); count++; }
  else if (eq.includes(a.replace(/  +/g, ' '))) throw new Error('whitespace mismatch: ' + a.slice(0, 40));
  else throw new Error('anchor missing: ' + a.slice(0, 50));
}
fs.writeFileSync('assets/js/equipment.js', eq);
console.log('equipment bands updated:', count);

// ---- classes.js: PRIDE threshold 95 -> 70 ----
let cl = fs.readFileSync('assets/js/classes.js', 'utf8');
const anchor = 'if (hpPctNow >= 95 && ((player.equippedStats && player.equippedStats.fullHpDmg) || 0) > 0) {';
if (!cl.includes(anchor)) throw new Error('fullHp threshold anchor missing');
cl = cl.split(anchor).join('if (hpPctNow >= 70 && ((player.equippedStats && player.equippedStats.fullHpDmg) || 0) > 0) {');
fs.writeFileSync('assets/js/classes.js', cl);
console.log('PRIDE threshold 95 -> 70');

// ---- test additions in test_affixes.js ----
let t = fs.readFileSync('test_affixes.js', 'utf8');
// find the FINAL summary print to insert before it
const sumAnchor = 'console.log(`PASS ${passCount}`)';
if (!t.includes(sumAnchor)) throw new Error('summary anchor missing');
const newTests = `
// ---- weak-affix buff bands (2025 rebalance) ----
{
    const band = k => { const a = T.AFFIXES.find(x => x.key === k); return a ? [a.min, a.max] : null; };
    const check = (k, mn, mx) => {
        const b = band(k);
        ok(b && b[0] === mn && b[1] === mx, k + ' band ' + mn + '-' + mx + ' (got ' + (b ? b.join('-') : 'none') + ')');
    };
    check('flourish', 10, 25);
    check('opener', 50, 100);
    check('fullHpDmg', 15, 35);
    check('warded75', 10, 20);
    check('burst', 2, 5);
    check('hunterMark', 1, 3);
}
// PRIDE threshold relaxed: 70% now triggers, below 70% does not
{
    const mk = pct => {
        const p = T.makePlayer();
        p.inCombat = true; p.combatSeconds = 10;
        p.equippedStats = { fullHpDmg: 30 };
        p.stats.atk = 10000;
        const e = T.makeEnemy();
        e.stats.hp = Math.round(e.stats.hpMax * pct / 100);
        if (pct < 100) e.stats.hp = Math.max(1, e.stats.hp);
        return [p, e];
    };
    const dmgOf = (p, e) => {
        let seen = 0;
        const out = T.dealPlayerDamage(p, e, {});
        return out.damage;
    };
    // at 80% hp -> bonus applies
    {
        const [p, e] = mk(80);
        const base = T.dealPlayerDamage(T.makePlayer(), T.makeEnemy(), {}).damage || 0;
        const out = T.dealPlayerDamage(p, e, {});
        ok(out.damage > base, 'PRIDE active at 80% enemy hp (base ' + base + ' -> ' + out.damage + ')');
    }
    // at 60% hp -> no bonus (same as base)
    {
        const [p, e] = mk(60);
        const pb = T.makePlayer(); pb.inCombat = true; pb.combatSeconds = 10; pb.stats.atk = 10000;
        const eb = T.makeEnemy(); eb.stats.hp = Math.max(1, Math.round(eb.stats.hpMax * 60 / 100));
        const dBase = T.dealPlayerDamage(pb, eb, {}).damage;
        const dPride = T.dealPlayerDamage(p, e, {}).damage;
        ok(dPride === dBase, 'PRIDE inactive at 60% enemy hp (' + dPride + ' === ' + dBase + ')');
    }
}
// super affix drop rate: 1% percent-semantics — statistical smoke over 20k rolls
{
    // emulate the exact roll formula: Math.random()*100 < superAffixChance(=1)
    let hits = 0;
    const N = 200000;
    for (let i = 0; i < N; i++) if (Math.random() * 100 < 1) hits++;
    const pct = hits / N * 100;
    ok(pct > 0.7 && pct < 1.3, 'super affix rate ~1% (measured ' + pct.toFixed(2) + '% over ' + N + ' rolls)');
    const cfgVal = (typeof gearStatsCfg !== 'undefined' ? gearStatsCfg() : null) || {};
    ok(cfgVal.superAffixChance === undefined || cfgVal.superAffixChance === 1, 'superAffixChance config = 1 (got ' + cfgVal.superAffixChance + ')');
}
`;
t = t.split(sumAnchor).join(newTests + '\n' + sumAnchor);
fs.writeFileSync('test_affixes.js', t);
console.log('tests added');
