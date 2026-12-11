// Batch: warhorn rework + crystal economy + blacksmith scroll + transfer cost + cheat menu
const fs = require('fs');

function editFile(path, fn) {
    const orig = fs.readFileSync(path, 'utf8');
    const crlf = (orig.match(/\r\n/g) || []).length > (orig.match(/(?<!\r)\n/g) || []).length;
    let text = orig.replace(/\r\n/g, '\n');
    const result = fn(text);
    if (result === text) throw new Error('no change in ' + path);
    fs.writeFileSync(path, crlf ? result.replace(/\n/g, '\r\n') : result);
    console.log('patched', path);
}
const must = (t, a, l) => { if (!t.includes(a)) throw new Error('anchor missing: ' + l); };

// ============ 1. balance.js — warhorn percent model + crystal cap ============
editFile('assets/js/balance.js', (b) => {
    const a = `    warhorn: {
        maxPicks: 5, rewardPerPick: 0.05,
        hpTable: [45, 60, 75, 90, 105], sdTable: [30, 40, 50, 60, 70],
    },`;
    must(b, a, 'warhorn');
    b = b.replace(a, `    //   hpPerPick/sdPerPick : 1回毎の強化%(hp / atk&def共通)
    //   capHp/capSd : 累積上限% — 報酬+5%/回は rewardPerPick
    warhorn: {
        rewardPerPick: 0.05,
        hpPerPick: 25, sdPerPick: 20,
        capHp: 300, capSd: 200,
    },

    // ===== クリスタル経済 =====
    //   cap : 貯蔵上限。入手は全経路1個固定・アフィックス/難易度で変動しない
    crystals: { cap: 9999 },`);
    return b;
});

// ============ 2. enemy.js — warhorn cumulative-percent functions ============
editFile('assets/js/enemy.js', (e) => {
    const a = `const WARHORN_MAX_PICKS = _BAL_WH.maxPicks ?? 5;
const WARHORN_HP = _BAL_WH.hpTable || [45, 60, 75, 90, 105];
const WARHORN_SD = _BAL_WH.sdTable || [30, 40, 50, 60, 70]; // ATK and DEF share this table
const warhorn = () => (dungeon && dungeon.warhorn) || { hp: 0, atk: 0, def: 0 };
const warhornPicks = (stat) => Math.min(Math.max(warhorn()[stat] || 0, 0), WARHORN_MAX_PICKS);
const warhornPct = (stat) => {
    const p = warhornPicks(stat);
    return p > 0 ? (stat === "hp" ? WARHORN_HP : WARHORN_SD)[p - 1] : 0;
};
// Next stage's buff % for a stat (0 when already maxed)
const warhornNext = (stat) => {
    const p = warhornPicks(stat);
    return p >= WARHORN_MAX_PICKS ? 0 : (stat === "hp" ? WARHORN_HP : WARHORN_SD)[p];
};`;
    must(e, a, 'warhorn fns');
    e = e.replace(a, `const warhorn = () => (dungeon && dungeon.warhorn) || { hp: 0, atk: 0, def: 0 };
// Cumulative-percent model: each pick adds a flat % until the cap (hp 25%/300%, atk+def 20%/200%)
const _whCfg = (stat) => stat === "hp"
    ? { per: _BAL_WH.hpPerPick ?? 25, cap: _BAL_WH.capHp ?? 300 }
    : { per: _BAL_WH.sdPerPick ?? 20, cap: _BAL_WH.capSd ?? 200 };
const warhornMaxPicks = (stat) => { const c = _whCfg(stat); return Math.max(1, Math.round(c.cap / c.per)); };
const warhornPicks = (stat) => Math.min(Math.max(warhorn()[stat] || 0, 0), warhornMaxPicks(stat));
const warhornPct = (stat) => {
    const c = _whCfg(stat);
    return Math.min(c.cap, warhornPicks(stat) * c.per);
};
// The increment one more pick would add (0 when already capped)
const warhornNext = (stat) => {
    const c = _whCfg(stat);
    return warhornPicks(stat) >= warhornMaxPicks(stat) ? 0 : c.per;
};`);
    return e;
});

// ============ 3. dungeon.js — warhornGain cap per stat ============
editFile('assets/js/dungeon.js', (d) => {
    const a = '    w[stat] = Math.min(warhornPicks(stat) + 1, WARHORN_MAX_PICKS);';
    must(d, a, 'warhornGain');
    d = d.replace(a, '    w[stat] = Math.min(warhornPicks(stat) + 1, warhornMaxPicks(stat));');
    return d;
});

// ============ 4. combat.js — flat crystal economy ============
editFile('assets/js/combat.js', (c) => {
    const a = `        if (enemy.crystalDrop || (enemy.named && Math.random() < 1 / 3) || _saGemLuck) {
            const gems = (enemy.crystalDrop ? 2 : 1) + diffTierOfFloor(dungeon.progress.floor);
            player.crystals = (player.crystals || 0) + gems;
            addCombatLog(tParams("cb.crystalDrop", { name: enemy.name, n: gems }));
            saveData();
        }`;
    must(c, a, 'crystal drop');
    c = c.replace(a, `        if (enemy.crystalDrop || (enemy.named && Math.random() < 1 / 3) || _saGemLuck) {
            // Crystal economy is FIXED: exactly 1 per drop — never scaled by
            // affixes, difficulty tiers, or drop variance. Cap enforced centrally.
            const gems = 1;
            addCrystals(gems);
            addCombatLog(tParams("cb.crystalDrop", { name: enemy.name, n: gems }));
            saveData();
        }`);
    return c;
});

// ============ 5. utility.js — addCrystals helper ============
editFile('assets/js/utility.js', (u) => {
    const anchor = 'const nFormatter';
    must(u, anchor, 'utility anchor');
    u = u.replace(anchor, `// Central crystal grant — every acquisition path goes through here.
// Flat amounts only (no affix/difficulty scaling by design) and a hard storage cap.
const addCrystals = (n) => {
    const cap = ((typeof BAL !== "undefined" && BAL.crystals) || {}).cap ?? 9999;
    player.crystals = Math.min(cap, Math.max(0, (player.crystals || 0)) + Math.max(0, Math.floor(n)));
};

const nFormatter`);
    return u;
});

// ============ 6. main.js — login bonus via addCrystals + validation clamp ============
editFile('assets/js/main.js', (m) => {
    const a = '    player.crystals = Math.max(0, Number(player.crystals) || 0) + amount;';
    must(m, a, 'login crystal');
    m = m.replace(a, '    addCrystals(amount);');
    const v = '    player.crystals = Math.max(0, Number(player.crystals) || 0);';
    must(m, v, 'validation crystal');
    m = m.replace(v, `    player.crystals = Math.max(0, Number(player.crystals) || 0);
    { const _cryCap = ((typeof BAL !== "undefined" && BAL.crystals) || {}).cap ?? 9999; if (player.crystals > _cryCap) player.crystals = _cryCap; }`);
    return m;
});

console.log('PART 1 DONE (warhorn + crystals)');
