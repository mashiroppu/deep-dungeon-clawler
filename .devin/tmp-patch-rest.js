// Mega-patch: supporter.js / main.js / equipment.js / balance.js / i18n.js / style.css
const fs = require("fs");
const patch = (file, fn) => {
    let s = fs.readFileSync(file, "utf8");
    const CRLF = s.includes("\r\n");
    const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);
    const rep = (a, b) => {
        a = nl(a); b = nl(b);
        if (!s.includes(a)) throw new Error(file + " NOT FOUND: " + JSON.stringify(a.slice(0, 90)));
        s = s.split(a).join(b);
    };
    fn(rep);
    fs.writeFileSync(file, s);
    console.log(file + " patched");
};

// ============ supporter.js — REVENGE super: supporter death hits the enemy for 5% max HP ============
patch("assets/js/supporter.js", (rep) => {
    rep(`    if (s.stats.hp < 1) {
        s.stats.hp = 0;
        s.dead = true;
        addCombatLog(tParams("cb.sup.died", { name: t("sup." + s.id) }));
        supporterLoadStats();`,
`    if (s.stats.hp < 1) {
        s.stats.hp = 0;
        s.dead = true;
        addCombatLog(tParams("cb.sup.died", { name: t("sup." + s.id) }));
        supporterLoadStats();
        // REVENGE (super): the supporter's fall strikes the enemy for 5% of its max HP
        if (typeof enemy !== "undefined" && enemy.stats && enemy.stats.hp > 0
            && ((player.equippedStats && player.equippedStats.saSupRevenge) > 0)) {
            const rv = Math.max(1, Math.round(enemy.stats.hpMax * 0.05));
            enemy.stats.hp -= rv;
            if (typeof spawnDamageNumber === "function") spawnDamageNumber(rv, false);
            if (typeof spawnProcPop === "function") spawnProcPop("revenge");
            addCombatLog(tParams("cb.proc.supRevenge", { name: t("sup." + s.id), dmg: nFormatter(rv) }));
            if (enemy.stats.hp < 1) { enemy.stats.hp = 0; hpValidation(); return; }
            enemy.stats.hpPercent = Math.round((enemy.stats.hp / enemy.stats.hpMax) * 100);
            enemyLoadStats();
        }`);
});

// ============ main.js — calculateStats supers + combat field hygiene ============
patch("assets/js/main.js", (rep) => {
    // MUSCLE HEAD: max HP +X% — folded in right after the hpMax derivation
    rep(`    player.stats.hpMax = Math.round(playerHpBase * (1 + (player.bonusStats.hp + eqHpPct) / 100) + player.equippedStats.hp);`,
`    player.stats.hpMax = Math.round(playerHpBase * (1 + (player.bonusStats.hp + eqHpPct) / 100) + player.equippedStats.hp);
    // MUSCLE HEAD (affix): max HP +X% — the damage bonus lives in dealPlayerDamage
    const _muscleHp = (player.equippedStats && player.equippedStats.muscleHead) || 0;
    if (_muscleHp > 0) player.stats.hpMax = Math.round(player.stats.hpMax * (1 + _muscleHp / 100));`);
    // CANNON pin + OVERDRIVE cap raise — inside the atkSpd cap block, after the cap apply
    rep(`    const _pAtkSpd = ((typeof BAL !== "undefined" && BAL.playerAtkSpd) || {});
    if (player.stats.atkSpd > (_pAtkSpd.cap ?? 3)) {
        player.stats.atkSpd = (_pAtkSpd.cap ?? 3);
    }
    player.stats.atkSpd = Math.max(Math.max(0.01, _pAtkSpd.floor ?? 0.1), player.stats.atkSpd);`,
`    const _pAtkSpd = ((typeof BAL !== "undefined" && BAL.playerAtkSpd) || {});
    // OVERDRIVE (super): the attack speed ceiling itself rises by +1 (cap 3 -> 4)
    const _spdCap = (_pAtkSpd.cap ?? 3) + (((player.equippedStats && player.equippedStats.saSpdOver) > 0) ? 1 : 0);
    if (player.stats.atkSpd > _spdCap) {
        player.stats.atkSpd = _spdCap;
    }
    player.stats.atkSpd = Math.max(Math.max(0.01, _pAtkSpd.floor ?? 0.1), player.stats.atkSpd);
    // CANNON (super): attack speed pinned at 0.1 — ability damage +50% is the tradeoff
    if ((player.equippedStats && player.equippedStats.saSlowPower) > 0) player.stats.atkSpd = 0.1;`);
    // Transient combat fields — stripped from saves like the rest of the combat state
    rep(`const RUN_SLOT_COMBAT_FIELDS = ["supporter", "inCombat", "invulnUntil", "invulnTrueUntil", "openerReady", "hunterStacks", "momentumStacks", "surgeNext", "hot", "adrenalineUsed", "secondWindUsed", "burstStacks", "bladeDanceStacks", "abilityRecs"];`,
`const RUN_SLOT_COMBAT_FIELDS = ["supporter", "inCombat", "invulnUntil", "invulnTrueUntil", "openerReady", "hunterStacks", "momentumStacks", "surgeNext", "hot", "adrenalineUsed", "secondWindUsed", "burstStacks", "bladeDanceStacks", "abilityRecs", "chargeBrakeStacks", "chargeBrakeEmpowered", "decoyReady"];`);
});

// ============ equipment.js — preserve super flag through import normalization ============
patch("assets/js/equipment.js", (rep) => {
    rep(`        item.affixes = raw.affixes.filter(a => a && typeof a.key === "string" && IMPORT_KEY_RE.test(a.key)).map(a => {
            const o = { key: String(a.key).slice(0, 40) };
            for (const k of ["value", "pairValue"]) { const v = Number(a[k]); if (Number.isFinite(v)) o[k] = v; }
            if (typeof a.pairKey === "string" && IMPORT_KEY_RE.test(a.pairKey)) o.pairKey = a.pairKey.slice(0, 40);
            return o;
        });`,
`        item.affixes = raw.affixes.filter(a => a && typeof a.key === "string" && IMPORT_KEY_RE.test(a.key)).map(a => {
            const o = { key: String(a.key).slice(0, 40) };
            for (const k of ["value", "pairValue"]) { const v = Number(a[k]); if (Number.isFinite(v)) o[k] = v; }
            if (typeof a.pairKey === "string" && IMPORT_KEY_RE.test(a.pairKey)) o.pairKey = a.pairKey.slice(0, 40);
            if (a.super === true) o.super = true;
            return o;
        });`);
});

// ============ balance.js — knobs ============
patch("assets/js/balance.js", (rep) => {
    rep(`    procFx: { burstFrag: 10, thornAtkDiv: 10 },`,
`    procFx: { burstFrag: 10, thornAtkDiv: 10, poisonChance: 33 },`);
    rep(`        slowCap: 55,`,
`        slowCap: 55,
        // superアフィックス独立抽選の確率%。通常アフィックス枠を消費しない別枠
        superAffixChance: 0.5,`);
});

// ============ i18n.js — proc pops + combat log lines ============
patch("assets/js/i18n.js", (rep) => {
    rep(`    "cb.flee":              { en: "Flee", ja: "逃げる" },`,
`    "cb.flee":              { en: "Flee", ja: "逃げる" },
    "cb.gemKill":           { en: "EXECUTE — {c} crystals", ja: "クリスタル{c}個で即死" },
    "proc.poison":          { en: "POISON!", ja: "毒！" },
    "proc.moodyUp":         { en: "MOODY+", ja: "気分↑" },
    "proc.moodyDown":       { en: "MOODY-", ja: "気分↓" },
    "proc.decoy":           { en: "DECOY", ja: "おとり" },
    "proc.charge":          { en: "CHARGED!", ja: "チャージ！" },
    "proc.cleave":          { en: "CLEAVE!", ja: "薙ぎ払い！" },
    "proc.sanctuary":       { en: "SANCTUARY", ja: "聖域" },
    "proc.startDash":       { en: "DASH!", ja: "ダッシュ！" },
    "proc.revenge":         { en: "REVENGE!", ja: "リベンジ！" },
    "cb.proc.poison":       { en: "{name} is poisoned!", ja: "{name}は毒に侵された！" },
    "cb.proc.moodyUp":      { en: "Mood swings high — damage +{pct}%!", ja: "気分上々 — 与ダメージ+{pct}%！" },
    "cb.proc.moodyDown":    { en: "Mood swings low — damage -{pct}%...", ja: "気分低下 — 与ダメージ-{pct}%…" },
    "cb.proc.decoy":        { en: "{name} readies a decoy!", ja: "{name}はおとりの構えを取った！" },
    "cb.proc.decoyBlock":   { en: "The decoy takes the hit for {name}!", ja: "おとりが{name}への攻撃を受けた！" },
    "cb.proc.charge":       { en: "{name}'s charged strike lands!", ja: "{name}のチャージ攻撃が炸裂した！" },
    "cb.proc.sanctuary":    { en: "A sanctuary blossoms around {name}!", ja: "{name}の周囲に聖域が展開された！" },
    "cb.proc.startDash":    { en: "Start dash — attack speed +{pct}%!", ja: "スタートダッシュ — 攻撃速度+{pct}%！" },
    "cb.proc.gemKill":      { en: "{name} spends 100 crystals — {target} falls!", ja: "{name}はクリスタル100個を捧げた — {target}は滅した！" },
    "cb.proc.supRevenge":   { en: "{name}'s final spite deals {dmg} damage!", ja: "{name}の最期の一撃が{dmg}ダメージを与えた！" },`);
});

// ============ style.css — proc pops (dmg-numbers house style, no layout shift) ============
patch("assets/css/style.css", (rep) => {
    rep(`/* Damage Numbers */
.dmg-container {`,
`/* Proc pops — colored labels for affix/super procs. Absolutely positioned
   inside .dmg-container (position: relative, overflow: hidden) so they never
   shift layout; auto-removed after the animation. */
.proc-pop {
    position: absolute;
    bottom: 0;
    font-size: 0.85em;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
    animation: dmg-numbers 0.85s forwards;
    -webkit-animation: dmg-numbers 0.85s forwards;
    pointer-events: none;
    z-index: 2;
    white-space: nowrap;
}
.proc-side-player { bottom: -1.2rem; }
.proc-poison    { color: #7dd35f; }
.proc-moodyUp   { color: #ffb84d; }
.proc-moodyDown { color: #9aa5b1; }
.proc-decoy     { color: #7dc3ff; }
.proc-charge    { color: #ffd76e; }
.proc-cleave    { color: #ff8c5a; }
.proc-sanctuary { color: #ffe9a8; }
.proc-startDash { color: #6ee7ff; }
.proc-revenge   { color: #ff6e6e; }

/* Damage Numbers */
.dmg-container {`);
});
console.log("ALL PATCHED");
