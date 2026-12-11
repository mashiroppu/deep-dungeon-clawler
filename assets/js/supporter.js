// ===== Supporter system (仮実装: 2種類) =====
// player.supporterId に選択ID("guardian"|"cleric")を永続化し、
// player.supporter に戦闘ランタイム状態を保持する(戦闘開始時に再構築)。
// - レベルは主人公と同期し、ステータスは player.stats × 各係数から算出
// - 独自HPゲージを持ち、敵はヘイト値で攻撃対象を抽選する
// - 固定アビリティ3種はカード内ボタンから手動発動(個別クールダウン)
// - 死亡するとその戦闘中は行動不能(グレーアウト)。次の戦闘開始時に全回復で復帰(仮仕様)

// Balance sheet accessor — falls back to the in-file defaults when
// balance.js (globalThis.BAL) is not loaded. NOTE: read at eval time,
// so supporter.js MUST load after balance.js (index.html/script-order-guard).
const SUP_BAL_CFG = (typeof BAL !== "undefined" && BAL.supporter) || {};
const supBalVal = (id, k, dflt) => { const v = (SUP_BAL_CFG[id] || {})[k]; return v == null ? dflt : v; };
// Nested accessor for the `ab` ability-power sub-object (balance.js: supporter.<id>.ab)
const supAbVal = (id, k, dflt) => { const v = (supBalVal(id, "ab", {}) || {})[k]; return v == null ? dflt : v; };

const SUPPORTERS = {
    guardian: {
        name: "Guardian",
        icon: "ra-heavy-shield",
        color: "#4a90d9",
        // 主人公ステータスに掛ける係数。タンク型: HP高・火力低・ヘイト大
        hpMult: supBalVal("guardian", "hp", 1.3), atkMult: supBalVal("guardian", "atk", 0.55), defMult: supBalVal("guardian", "def", 2.3), atkSpd: supBalVal("guardian", "atkSpd", 0.9), critRate: supBalVal("guardian", "critRate", 5), critDmg: supBalVal("guardian", "critDmg", 50), growth: supBalVal("guardian", "growth", 0),
        hate: supBalVal("guardian", "hate", 20), // 開始ヘイト値。被弾率 = hate/(両者の合計)
        hatePerAtk: supBalVal("guardian", "hatePerAtk", 4), // 攻撃1回ごとのヘイト上昇(タンクは高め)
        playerHateStart: supBalVal("guardian", "playerHateStart", 0), // 開始share: 0 → ガーディアン100%から開始
        // 常時被ダメージ軽減(タンクの素養。Bulwarkバフとは別枠で乗算)
        dmgTaken: supBalVal("guardian", "dmgTaken", 0.8),
        // 装備不可の補正: 装備相当のステータスブースト(乗算+副ステータス加算)
        gearEq: supBalVal("guardian", "gearEq", { hp: 1.4, atk: 1.2, def: 1.4, critRate: 10, critDmg: 40, dodge: 5 }),
        abilities: [
            { id: "s_provoke", name: "Provoke", icon: "img:assets/icon/abilities/provoke.png?v=2", cd: 14, uses: 2, rec: 1.5 },
            { id: "s_bulwark", name: "Bulwark", icon: "img:assets/icon/abilities/bulwark.png?v=1", cd: 14, uses: 2, rec: 1.5 },
            { id: "s_slam", name: "Shield Slam", icon: "img:assets/icon/abilities/shield-slam.png?v=1", cd: 8, uses: 4, rec: 0.75 },
        ],
    },
    cleric: {
        name: "Cleric",
        icon: "ra-angel-wings",
        color: "#8ad96a",
        // ヒーラー型: 後衛なのでヘイト小。常時リジェネで主人公を癒し続けるのが売り
        hpMult: supBalVal("cleric", "hp", 0.85), atkMult: supBalVal("cleric", "atk", 0.7), defMult: supBalVal("cleric", "def", 1.0), atkSpd: supBalVal("cleric", "atkSpd", 0.8), critRate: supBalVal("cleric", "critRate", 5), critDmg: supBalVal("cleric", "critDmg", 50), growth: supBalVal("cleric", "growth", 0),
        hate: supBalVal("cleric", "hate", 5), // 開始ヘイト値(後衛なので低め)
        hatePerAtk: supBalVal("cleric", "hatePerAtk", 1), // 攻撃1回ごとのヘイト上昇
        playerHateStart: supBalVal("cleric", "playerHateStart", 5), // 開始share: hate同値 → 50/50
        // 常時被ダメージ軽減(僧衣の加護) + 主人公への常時リジェネ(最大HP%/秒)
        dmgTaken: supBalVal("cleric", "dmgTaken", 0.9),
        partyRegen: supBalVal("cleric", "partyRegen", 1.0),
        // 装備不可の補正: 装備相当のステータスブースト(乗算+副ステータス加算)
        gearEq: supBalVal("cleric", "gearEq", { hp: 1.2, atk: 1.3, def: 1.2, critRate: 10, critDmg: 40, dodge: 10 }),
        abilities: [
            { id: "s_heal", name: "Heal", icon: "ra-health-increase", cd: 16, uses: 2, rec: 2, ally: true },
            { id: "s_blessing", name: "Blessing", icon: "ra-aura", cd: 16, uses: 1, rec: 0.5, ally: true },
            { id: "s_smite", name: "Smite", icon: "ra-lightning-sword", cd: 8, uses: 4, rec: 0.75 },
        ],
    },
};
// balance.js: BAL.supporter.<id>.abDef — per-ability {cd/uses/rec} overrides
for (const _sid in SUPPORTERS) {
    const _ov = supBalVal(_sid, "abDef", {}) || {};
    (SUPPORTERS[_sid].abilities || []).forEach(a => { if (_ov[a.id]) Object.assign(a, _ov[a.id]); });
}

// 現在のサポーター定義(未選択/不明ID → null)
const supporterDef = () => SUPPORTERS[player.supporterId] || null;
// 戦闘ランタイム状態(startCombatで構築)
const supporterCurrent = () => (player.supporter && player.supporter.id === player.supporterId) ? player.supporter : null;
const supporterAlive = () => {
    const s = supporterCurrent();
    return !!s && !s.dead && s.stats.hp > 0;
};

// 戦闘開始時: 主人公ステータスからサポーター状態を構築
const supporterSetup = () => {
    delete player.supporter;
    const def = supporterDef();
    if (!def) return;
    const g = def.gearEq || {};
    // growth: per-player-level stat scaling on top of the player-stat link (0 = pure link)
    const _gscale = 1 + (def.growth || 0) * Math.max(0, (player.lvl || 1) - 1);
    const hpMax = Math.max(1, Math.round(player.stats.hpMax * def.hpMult * (g.hp || 1) * _gscale));
    player.supporter = {
        id: player.supporterId,
        dead: false,
        hate: def.hate,
        tauntUntil: 0,
        shield: 0,          // シールド吸収量(ally対象のshield技で付与)
        buffs: [],          // { type, mult, add, pow, expire } — typedバフ(プレイヤーcombatBuffsと同形。旧{mult,expire}はdamageTakenMult扱い)
        abilityCds: {},     // id -> combatNow() timestamp (refill cooldown)
        abilityRecs: {},    // id -> combatNow() timestamp (per-ability recovery)
        abilityCharges: {}, // id -> remaining uses (missing entry = full stock)
        dmgTakenMult: def.dmgTaken || 1, // 常時被ダメージ軽減
        partyRegen: def.partyRegen || 0, // 主人公への秒間回復(最大HP%)
        regenAt: combatNow() + 1000,     // 次のリジェネティック時刻
        stats: {
            hp: hpMax, hpMax,
            atk: Math.round(player.stats.atk * def.atkMult * (g.atk || 1) * _gscale),
            def: Math.round(player.stats.def * def.defMult * (g.def || 1) * _gscale),
            atkSpd: def.atkSpd,
            critRate: def.critRate + (g.critRate || 0),
            critDmg: def.critDmg + (g.critDmg || 0),
            dodge: g.dodge || 0,
        },
    };
    // 開始share: playerHateStart 指定がなければ hate と同値(50/50)が既定
    player.hate = hateWrite(def.playerHateStart ?? def.hate ?? (hateCfg().base ?? 0));
};

// 敵の攻撃対象抽選: サポーターが取る割合 = hate / (両者のhate合計)
// 両者のhateは攻撃で増え続け、shareは常に100%に正規化される。
// Provoke 中は常にサポーターが盾になる
const supporterHateShare = () => {
    const s = supporterCurrent();
    if (!s || s.dead) return 0;
    if (s.tauntUntil > combatNow()) return 1;
    const ph = Math.max(0, Number.isFinite(player.hate) ? player.hate : 0);
    const sh = Math.max(0, Number.isFinite(s.hate) ? s.hate : 0);
    const denom = sh + ph;
    return denom > 0 ? sh / denom : 0;
};

// プレイヤーカードの被弾率表示(自身のhate share)。サポーター不在時は100%
const renderPlayerHateChip = () => {
    const chip = document.querySelector('#player-hate-chip');
    if (!chip) return;
    const share = supporterAlive() ? 1 - supporterHateShare() : 1;
    chip.innerHTML = `${t("sup.hate")} ${Math.round(share * 100)}%`;
    chip.title = t("sup.hateP.desc");
};

// サポーター簡易ダメージエンジン(主人公用 dealPlayerDamage の縮小版):
// 装備/バフ/パッシブの全オンヒット処理は対象外、敵側のDEFデバフは適用。
const dealSupporterDamage = (mult) => {
    const out = { damage: 0, crit: false, dodged: false };
    const s = supporterCurrent();
    if (!s || s.dead || s.stats.hp <= 0 || enemyDead || !enemy || !enemy.stats || enemy.stats.hp <= 0) return out;
    const defDebuff = enemyDebuffMult("defMult");
    let damage = s.stats.atk * mult * supporterBuffMult("atkMult") * (s.stats.atk / (s.stats.atk + enemy.stats.def * defDebuff));
    const _dr = ((typeof BAL !== "undefined" && BAL.dmgRoll) || {});
    damage *= (_dr.min ?? 0.9) + Math.random() * (_dr.range ?? 0.2);
    if (Math.floor(Math.random() * 100) < Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 75), s.stats.critRate + supporterBuffAdd("critRateAdd"))) {
        out.crit = true;
        damage = damage * (1 + (s.stats.critDmg + supporterBuffAdd("critDmgAdd")) / 100);
    }
    damage = Math.round(damage * petrifyDamageMult());
    out.damage = Math.max(0, damage);
    enemy.stats.hp -= out.damage;
    spawnDamageNumber(out.damage, out.crit);
    hpValidation();
    enemyLoadStats();
    return out;
};

// サポーター通常攻撃ループ(主人公の playerAttack と同構造)
const supporterAttack = () => {
    const s = supporterCurrent();
    if (!player.inCombat || playerDead || enemyDead || !s || s.dead || s.stats.hp <= 0) return;
    if (combatSpeed() <= 0) {
        setTimeout(supporterAttack, 250);
        return;
    }
    const out = dealSupporterDamage(1);
    // Afterimage(ally対象で付与された場合): プレイヤー側(classes.js)と同じ連撃proc
    const aiBuff = (s.buffs || []).find(b => b.type === "afterimage" && b.expire > combatNow());
    if (!enemyDead && aiBuff && out.damage > 0) {
        const pw = aiBuff.pow ?? 0.35;
        let chains = 0;
        while (chains < (procCapsCfg().afterimageMax ?? 10) && !enemyDead && Math.random() < 0.3 * pw) {
            chains++;
            const bonus = Math.max(1, Math.round(out.damage * 0.5 * pw));
            enemy.stats.hp -= bonus;
            spawnDamageNumber(bonus, false);
        }
        if (chains) { hpValidation(); enemyLoadStats(); addCombatLog(tParams("cb.afterimages", { name: t("sup." + s.id), n: chains, s: chains > 1 ? "s" : "" })); }
    }
    // 攻撃するほど狙われる: サポーターのヘイトも上昇していく
    s.hate = (Number.isFinite(s.hate) ? s.hate : 0) + ((supporterDef() || {}).hatePerAtk || 0);
    supporterLoadStats();
    setTimeout(supporterAttack, nextAtkDelay(1000 / (s.stats.atkSpd * supporterBuffMult("atkSpdMult"))));
};

// 被弾軽減: Bulwark 等のバフで乗算
const supporterDmgMult = () => {
    const s = supporterCurrent();
    if (!s) return 1;
    const now = combatNow();
    let m = s.dmgTakenMult || 1; // 常時軽減(タンク素養等)
    // type未指定の旧形式は damageTakenMult として読む(セーブ互換)
    (s.buffs || []).forEach(b => { if (b.expire > now && (!b.type || b.type === "damageTakenMult")) m *= b.mult; });
    return m;
};

// ===== Supporter-side buff/effect receivers (ally-targeted abilities) =====
// プレイヤーの pushPlayerBuff/buffMult/buffAdd(classes.js)と同じ形でサポーターに積む
const pushSupporterBuff = (type, mult, sec, add = 0, pow = 0) => {
    const s = supporterCurrent();
    if (!s) return;
    s.buffs = s.buffs || [];
    s.buffs.push({ type, mult, add, pow, expire: combatNow() + Math.round(sec * 1000) });
};
const supporterBuffMult = (type) => { const s = supporterCurrent(); return s ? buffMult(s.buffs, type) : 1; };
const supporterBuffAdd = (type) => { const s = supporterCurrent(); return s ? buffAdd(s.buffs, type) : 0; };
// 対象の最大HP%回復(プレイヤー側 healPlayerPct と同じ口径: 対象自身のhpMax基準)
const healSupporterPct = (pct) => {
    const s = supporterCurrent();
    if (!s || s.dead) return;
    const before = s.stats.hp;
    s.stats.hp = Math.min(s.stats.hpMax, s.stats.hp + Math.round(s.stats.hpMax * pct / 100));
    const healed = s.stats.hp - before;
    if (healed > 0) addCombatLog(tParams("cb.ab.recovers", { name: t("sup." + s.id), hp: nFormatter(healed) }));
    refreshSupporterHp();
};

// 敵の一撃がサポーターに決定した後の解決(combat.js から呼ばれる)
// damage には既に敵側修飾(クリティカル/乱数/heavy/enrage等)が乗っている
const supporterTakeHit = (damage, lifesteal) => {
    const out = { dodged: false, applied: 0 };
    const s = supporterCurrent();
    if (!s || s.dead) return out;
    // Dodge roll: supporter dodge only (enemies have no accuracy stat)
    const dodge = Math.max(0, Math.min(((typeof BAL !== "undefined" && BAL.dodgeCap) || 75), s.stats.dodge || 0));
    if (damage > 0 && dodge > 0 && Math.random() * 100 < dodge) {
        addCombatLog(tParams("cb.attackMisses", { name: enemy.name, target: t("sup." + s.id) }));
        out.dodged = true;
        return out;
    }
    damage = Math.round(damage * supporterDmgMult());
    // シールド吸収(ally対象のshield技で付与) — プレイヤー側と同じく軽減後のダメージを吸収
    if (s.shield > 0 && damage > 0) {
        const abs = Math.min(s.shield, damage);
        s.shield -= abs;
        damage -= abs;
        out.absorbed = abs;
    }
    out.applied = damage;
    s.stats.hp -= damage;
    // Reflect buffs(ally対象で付与): 被ダメの%を敵に返す(プレイヤー側 combat.js と同じ処理)
    const reflectPct = supporterBuffAdd("reflectPct");
    if (reflectPct > 0 && damage > 0 && !enemyDead) {
        const refDmg = Math.round(damage * reflectPct / 100);
        enemy.stats.hp -= refDmg;
        addCombatLog(tParams("cb.reflects", { name: t("sup." + s.id), dmg: nFormatter(refDmg) }));
        spawnDamageNumber(refDmg, false);
        hpValidation();
        enemyLoadStats();
    }
    if (lifesteal > 0 && damage > 0) enemy.stats.hp = Math.min(enemy.stats.hpMax, enemy.stats.hp + lifesteal);
    if (s.stats.hp < 1) {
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
        }
        // 対象選択モード中に死亡: 発動側なら全解除、対象側なら自身のtargetableだけ消す
        if (typeof pendingAllyAbility !== "undefined" && pendingAllyAbility) {
            if (pendingAllyAbility.side === "supporter") clearAllyTargeting();
            else { const sp = document.querySelector("#supporterPanel"); if (sp) sp.classList.remove("targetable"); }
        }
    } else {
        refreshSupporterHp();
    }
    // 被弾演出: 主人公の playerPanel と同じ shake + hit フラッシュ
    const panel = document.querySelector('#supporterPanel');
    if (panel) {
        panel.classList.add("animation-shake");
        panel.classList.add("player-hit");
        setTimeout(() => {
            panel.classList.remove("animation-shake");
            panel.classList.remove("player-hit");
        }, 300);
    }
    return out;
};

// ===== Supporter abilities (手動・個別CD) =====
const SUPPORTER_ABILITY_RUNS = {
    // Guardian: provokeSec秒間 全攻撃を自身に向かわせる
    s_provoke: () => {
        const s = supporterCurrent();
        s.tauntUntil = combatNow() + supAbVal("guardian", "provokeSec", 10) * 1000;
    },
    // Guardian: bulwarkSec秒間 被ダメージ-bulwarkPct%
    s_bulwark: () => {
        const s = supporterCurrent();
        s.buffs.push({ type: "damageTakenMult", mult: 1 - supAbVal("guardian", "bulwarkPct", 50) / 100, expire: combatNow() + supAbVal("guardian", "bulwarkSec", 8) * 1000 });
    },
    // Guardian: ATKのslamPct%ダメージ
    s_slam: () => dealSupporterDamage(supAbVal("guardian", "slamPct", 300) / 100),
    // Cleric: 対象の最大HPのhealPct%回復(ally対象: プレイヤー or 自分)
    s_heal: (a, target) => {
        if (target === "supporter") {
            healSupporterPct(supAbVal("cleric", "healPct", 35));
        } else {
            applyPlayerHeal(Math.round(player.stats.hpMax * supAbVal("cleric", "healPct", 35) / 100));
            playerLoadStats();
        }
    },
    // Cleric: 対象の与ダメ+blessingPct%(blessingSec秒)(ally対象: プレイヤー or 自分)
    s_blessing: (a, target) => {
        const mult = 1 + supAbVal("cleric", "blessingPct", 20) / 100;
        if (target === "supporter") {
            pushSupporterBuff("atkMult", mult, supAbVal("cleric", "blessingSec", 10));
        } else {
            player.combatBuffs = player.combatBuffs || [];
            player.combatBuffs.push({ type: "atkMult", mult, expire: combatNow() + supAbVal("cleric", "blessingSec", 10) * 1000 });
        }
    },
    // Cleric: ATKのsmitePct%ダメージ
    s_smite: () => dealSupporterDamage(supAbVal("cleric", "smitePct", 150) / 100),
};

// Ability descriptions built from the live balance values (i18n sup.abdesc.* templates)
const supAbDescText = (id) => {
    const P = {
        s_provoke: { sec: supAbVal("guardian", "provokeSec", 10) },
        s_bulwark: { pct: supAbVal("guardian", "bulwarkPct", 50), sec: supAbVal("guardian", "bulwarkSec", 8) },
        s_slam: { pct: supAbVal("guardian", "slamPct", 300) },
        s_heal: { pct: supAbVal("cleric", "healPct", 35) },
        s_blessing: { pct: supAbVal("cleric", "blessingPct", 20), sec: supAbVal("cleric", "blessingSec", 10) },
        s_smite: { pct: supAbVal("cleric", "smitePct", 150) },
    }[id] || {};
    return tParams("sup.abdesc." + id, P);
};

// ===== Charges + recovery: same model as the player's ability system =====
// s.abilityCharges[id] (0..uses). Missing entry = full stock.
const supporterAbilityDef = (id) => {
    const def = supporterDef();
    return def ? def.abilities.find(x => x.id === id) : null;
};
const supporterMaxUses = (id) => {
    const a = supporterAbilityDef(id);
    return a ? (a.uses || 1) : 1;
};
const supporterAbilityCharges = (id) => {
    const s = supporterCurrent();
    const ch = (s && s.abilityCharges) || {};
    return Math.min(supporterMaxUses(id), Math.max(0, ch[id] ?? supporterMaxUses(id)));
};
const supporterCdLeft = (id) => {
    const s = supporterCurrent();
    if (!s || !s.abilityCds[id]) return 0;
    return Math.max(0, (s.abilityCds[id] - combatNow()) / 1000);
};
const supporterRecLeft = (id) => {
    const s = supporterCurrent();
    const recs = (s && s.abilityRecs) || {};
    return Math.max(0, ((recs[id] || 0) - combatNow()) / 1000);
};
const supporterAbilityReady = (id) => {
    const s = supporterCurrent();
    if (!s || s.dead || s.stats.hp <= 0) return false;
    return supporterAbilityCharges(id) >= 1 && supporterRecLeft(id) <= 0;
};

const useSupporterAbility = (id, target = "player") => {
    const s = supporterCurrent();
    const def = supporterDef();
    if (!s || !def || !player.inCombat || playerDead || enemyDead) return;
    if (s.dead) { sfxDeny.play(); return; }
    const a = def.abilities.find(x => x.id === id);
    if (!a) return;
    if (!supporterAbilityReady(id)) { sfxDeny.play(); return; }
    // 対象がサポーター指定でも発動者(自分)が死んでいれば無効 — 保険
    if (target === "supporter" && !supporterAlive()) target = "player";
    s.abilityCharges = s.abilityCharges || {};
    s.abilityCds = s.abilityCds || {};
    s.abilityRecs = s.abilityRecs || {};
    const cur = s.abilityCharges[id] ?? supporterMaxUses(id);
    s.abilityCharges[id] = cur - 1;
    const nowMs = combatNow();
    // Stock empty -> start the full-refill cooldown
    if (cur - 1 <= 0 && (!s.abilityCds[id] || s.abilityCds[id] <= nowMs)) {
        s.abilityCds[id] = nowMs + a.cd * 1000;
    }
    s.abilityRecs[id] = nowMs + (a.rec || 0.3) * 1000;
    sfxAbility.play();
    if (SUPPORTER_ABILITY_RUNS[id]) SUPPORTER_ABILITY_RUNS[id](a, target);
    if (typeof playAbilityFx === "function") playAbilityFx(id, target);
    addCombatLog(tParams("cb.sup.cast", { name: t("sup." + s.id), ab: t("sup.ab." + a.id) }));
    updateSupporterBar();
    restartCssAnim(document.querySelector(`#supporter-ability-bar [data-sab="${id}"]`), "ability-cast");
};

// Charge regen tick — mirrors the player's interval in classes.js
setInterval(() => {
    if (!player) return;
    const s = supporterCurrent();
    if (!s) return;
    const def = supporterDef();
    if (!def) return;
    const now = combatNow();
    s.abilityCharges = s.abilityCharges || {};
    s.abilityCds = s.abilityCds || {};
    for (const a of def.abilities) {
        const max = a.uses || 1;
        const cur = s.abilityCharges[a.id] ?? max;
        if (cur > 0) continue; // only empty stock triggers the refill cooldown
        const nextAt = s.abilityCds[a.id] || 0;
        if (!nextAt) {
            s.abilityCds[a.id] = now + a.cd * 1000;
        } else if (nextAt <= now) {
            s.abilityCharges[a.id] = max;
            delete s.abilityCds[a.id];
        }
    }
    // Cleric passive: heals the hero for partyRegen% of max HP each second.
    // combatNow() freezes on pause, so the tick pauses with the fight.
    // Skipped at full HP / after the enemy falls: avoids refreshing healSurge
    // for free and keeps the reward screen from free-healing.
    if (s.partyRegen > 0 && player.inCombat && !enemyDead && !s.dead && s.stats.hp > 0
        && player.stats.hp > 0 && player.stats.hp < player.stats.hpMax && now >= (s.regenAt || 0)) {
        s.regenAt = now + 1000;
        applyPlayerHeal(Math.round(player.stats.hpMax * s.partyRegen / 100));
        refreshCombatHp();
    }
    updateSupporterBar();
}, (((typeof BAL !== "undefined" && BAL.tick) || {}).abilityMs ?? 200));

// ===== Supporter card UI =====
// カード描画(名前/Lv/ヘイト)。HPバーは refreshSupporterHp が担当
const supporterLoadStats = () => {
    const panel = document.querySelector('#supporterPanel');
    if (!panel) return;
    const def = supporterDef();
    const s = supporterCurrent();
    renderPlayerHateChip();
    if (!def || !s) {
        panel.style.display = "none";
        return;
    }
    panel.style.display = "";
    panel.classList.toggle("party-dead", !!s.dead);
    const info = panel.querySelector('#supporter-info');
    if (info) info.innerHTML = `<i class="ra ${def.icon}" style="color:${def.color}"></i> ${t("sup." + s.id)} Lv.${player.lvl}`;
    const hateChip = panel.querySelector('#supporter-hate-chip');
    const share = s.dead ? 0 : Math.round(supporterHateShare() * 100);
    if (hateChip) {
        hateChip.innerHTML = s.dead ? t("sup.down") : `${t("sup.hate")} ${share}%`;
        hateChip.title = t("sup.hate.desc");
    }
    const hateBar = panel.querySelector('#supporter-hate-bar');
    if (hateBar) setBarFill(hateBar, share);
    renderSupporterBar();
    refreshSupporterHp();
};

const refreshSupporterHp = () => {
    const s = supporterCurrent();
    const hpText = document.querySelector('#supporter-hp-text');
    const hpBar = document.querySelector('#supporter-hp-battle');
    const hpDmg = document.querySelector('#supporter-hp-dmg');
    if (!s || !hpText || !hpBar || !hpDmg) return;
    const pct = s.stats.hpMax > 0 ? Math.max(0, (s.stats.hp / s.stats.hpMax) * 100) : 0;
    hpText.innerHTML = `&nbsp${nFormatter(s.stats.hp)}/${nFormatter(s.stats.hpMax)} (${pct.toFixed(0)}%)`;
    setBarFill(hpBar, pct);
    hpBar.classList.toggle("low-hp", pct < 30);
    setBarFill(hpDmg, pct);
    const panel = document.querySelector('#supporterPanel');
    if (panel) panel.classList.toggle("party-dead", !!s.dead);
};

// サポーターカード内のアビリティバー生成(主人公の renderAbilityBar と同構造)
const renderSupporterBar = () => {
    const bar = document.querySelector('#supporter-ability-bar');
    if (!bar) return;
    const def = supporterDef();
    if (!def) { bar.innerHTML = ""; delete bar.dataset.supId; return; }
    // showCombatInfo は戦闘毎にDOMを再生成するが、playerLoadStats 経由で
    // supporterLoadStats が毎秒級で呼ばれるため、既に描画済みなら作り直さない
    if (bar.dataset.supId === player.supporterId) { updateSupporterBar(); return; }
    bar.dataset.supId = player.supporterId;
    bar.innerHTML = def.abilities.map(a =>
        `<button class="ability-btn" data-sab="${a.id}" title="${t("sup.ab." + a.id)}: ${supAbDescText(a.id)} — x${a.uses || 1} / ${a.cd}s">${abilityIconHtml(a.icon)}</button>`
    ).join("");
    bar.querySelectorAll(".ability-btn").forEach(btn => {
        btn.onclick = () => requestSupporterCast(btn.dataset.sab);
    });
    updateSupporterBar();
};

// CDオーバーレイ更新(updateAbilityBar のサポーター版。combatSecondTickから毎秒呼ぶ)
const updateSupporterBar = () => {
    const bar = document.querySelector('#supporter-ability-bar');
    if (!bar) return;
    bar.querySelectorAll(".ability-btn[data-sab]").forEach(btn => {
        const id = btn.dataset.sab;
        const ch = supporterAbilityCharges(id);
        const ready = supporterAbilityReady(id);
        btn.classList.toggle("on-cd", !ready);
        // Charge count badge (e.g. "x2") — same convention as the player bar
        let cnt = btn.querySelector(".charges");
        if (!cnt) {
            cnt = document.createElement("span");
            cnt.className = "charges";
            btn.appendChild(cnt);
        }
        cnt.textContent = `x${Math.floor(ch)}`;
        cnt.style.opacity = ch >= 1 ? "1" : "0.55";
        // Overlay: recovery lock always; charge-regen countdown only when stock is empty
        const waitLeft = Math.max(supporterRecLeft(id), ch >= 1 ? 0 : supporterCdLeft(id));
        let cdEl = btn.querySelector(".cd");
        if (waitLeft > 0) {
            if (!cdEl) {
                cdEl = document.createElement("span");
                cdEl.className = "cd";
                btn.appendChild(cdEl);
            }
            cdEl.textContent = waitLeft < 10 ? waitLeft.toFixed(1) : Math.ceil(waitLeft);
        } else if (cdEl) {
            cdEl.remove();
        }
    });
};
