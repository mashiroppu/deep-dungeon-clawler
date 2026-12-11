// Patch classes.js: proc visualization + special affix effects + super affix effects
const fs = require("fs");
let s = fs.readFileSync("assets/js/classes.js", "utf8");
const CRLF = s.includes("\r\n");
const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);
const rep = (a, b) => {
    a = nl(a); b = nl(b);
    if (!s.includes(a)) throw new Error("NOT FOUND: " + JSON.stringify(a.slice(0, 80)));
    s = s.split(a).join(b);
};

// ---- 1. spawnProcPop helper + hateWrite — inserted right after spawnDamageNumber's closing brace ----
rep(`    dmgContainer.appendChild(dmgNumber);
    setTimeout(() => { if (dmgNumber.parentNode) dmgNumber.parentNode.removeChild(dmgNumber); }, 720);
};`,
`    dmgContainer.appendChild(dmgNumber);
    setTimeout(() => { if (dmgNumber.parentNode) dmgNumber.parentNode.removeChild(dmgNumber); }, 720);
};

// Proc-trigger feedback: small colored labels that float over the combat scene
// (dmg-numbers house style — absolutely positioned, auto-removing, no layout
// shift). side "player" renders lower for player-side procs like decoy/moody.
const spawnProcPop = (key, side = "enemy") => {
    const c = document.querySelector("#dmg-container");
    if (!c || typeof t !== "function") return;
    const el = document.createElement("p");
    el.className = "proc-pop proc-" + key + (side === "player" ? " proc-side-player" : "");
    el.textContent = t("proc." + key);
    el.style.left = (25 + Math.random() * 45) + "%";
    c.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
};

// Hate pinned at 100 by the MAGNET super affix — every hate write routes here.
const hateWrite = (v) => ((player.equippedStats && player.equippedStats.saHateFix) > 0 ? 100 : v);`);

// ---- 2. playerCritRate — DEADEYE super ----
rep(`const playerCritRate = () => Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 100), player.stats.critRate + buffAdd(player.combatBuffs, "critRateAdd"));`,
`const playerCritRate = () => {
    // DEADEYE (super): crit rate is fixed at 100%
    if ((player.equippedStats && player.equippedStats.saCritFull) > 0) return 100;
    return Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 100), player.stats.critRate + buffAdd(player.combatBuffs, "critRateAdd"));
};`);

// ---- 3. abilityMaxUses — OVERSTOCK super ----
rep(`const abilityMaxUses = (id) => {
    const a = ABILITIES[id];
    return a ? (a.uses || 1) : 1;
};`,
`const abilityMaxUses = (id) => {
    const a = ABILITIES[id];
    if (!a) return 1;
    // OVERSTOCK (super): every ability gains +1 use
    const saBonus = ((typeof player !== "undefined" && player.equippedStats && player.equippedStats.saAbUse) > 0) ? 1 : 0;
    return (a.uses || 1) + saBonus;
};`);

// ---- 4. ability-only damage: CANNON super (atkSpd 0.1 tradeoff) — inside the else branch with abDmg ----
rep(`    } else {
        // A.DMG: equipment bonus to ability damage only (total cap 40%)
        const abDmg = Math.min(procCapsCfg().abDmg ?? 40, (player.equippedStats && player.equippedStats.abDmg) || 0);
        if (abDmg > 0) damage = damage * (1 + abDmg / 100);
    }`,
`    } else {
        // A.DMG: equipment bonus to ability damage only (total cap 40%)
        const abDmg = Math.min(procCapsCfg().abDmg ?? 40, (player.equippedStats && player.equippedStats.abDmg) || 0);
        if (abDmg > 0) damage = damage * (1 + abDmg / 100);
        // CANNON (super): attack speed is pinned at 0.1 — ability damage +50% as the tradeoff
        if ((player.equippedStats && player.equippedStats.saSlowPower) > 0) damage = Math.round(damage * 1.5);
    }`);

// ---- 5. charge brake empowerment — normal-attack damage section, after BLEEDER ----
rep(`        // BLEEDER: bonus damage on normal attacks (HP cost applied after the hit lands)
        const bleederPct = (player.equippedStats && player.equippedStats.bleeder) || 0;
        if (bleederPct > 0) damage = Math.round(damage * (1 + bleederPct / 100));
    }`,
`        // BLEEDER: bonus damage on normal attacks (HP cost applied after the hit lands)
        const bleederPct = (player.equippedStats && player.equippedStats.bleeder) || 0;
        if (bleederPct > 0) damage = Math.round(damage * (1 + bleederPct / 100));
        // CHARGE BRAKE (Weapon affix): attacks build charge — at 6 charges the
        // NEXT attack is empowered. The empowered hit consumes the flag here.
        const chargeBrakePct = (player.equippedStats && player.equippedStats.chargeBrake) || 0;
        if (!echo && chargeBrakePct > 0) {
            if (player.chargeBrakeEmpowered) {
                damage = Math.round(damage * (1 + chargeBrakePct / 100));
                player.chargeBrakeEmpowered = false;
                spawnProcPop("charge");
                addCombatLog(tParams("cb.proc.charge", { name: player.name }));
            }
            player.chargeBrakeStacks = (player.chargeBrakeStacks || 0) + 1;
            if (player.chargeBrakeStacks >= 6) {
                player.chargeBrakeStacks = 0;
                player.chargeBrakeEmpowered = true;
            }
        }
    }`);

// ---- 6. universal super/affix damage multipliers — after the RESONATE block ----
rep(`        if (_rCount > 0) damage = Math.round(damage * (1 + Math.min(_rCount * _rsn, procCapsCfg().resonate ?? 60) / 100));
    }`,
`        if (_rCount > 0) damage = Math.round(damage * (1 + Math.min(_rCount * _rsn, procCapsCfg().resonate ?? 60) / 100));
    }
    // MUSCLE HEAD: all damage dealt +X% (the HP bonus lives in calculateStats,
    // the damage-taken penalty in enemyAttack)
    const _musclePct = (player.equippedStats && player.equippedStats.muscleHead) || 0;
    if (_musclePct > 0) damage = Math.round(damage * (1 + _musclePct / 100));
    // SLAY (super): all damage dealt +33%
    if ((player.equippedStats && player.equippedStats.saDmgUp) > 0) damage = Math.round(damage * 1.33);
    // GREED (super): +0.01% damage per crystal held — hoarding itself becomes a build
    const _saGemPower = (player.equippedStats && player.equippedStats.saGemPower) > 0;
    if (_saGemPower && (player.crystals || 0) > 0) damage = Math.round(damage * (1 + player.crystals * 0.0001));`);

// ---- 7. poison + CLEAVER procs — inside the normal on-hit chain, after flourish block ----
rep(`        // Flourish: chance for the attack to strike twice for full damage
        const flourishPct = (player.equippedStats && player.equippedStats.flourish) || 0;
        if (flourishPct > 0 && enemy.stats.hp > 0 && Math.random() * 100 < flourishPct) {
            const bonus = Math.max(1, damage);
            enemy.stats.hp -= bonus;
            spawnDamageNumber(bonus, out.crit);
            addCombatLog(tParams("cb.flourish", { name: player.name, target: enemy.name }));
        }
    }`,
`        // Flourish: chance for the attack to strike twice for full damage
        const flourishPct = (player.equippedStats && player.equippedStats.flourish) || 0;
        if (flourishPct > 0 && enemy.stats.hp > 0 && Math.random() * 100 < flourishPct) {
            const bonus = Math.max(1, damage);
            enemy.stats.hp -= bonus;
            spawnDamageNumber(bonus, out.crit);
            addCombatLog(tParams("cb.flourish", { name: player.name, target: enemy.name }));
        }
        // POISON: 33% chance on attack — DoT of X% enemy max HP per second for
        // 5s. Own slot (never competes with ability dots); re-procs refresh.
        const poisonPct = (player.equippedStats && player.equippedStats.poison) || 0;
        if (poisonPct > 0 && enemy.stats.hp > 0 && Math.random() * 100 < (((typeof BAL !== "undefined" && BAL.procFx) || {}).poisonChance ?? 33)) {
            enemy.affixPoison = { dps: Math.max(1, Math.round(enemy.stats.hpMax * poisonPct / 100)), ticks: 5 };
            spawnProcPop("poison");
            addCombatLog(tParams("cb.proc.poison", { name: enemy.name }));
        }
    }
    // CLEAVER (super): 10% chance for any normal attack to unleash cleave —
    // a bonus 260% hit with the real cleave fx/sfx feedback.
    if (normal && !echo && !out.dodged && damage > 0 && enemy.stats.hp > 0
        && ((player.equippedStats && player.equippedStats.saCleave) > 0) && Math.random() * 100 < 10) {
        spawnProcPop("cleave");
        playAbilityFx("cleave");
        if (typeof sfxCleave !== "undefined" && sfxCleave) sfxCleave.play();
        dealPlayerDamage({ mult: 2.6, hitFx: "ability" });
    }`);

// ---- 8. BARRAGE split — replace the single damage number with 5 chunks ----
rep(`    // Damage numbers
    if (!out.dodged) spawnDamageNumber(damage, out.crit);
    return out;`,
`    // Damage numbers — BARRAGE (super): every damage instance splits visually
    // into 5 hits (same total; first chunk carries the rounding remainder).
    if (!out.dodged) {
        if (((player.equippedStats && player.equippedStats.saSplitHit) > 0) && damage > 0) {
            const chunk = Math.max(1, Math.floor(damage / 5));
            for (let i = 0; i < 5; i++) {
                spawnDamageNumber(i === 0 ? damage - chunk * 4 : chunk, out.crit);
            }
        } else {
            spawnDamageNumber(damage, out.crit);
        }
    }
    return out;`);

// ---- 9. hate write sites — pin at 100 with MAGNET ----
rep(`        if (!echo) player.hate = (Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0))
            + (hateCfg().normalAtk ?? 1) * (1 + ((player.equippedStats && player.equippedStats.hateGain) || 0) / 100);`,
`        if (!echo) player.hate = hateWrite((Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0))
            + (hateCfg().normalAtk ?? 1) * (1 + ((player.equippedStats && player.equippedStats.hateGain) || 0) / 100));`);
rep(`    player.hate = (Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0))
        + (a.hate || 0) * (1 + ((player.equippedStats && player.equippedStats.hateGain) || 0) / 100);`,
`    player.hate = hateWrite((Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0))
        + (a.hate || 0) * (1 + ((player.equippedStats && player.equippedStats.hateGain) || 0) / 100));`);

// ---- 10. combatSecondTick additions — moody / decoy / poison ticks / HALO sanctuary ----
// anchor: the supporter HoT block tail inside combatSecondTick
rep(`    const _s = supporterCurrent();
    if (_s && _s.hot && _s.hot.ticks > 0 && !_s.dead && _s.stats.hp > 0 && _s.stats.hp < _s.stats.hpMax) {`,
`    // POISON (affix): own DoT slot — mirrors the ability dot handling above.
    if (enemy && enemy.affixPoison && enemy.affixPoison.ticks > 0 && enemy.stats.hp > 0) {
        enemy.stats.hp -= enemy.affixPoison.dps;
        enemy.affixPoison.ticks--;
        if (enemy.affixPoison.ticks <= 0) delete enemy.affixPoison;
        if (enemy.stats.hp < 1) {
            enemy.stats.hp = 0;
            enemy.stats.hpPercent = 0;
            enemyLoadStats();
            hpValidation();
            return;
        }
        enemy.stats.hpPercent = Math.round((enemy.stats.hp / enemy.stats.hpMax) * 100);
        enemyLoadStats();
    }
    // MOODY (affix): every 3s a coin flip — damage +X% or -(X/3)% for 3s; the
    // downswing also drops damage taken by X/5% (compensation, user-confirmed).
    const _moodyPct = (player.equippedStats && player.equippedStats.moody) || 0;
    if (_moodyPct > 0 && combatSeconds > 0 && combatSeconds % 3 === 0) {
        if (Math.random() < 0.5) {
            pushPlayerBuff("atkMult", 1 + _moodyPct / 100, 3);
            spawnProcPop("moodyUp", "player");
            addCombatLog(tParams("cb.proc.moodyUp", { pct: Math.round(_moodyPct) }));
        } else {
            pushPlayerBuff("atkMult", 1 - (_moodyPct / 3) / 100, 3);
            pushPlayerBuff("damageTakenMult", 1 - (_moodyPct / 5) / 100, 3);
            spawnProcPop("moodyDown", "player");
            addCombatLog(tParams("cb.proc.moodyDown", { pct: Math.round(_moodyPct / 3) }));
        }
    }
    // DECOY (affix): every X seconds (rolled 2-6) gain a charge that nullifies
    // one enemy hit. One charge max — re-grants while holding are skipped.
    const _decoySec = Math.max(2, Math.round((player.equippedStats && player.equippedStats.decoy) || 0));
    if (_decoySec > 0 && combatSeconds > 0 && combatSeconds % _decoySec === 0 && !player.decoyReady) {
        player.decoyReady = true;
        spawnProcPop("decoy", "player");
        addCombatLog(tParams("cb.proc.decoy", { name: player.name }));
    }
    // HALO (super): sanctuary triggers every 5s — base-rank values
    // (heal 30% max HP, shield 20%, reflect 40% for 12s).
    if (((player.equippedStats && player.equippedStats.saSanctuary) > 0) && combatSeconds > 0 && combatSeconds % 5 === 0) {
        applyPlayerHeal(Math.round(player.stats.hpMax * 0.3));
        player.shield = (player.shield || 0) + Math.round(player.stats.hpMax * 0.2);
        pushPlayerBuff("reflectPct", 1, 12, 40);
        playAbilityFx("sanctuary");
        spawnProcPop("sanctuary", "player");
        addCombatLog(tParams("cb.proc.sanctuary", { name: player.name }));
    }
    const _s = supporterCurrent();
    if (_s && _s.hot && _s.hot.ticks > 0 && !_s.dead && _s.stats.hp > 0 && _s.stats.hp < _s.stats.hpMax) {`);

fs.writeFileSync("assets/js/classes.js", s);
console.log("classes.js patched");
