// ===== Equipment slots & class weapon proficiency =====
// Each equipment type fills exactly one slot. MagicStone has its own Stone
// slot — Shield and a stone can be worn together.
const equipSlotOf = (item) => {
    if (!item || typeof item !== "object") return null;
    return item.type === "MagicStone" ? "Stone" : item.type;
};
const equipSlotTaken = (slot) => (player.equipped || []).some(it => equipSlotOf(it) === slot);

// Weapon categories each class is proficient with.
// Proficient weapons get +25% item stats; others get -25%.
const CLASS_WEAPONS = {
    warrior: ["Sword", "Axe", "Hammer"],
    mage:    ["Staff", "Dagger"],
    rogue:   ["Dagger", "Flail", "Scythe"],
    lancer:  ["Spear", "Scythe"],
    paladin: ["Mace", "Sword", "Hammer"],
};
const isProficientWeapon = (item) =>
    !!item && item.type === "Weapon" && (CLASS_WEAPONS[player.cls] || []).includes(item.category);

// One-time migration for old saves: equipped items that violate the slot
// rules (duplicates) are moved back to inventory.
const enforceEquipRules = () => {
    if (!player || !Array.isArray(player.equipped)) return;
    const seen = new Set();
    const kept = [];
    const evicted = [];
    for (const item of player.equipped) {
        const slot = equipSlotOf(item);
        if (slot && !seen.has(slot)) {
            seen.add(slot);
            kept.push(item);
        } else {
            evicted.push(item);
        }
    }
    if (!evicted.length) return;
    player.equipped = kept;
    player.inventory.equipment = player.inventory.equipment || [];
    evicted.forEach(it => player.inventory.equipment.push(JSON.stringify(it)));
    saveData();
    playerLoadStats();
};
const AFFIXES = [
    { key: "atkPct",    label: "ATK",    min: 4,  max: 10, w: 3 },
    { key: "hpPct",     label: "HP",     min: 5,  max: 12, w: 3 },
    { key: "defPct",    label: "DEF",    min: 5,  max: 12, w: 2 },
    { key: "atkSpd",    label: "ATK.SPD",min: 3,  max: 8,  w: 2 },
    { key: "vamp",      label: "VAMP",   min: 1,  max: 3,  w: 2 },
    { key: "critRate",  label: "C.RATE", min: 1,  max: 6,  w: 2 },
    { key: "critDmg",   label: "C.DMG",  min: 5,  max: 25, w: 2 },
    { key: "penPct",    label: "PEN",    min: 1,  max: 5,  w: 1 },
    { key: "thorns",    label: "THORN",  min: 0.1,max: 0.3, w: 1 },
    { key: "dodge",     label: "DODGE",  min: 2,  max: 6,  w: 1 },
    { key: "goldFind",  label: "G.FIND", min: 8,  max: 20, w: 1 },
    { key: "expFind",   label: "E.FIND", min: 8,  max: 20, w: 1 },
    { key: "cdr",       label: "CDR",    min: 4,  max: 12, w: 1 },
    // Ability-focused stats (normal affixes, stack across gear; totals capped at use sites)
    { key: "abRegen",   label: "A.REC",  min: 2,  max: 6,  w: 1 },
    { key: "abDmg",     label: "A.DMG",  min: 3,  max: 9,  w: 1 },
    // (abUse affix removed — legacy AB.USE stats now count as +5% CDR each in abilityEffectiveCd)
    // ===== Special proc affixes (nerfed: lower weight + smaller values) =====
    { key: "burst",       label: "BURST",     min: 2,  max: 5,  w: 0.35 },
    { key: "fullHpDmg",   label: "PRIDE",     min: 15, max: 35, w: 0.35 },
    { key: "lowHpDmg",    label: "BERSERK",   min: 10, max: 26, w: 0.35 },
    { key: "attackInvuln",label: "PHASE",     min: 1,  max: 3,  w: 0.35 },
    { key: "hpTradeDmg",  label: "TRIAL",     min: 8,  max: 20, w: 0.35, pair: { key: "trialRegen", label: "REGEN", min: 0.3, max: 2 } },
    { key: "bloodOath",   label: "OATH",      min: 0.05, max: 0.13, w: 0.35 },
    // Normal-attack-only damage (does NOT boost abilities). Equipment total capped at 24%.
    { key: "normAtkPct",  label: "N.ATK",     min: 2,  max: 4,  w: 1 },
    // Enemy ATK.SPD reduction (always-on). Per-value weighted roll — high
    // values are deliberately rare (8 is 2%). Equipment total capped at 55%
    // (aggregation + combat.js use site). Heirloom multiplier applies uncapped;
    // smith rescale/gold enhancement never touch affix stats, so x1.5 is the
    // only growth path.
    { key: "slow",        label: "SLOW",      min: 1,  max: 8,  w: 1, valueWeights: [18, 22, 16, 14, 12, 10, 6, 2] },
    // Flat damage reduction (multiplicative, after DEF — unlike dodge it always
    // works). Equipment total capped at procCaps.guard (default 25%).
    { key: "guard",       label: "GUARD",     min: 1,  max: 3,  w: 1 },
    // Enemy crit mitigation: shaves only the crit bonus, not the base hit.
    // Equipment total capped at procCaps.critGuard (default 75%).
    { key: "critGuard",   label: "C.GRD",     min: 8,  max: 20, w: 1 },
    // Equipment drop chance bonus — the third economy affix beside G.FIND/E.FIND
    { key: "itemFind",    label: "I.FIND",    min: 8,  max: 20, w: 1 },
    // Passive regen (any HP, every 0.5s). TRIAL's pair is a separate pool
    // (trialRegen, still <50%-gated); legacy hpRegen pair lines feed this pool.
    // Total capped at procCaps.hpRegen (default 3%/tick).
    { key: "hpRegen",     label: "REGEN",     min: 0.25, max: 0.75, w: 1 },
    // ===== Signature affixes =====
    { key: "opener",      label: "OPNR",      min: 15, max: 45, w: 0.35 },
    { key: "siphon",      label: "SIPHON",    min: 0.3,max: 1.2,  w: 0.35 },
    { key: "flourish",    label: "FLRSH",     min: 10, max: 25, w: 0.35 },
    { key: "hunterMark",  label: "MARK",      min: 1,  max: 3,  w: 0.35 },
    { key: "critHeal",    label: "C.HEAL",    min: 2,  max: 8,  w: 0.35 },
    { key: "thornViper",  label: "VIPER",     min: 0.5,max: 2,  w: 0.35 },
    { key: "vampThorns",  label: "VTHRN",     min: 7,  max: 25, w: 0.35 },
    { key: "healSurge",   label: "SURGE",     min: 14, max: 28, w: 0.35 },
    { key: "warded75",    label: "WARD",      min: 10, max: 20, w: 0.35 },
    { key: "fury75",      label: "FURY",      min: 7,  max: 17, w: 0.35 },
    { key: "rapidRegen",  label: "RAPID",     min: 0.05,max: 0.2,w: 0.35 },
    { key: "vengeance",   label: "VENGE",     min: 10, max: 40, w: 0.35 },
    { key: "bleeder",     label: "BLEED",     min: 8,  max: 20, w: 0.35 },
    { key: "hateGain",    label: "HATE+",     min: 20, max: 50, w: 0.35 },
    { key: "hateDmg",     label: "GRUDGE",    min: 5,  max: 25, w: 0.35 },
    // Echo: chance for any damage instance (normal attacks AND abilities) to
    // strike a second time, independently re-rolled. Damage-only copy — no
    // extra buff/DoT application, no chain stacking, no echo-of-echo.
    { key: "echo",        label: "ECHO",      min: 10, max: 30, w: 0.35 },
    // Resonate: the enemy's own enhancements feed your damage — +X% per mod,
    // boss phase effect, elite rank and warhorn pick (run-wide, every enemy).
    // Total bonus capped at procCaps.resonate (default 60%).
    { key: "resonate",    label: "RSON",      min: 5,  max: 12, w: 0.35 },
    // Poison: attacks have a 33% chance to apply a poison DoT — X% of the
    // enemy's max HP per second for 5s (own slot, refreshes on re-proc).
    { key: "poison",      label: "POISON",    min: 0.5, max: 1.5, w: 0.35 },
    // Moody: every 3s a coin flip — damage +X% or -(X/4)% for 3s; on the
    // downswing damage taken also drops X/5%. The negative bands scale off
    // the single rolled value via balance.js procFx divisors (down /4, taken /5).
    { key: "moody",       label: "MOODY",     min: 15, max: 45, w: 0.35 },
    // Charge Brake (Weapon only): attacks build charge — the attack after
    // the 6th charge is empowered by +X%.
    { key: "chargeBrake", label: "CHARGE",    min: 100, max: 200, w: 0.35, types: ["Weapon"] },
    // Start Dash: player and supporter attack speed +X% for the first 15s of combat.
    { key: "startDash",   label: "DASH",      min: 15, max: 45, w: 0.35 },
    // Decoy: every X seconds gain a decoy charge that nullifies one enemy hit.
    // Lower rolls are stronger — capped at max even on Heirlooms (mult would hurt).
    { key: "decoy",       label: "DECOY",     min: 4,  max: 8,  w: 0.35 },
    // Muscle Head: damage dealt and max HP +X%, but damage taken +(pair)%.
    { key: "muscleHead",  label: "MUSCLE",    min: 15, max: 45, w: 0.35, pair: { key: "muscleHeadTaken", label: "FRAGILE", min: 10, max: 30 } },
    // Durability: damage taken -X%, but the protection wears 2 points per hit
    // received until it reaches 0. Combat-scoped — re-rolls fresh each fight.
    { key: "durability",  label: "DURA",      min: 20, max: 60, w: 0.35 },
    // Overcrit: crit rate above 100% converts X% of the excess into bonus crit damage
    { key: "overcrit",    label: "OCRIT",     min: 50, max: 100, w: 0.35 },
    // All In: normal attacks deal +X% but only land 75% of the time
    { key: "allIn",       label: "ALLIN",     min: 30, max: 60, w: 0.35 },
    // Guardian: a living supporter takes X% of the damage meant for the player
    { key: "guardian",    label: "GRDN",      min: 10, max: 25, w: 0.35 },
    // Trench: damage taken -X% per second of combat (stacks, capped at use site)
    { key: "trench",      label: "TRNCH",     min: 0.3, max: 0.8, w: 0.35 },
    // Steady Hand: non-critical hits deal +X%
    { key: "steadyhand",  label: "STDY",      min: 8,  max: 20, w: 0.35 },
    // Crit Bleed: critical hits apply a bleed — X% ATK per second for 10s (refreshes)
    { key: "critbleed",   label: "CBLED",     min: 1,  max: 3,  w: 0.35 },
    // Shield Over: X% of overhealing converts into shield
    { key: "shieldover",  label: "OVSH",      min: 30, max: 60, w: 0.35 },
    // Entropy: enemy max HP is shredded X% at combat start (boss-capped at use site)
    { key: "entropy",     label: "ENTRP",     min: 5,  max: 15, w: 0.35 },
    // Delver: damage +X% per dungeon floor (capped at use site)
    { key: "delver",      label: "DELVE",     min: 0.5,max: 1.5,w: 0.35 },
    // Recast: X% chance an ability's charge is not consumed on use
    { key: "recast",      label: "RCAST",     min: 10, max: 25, w: 0.35 },
    // Safeguard: the supporter takes X% less damage
    { key: "safeguard",   label: "SFGD",      min: 15, max: 35, w: 0.35 },
    // Hidden: +2% normal attack, never displayed anywhere
    { key: "secretAtk",   label: "",          min: 2,  max: 2,  w: 1, hidden: true },
];

// ===== Super affixes =====
// Ultra-rare fixed effects rolled independently of the normal affix slots
// (they do NOT consume a slot). Stored in item.affixes with super:true so
// aggregation, display and validation reuse the existing machinery; the
// combat implementations read presence (value is always 1).
const SUPER_AFFIXES = [
    { key: "saHealShare",  label: "LIFELINK" },   // player heals also reach the supporter
    { key: "saAbUse",      label: "OVERSTOCK" },  // all ability use counts +1
    { key: "saDmgUp",      label: "SLAY" },       // damage dealt +33%
    { key: "saDmgDown",    label: "BULWARK" },    // damage taken -33%
    { key: "saSupRevenge", label: "REVENGE" },    // supporter death deals 5% max-HP damage to the enemy
    { key: "saSplitHit",   label: "BARRAGE" },    // every damage instance splits into 5 hits
    { key: "saSlowPower",  label: "CANNON" },     // atkSpd pinned to 0.1, ability damage +50%
    { key: "saHpGuard",    label: "FORTITUDE" },  // no single hit can take more than 55% of max HP
    { key: "saCleave",     label: "CLEAVER" },    // 10% chance for normal attacks to unleash cleave
    { key: "saHateFix",    label: "MAGNET" },     // player hate fixed at 100
    { key: "saQuickFlee",  label: "ESCAPE" },     // fleeing is available from combat start
    { key: "saCritFull",   label: "DEADEYE" },    // crit rate 100%
    { key: "saGemDrop",    label: "FORTUNE" },    // any enemy has a 25% chance to drop a crystal
    { key: "saGemPower",   label: "GREED" },      // damage +0.01% per crystal held
    { key: "saGemKill",    label: "EXECUTOR" },   // spend 100 crystals to slay the enemy outright
    { key: "saSpdOver",    label: "OVERDRIVE" },  // attack speed +1 beyond the cap
    { key: "saSanctuary",  label: "HALO" },       // sanctuary triggers every 5s in combat
    { key: "saWarcryRally", label: "RALLY" },     // war cry duration halves but recasts stack and extend (remaining +6s +1s)
    { key: "saHolyStrike", label: "DIVINITY" },   // holy strike healing x1.5
    { key: "saThornCrit",  label: "THORNLORD" },  // thorns reflect damage can critically strike
];
const SUPER_AFFIX_KEYS = new Set(SUPER_AFFIXES.map(a => a.key));
// balance.js overrides: BAL.affixRanges.<key> = { min?, max?, w? } — unlisted
// keys keep the defaults above. pair affixes (trialRegen) can be overridden too.
const _BAL_AFFIX = (typeof BAL !== "undefined" && BAL.affixRanges) || {};
for (const _a of AFFIXES) {
    for (const _t of [_a, _a.pair].filter(Boolean)) {
        const _o = _BAL_AFFIX[_t.key];
        if (!_o) continue;
        if (_o.min != null) _t.min = _o.min;
        if (_o.max != null) _t.max = _o.max;
        if (_o.w != null) _t.w = _o.w;
        // 上位帯(レアロール): hiChanceの確率で hiMin〜hiMax を抽選(critDmg等)
        if (_o.hiMin != null) _t.hiMin = _o.hiMin;
        if (_o.hiMax != null) _t.hiMax = _o.hiMax;
        if (_o.hiChance != null) _t.hiChance = _o.hiChance;
        // 値ごとの重み付け抽選テーブル(slow等)
        if (Array.isArray(_o.valueWeights)) _t.valueWeights = _o.valueWeights.slice();
    }
}
// Stats that must never appear in item stat lines
const HIDDEN_STAT_KEYS = new Set(["secretAtk"]);
// balance.js section accessors — {} when balance.js is missing so `??` fallbacks fire
const lootCfg = () => ((typeof BAL !== "undefined" && BAL.loot) || {});
const gearStatsCfg = () => ((typeof BAL !== "undefined" && BAL.gearStats) || {});
const smithCfg = () => ((typeof BAL !== "undefined" && BAL.smith) || {});
// Effective scaling for gear stats: floored at gearScaleFloor so item stats always grow
// with item level even when the curse baseline is 1.0 (NORMAL band, no totem).
const gearScaling = () => Math.max((gearStatsCfg().gearScaleFloor ?? 1.1), Math.min((gearStatsCfg().gearScaleCap ?? 2), (dungeon.settings.enemyScaling || 1) * warhornRewardMult()));
// Equipment C.DMG uses a fixed per-line roll band instead of level scaling.
// Keep the band valid even if balance overrides are hand-edited.
const critDmgRollRange = () => {
    const r = gearStatsCfg().critDmgRoll || {};
    const min = Number.isFinite(Number(r.min)) ? Number(r.min) : 5;
    const maxRaw = Number.isFinite(Number(r.max)) ? Number(r.max) : 25;
    return { min, max: Math.max(min, maxRaw) };
};
// Proc-style affixes: mutually exclusive per item, and unique across all equipped gear
// (hpRegen stays out: TRIAL's pair exclusivity is enforced via the hpTradeDmg key,
// so standalone REGEN lines stack like any normal affix)
const SPECIAL_AFFIX_KEYS = new Set(["burst", "fullHpDmg", "lowHpDmg", "attackInvuln", "hpTradeDmg", "bloodOath", "opener", "siphon", "flourish", "hunterMark", "critHeal", "thornViper", "vampThorns", "healSurge", "warded75", "fury75", "rapidRegen", "vengeance", "bleeder", "hateGain", "hateDmg", "echo", "resonate", "poison", "moody", "chargeBrake", "startDash", "decoy", "muscleHead", "durability", "overcrit", "allIn", "guardian", "trench", "steadyhand", "critbleed", "shieldover", "entropy", "delver", "recast", "safeguard"]);
const AFFIX_COUNT = Object.assign({ Rare: 1, Epic: 2, Legendary: 3, Heirloom: 4 }, gearStatsCfg().affixCount);
const STAT_LINE_LABEL = { hp: "HP", atk: "ATK", def: "DEF", atkSpd: "ATK.SPD", vamp: "VAMP", critRate: "C.RATE", critDmg: "C.DMG", hpPct: "HP", atkPct: "ATK", defPct: "DEF", penPct: "PEN", thorns: "THORN", dodge: "DODGE", acc: "ACC", goldFind: "G.FIND", expFind: "E.FIND", cdr: "CDR", abUse: "AB.USE", abRegen: "A.REC", abDmg: "A.DMG", burst: "BURST", fullHpDmg: "PRIDE", lowHpDmg: "BERSERK", attackInvuln: "PHASE", hpTradeDmg: "TRIAL", hpRegen: "REGEN", trialRegen: "REGEN", bloodOath: "OATH", normAtkPct: "N.ATK", opener: "OPNR", siphon: "SIPHON", flourish: "FLRSH", hunterMark: "MARK", critHeal: "C.HEAL", thornViper: "VIPER", vampThorns: "VTHRN", healSurge: "SURGE", warded75: "WARD", fury75: "FURY", rapidRegen: "RAPID", vengeance: "VENGE", bleeder: "BLEED", hateGain: "HATE+", hateDmg: "GRUDGE", slow: "SLOW", echo: "ECHO", resonate: "RSON", guard: "GUARD", critGuard: "C.GRD", itemFind: "I.FIND", poison: "POISON", moody: "MOODY", chargeBrake: "CHARGE", startDash: "DASH", decoy: "DECOY", muscleHead: "MUSCLE", muscleHeadTaken: "FRAGILE", durability: "DURA", saHealShare: "LIFELINK", saAbUse: "OVERSTOCK", saDmgUp: "SLAY", saDmgDown: "BULWARK", saSupRevenge: "REVENGE", saSplitHit: "BARRAGE", saSlowPower: "CANNON", saHpGuard: "FORTITUDE", saCleave: "CLEAVER", saHateFix: "MAGNET", saQuickFlee: "ESCAPE", saCritFull: "DEADEYE", saGemDrop: "FORTUNE", saGemPower: "GREED", saGemKill: "EXECUTOR", saSpdOver: "OVERDRIVE", saSanctuary: "HALO", saWarcryRally: "RALLY", saHolyStrike: "DIVINITY", saThornCrit: "THORNLORD", overcrit: "OCRIT", allIn: "ALLIN", guardian: "GRDN", trench: "TRNCH", steadyhand: "STDY", critbleed: "CBLED", shieldover: "OVSH", entropy: "ENTRP", delver: "DELVE", recast: "RCAST", safeguard: "SFGD" };
const PCT_STATS = new Set(["atkSpd", "vamp", "critRate", "critDmg", "hpPct", "atkPct", "defPct", "penPct", "thorns", "dodge", "acc", "goldFind", "expFind", "cdr", "abRegen", "abDmg", "fullHpDmg", "lowHpDmg", "hpTradeDmg", "hpRegen", "trialRegen", "bloodOath", "normAtkPct", "secretAtk", "opener", "siphon", "flourish", "hunterMark", "critHeal", "thornViper", "vampThorns", "healSurge", "warded75", "fury75", "rapidRegen", "vengeance", "bleeder", "hateGain", "hateDmg", "slow", "echo", "resonate", "guard", "critGuard", "itemFind", "poison", "moody", "chargeBrake", "startDash", "muscleHead", "muscleHeadTaken", "durability", "overcrit", "allIn", "guardian", "trench", "steadyhand", "critbleed", "shieldover", "entropy", "delver", "recast", "safeguard"]);
// Ward affix boost: a warded item's affix lines count stronger — normal AND
// special alike; only super affixes are excluded.
// Compute-time only — the item itself is never mutated, so unwarding or a
// knob change reverts cleanly and nothing can double-apply.
const wardAffixBoostPct = () => ((typeof BAL !== "undefined" && BAL.ward) || {}).affixBoostPct ?? 25;
const isWardBoostedKey = (item, key, isAffix) =>
    !!(item && item.warded && isAffix && !SUPER_AFFIX_KEYS.has(key) && wardAffixBoostPct() > 0);
const formatStatLine = (stat, item, statIdx) => {
    const keys = Object.keys(stat).filter(k => !HIDDEN_STAT_KEYS.has(k));
    if (!keys.length) return "";
    const goldStats = item && Array.isArray(item.goldStats) ? new Set(item.goldStats) : null;
    const goldMult = goldStats && goldStats.size ? 1 + goldEnhancePct(item) : 1;
    const parts = keys.map(key => {
        const label = STAT_LINE_LABEL[key] || key.replace(/([A-Z])/g, ".$1").replace(/crit/g, "c").toUpperCase();
        const boosted = goldStats && goldStats.has(key) && goldMult > 1;
        let val = stat[key];
        if (boosted) val = PCT_STATS.has(key) ? val * goldMult : Math.round(val * goldMult);
        if (SUPER_AFFIX_KEYS.has(key)) return `<span class="super-stat">${label}</span>`;
        // Ward boost mirrors applyEquipmentStats: affix lines only, never supers
        const _idx = typeof statIdx === "number" ? statIdx : -1;
        const _affixLine = _idx >= 0 && item && Array.isArray(item.stats)
            && _idx >= item.stats.length - (item.affixes || []).length;
        const warded = isWardBoostedKey(item, key, _affixLine);
        if (warded) {
            const wm = 1 + wardAffixBoostPct() / 100;
            val = PCT_STATS.has(key) ? val * wm : Math.round(val * wm);
        }
        const rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
        // Flat values trim to 1 decimal — rescale ratios produce long binary
        // fractions and raw String() leaked them into every tooltip
        const txt = PCT_STATS.has(key) ? val.toFixed(2).replace(rx, "$1") + "%" : (Number.isFinite(Number(val)) ? Number(val).toFixed(1).replace(rx, "$1") : String(val));
        if (boosted) return `<span class="gold-stat">${label}+${txt}</span>`;
        return warded ? `<span class="ward-stat">${label}+${txt}</span>` : `${label}+${txt}`;
    });
    return `<li>${parts.join(" ")}</li>`;
};

// ===== Auto-salvage rules (player.salvage) =====
// Priority: sellAffixes match -> sell; keepAffixes match or lvl >= keepLvl -> keep;
// rarity index < rarityMax -> sell; otherwise keep. rarityMax 0 = feature off.
const RARITY_ORDER = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Heirloom"];
const shouldAutoSell = (item) => {
    if (item.locked) return false;
    const cfg = player.salvage;
    if (!cfg || !(cfg.rarityMax > 0) && !(cfg.sellAffixes || []).length) return false;
    const keys = new Set((item.affixes || []).map(a => a.key));
    if ((cfg.sellAffixes || []).some(k => keys.has(k))) return true;
    if ((cfg.keepAffixes || []).some(k => keys.has(k))) return false;
    if ((cfg.keepLvl || 0) > 0 && (item.lvl || 0) >= cfg.keepLvl) return false;
    const idx = RARITY_ORDER.indexOf(item.rarity);
    return idx >= 0 && idx < (cfg.rarityMax || 0);
};
const autoSellItem = (item) => {
    player.gold += itemGold(item);
};

// Weighted-index pick over a per-value table (slow affix). Extracted so the
// bucket boundaries can be tested deterministically with a stubbed rng.
const pickWeightedIndex = (weights) => {
    const tw = weights.reduce((s, x) => s + (Number(x) || 0), 0);
    let rw = Math.random() * tw;
    for (let i = 0; i < weights.length; i++) {
        rw -= (Number(weights[i]) || 0);
        if (rw <= 0) return i;
    }
    return weights.length - 1;
};

const rollAffixes = (equipment) => {
    const affixCount = AFFIX_COUNT[equipment.rarity] || 0;
    equipment.affixes = [];
    const usedAffix = new Set();
    for (let i = 0; i < affixCount; i++) {
        const hasSpecial = equipment.affixes.some(af => SPECIAL_AFFIX_KEYS.has(af.key));
        const pool = AFFIXES.filter(a => !usedAffix.has(a.key) && !(hasSpecial && SPECIAL_AFFIX_KEYS.has(a.key)) && (!a.types || a.types.includes(equipment.type)));
        if (!pool.length) break;
        const totalW = pool.reduce((sum, a) => sum + a.w, 0);
        let r = Math.random() * totalW;
        let pick = pool[pool.length - 1];
        for (const a of pool) { r -= a.w; if (r <= 0) { pick = a; break; } }
        usedAffix.add(pick.key);
        const mult = equipment.rarity === "Heirloom" ? (gearStatsCfg().heirloomAffixMult ?? 1.5) : 1;
        let val;
        if (Array.isArray(pick.valueWeights) && pick.valueWeights.length) {
            // Per-value weighted roll: table index i = value (min + i). The
            // table IS the design — hiChance bands do not apply — but the
            // Heirloom multiplier still scales the result (user decision).
            val = Math.round((pick.min + pickWeightedIndex(pick.valueWeights)) * mult * 10) / 10;
        } else {
        // 上位帯がある場合はhiChanceの確率で hiMin〜hiMax、通常は min〜max を抽選
        const _hi = pick.hiChance && pick.hiMin != null && pick.hiMax != null && Math.random() < pick.hiChance;
        val = Math.round(randomizeDecimal(_hi ? pick.hiMin : pick.min, _hi ? pick.hiMax : pick.max) * mult * 10) / 10;
        }
        // PEN is capped at 5% per item regardless of rarity multiplier
        if (pick.key === "penPct") val = Math.min(pick.max, val);
        // ECHO follows the recorded design cap (max 30%) even on Heirlooms
        if (pick.key === "echo") val = Math.min(pick.max, val);
        // DECOY: longer intervals are strictly worse — Heirloom mult must not inflate them
        if (pick.key === "decoy") val = Math.min(pick.max, val);
        // C.DMG is capped to its configured roll band even on Heirlooms
        if (pick.key === "critDmg") val = Math.min(pick.max, Math.max(pick.min, val));
        let pairKey = null, pairVal = null;
        if (pick.pair) {
            pairKey = pick.pair.key;
            pairVal = Math.round(randomizeDecimal(pick.pair.min, pick.pair.max) * mult * 10) / 10;
        }
        equipment.affixes.push({ key: pick.key, value: val, pairKey, pairValue: pairVal });
        equipment.stats.push(pairKey ? { [pick.key]: val, [pairKey]: pairVal } : { [pick.key]: val });
    }
};

const genItemUid = () => "eq_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

const createEquipment = () => {
    const equipment = {
        category: null,
        attribute: null,
        type: null,
        rarity: null,
        lvl: null,
        tier: null,
        value: null,
        stats: [],
        uid: genItemUid(),
    };

    // Generate random equipment attribute
    // Damage -> Weapon, Defense -> armor slot, Arcane -> MagicStone
    const _ar = (lootCfg().attributeRoll) || {};
    const roll = Math.random();
    if (roll < (_ar.damage ?? 0.40)) {
        equipment.attribute = "Damage";
    } else if (roll < (_ar.defense ?? 0.85)) {
        equipment.attribute = "Defense";
    } else {
        equipment.attribute = "Arcane";
    }

    // Generate random equipment name and type based on attribute
    if (equipment.attribute == "Damage") {
        const equipmentCategories = ["Sword", "Axe", "Hammer", "Dagger", "Flail", "Scythe", "Staff", "Spear", "Mace"];
        equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        equipment.type = "Weapon";
    } else if (equipment.attribute == "Defense") {
        const armorTypes = ["Armor", "Shield", "Helmet", "Legs", "Hands", "Charm"];
        equipment.type = armorTypes[Math.floor(Math.random() * armorTypes.length)];
        if (equipment.type == "Armor") {
            const equipmentCategories = ["Plate", "Chain", "Leather"];
            equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        } else if (equipment.type == "Shield") {
            const equipmentCategories = ["Tower", "Kite", "Buckler"];
            equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        } else if (equipment.type == "Helmet") {
            const equipmentCategories = ["Great Helm", "Horned Helm"];
            equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        } else if (equipment.type == "Legs") {
            const equipmentCategories = ["Greaves", "Boots", "Sabatons"];
            equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        } else if (equipment.type == "Hands") {
            const equipmentCategories = ["Gauntlets", "Gloves", "Claws"];
            equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        } else if (equipment.type == "Charm") {
            const equipmentCategories = ["Amulet", "Ring", "Talisman"];
            equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
        }
    } else if (equipment.attribute == "Arcane") {
        equipment.type = "MagicStone";
        const equipmentCategories = ["Mana Stone", "Void Stone", "Ember Stone"];
        equipment.category = equipmentCategories[Math.floor(Math.random() * equipmentCategories.length)];
    }

    // Generate random equipment rarity (balance.js: loot.rarity overrides keys)
    const rarityChances = Object.assign({
        "Common": 0.7,
        "Uncommon": 0.2,
        "Rare": 0.04,
        "Epic": 0.03,
        "Legendary": 0.02,
        "Heirloom": 0.01
    }, lootCfg().rarity);

    const randomNumber = Math.random();
    let cumulativeChance = 0;

    for (let rarity in rarityChances) {
        cumulativeChance += rarityChances[rarity];
        if (randomNumber <= cumulativeChance) {
            equipment.rarity = rarity;
            break;
        }
    }
    // Partial loot.rarity overrides can leave the cumulative total < 1 — never roll "nothing"
    if (equipment.rarity == null) equipment.rarity = "Common";

    // Determine number of times to loop based on equipment rarity
    const _rollDefaults = { Common: 2, Uncommon: 3, Rare: 4, Epic: 5, Legendary: 6, Heirloom: 8 };
    const _rolls = (lootCfg().statRolls) || {};
    let loopCount = _rolls[equipment.rarity] ?? _rollDefaults[equipment.rarity] ?? _rollDefaults.Common;

    // Generate and append random stats to the stats array
    const physicalStats = ["atk", "atkSpd", "vamp", "critRate", "critDmg"];
    const damageyStats = ["atk", "atk", "vamp", "critRate", "critDmg", "critDmg"];
    const speedyStats = ["atkSpd", "atkSpd", "atk", "vamp", "critRate", "critRate", "critDmg"];
    const defenseStats = ["hp", "hp", "def", "def", "atk"];
    const dmgDefStats = ["hp", "def", "atk", "atk", "critRate", "critDmg"];
    const arcaneStats = ["atk", "atk", "hp", "def", "atkSpd", "vamp", "critRate", "critDmg"];
    let statTypes;
    if (equipment.attribute == "Damage") {
        if (equipment.category == "Axe" || equipment.category == "Scythe" || equipment.category == "Spear") {
            statTypes = damageyStats;
        } else if (equipment.category == "Dagger" || equipment.category == "Flail" || equipment.category == "Staff") {
            statTypes = speedyStats;
        } else if (equipment.category == "Hammer" || equipment.category == "Mace") {
            statTypes = dmgDefStats;
        } else {
            statTypes = physicalStats;
        }
    } else if (equipment.attribute == "Defense") {
        statTypes = defenseStats;
    } else if (equipment.attribute == "Arcane") {
        statTypes = arcaneStats;
    }
    let equipmentValue = 0;
    const _gs = gearStatsCfg();
    const _caps = _gs.caps || {};
    const _vm = _gs.valueMults || {};
    for (let i = 0; i < loopCount; i++) {
        let statType = statTypes[Math.floor(Math.random() * statTypes.length)];

        // Stat scaling for equipment (balance.js: loot.lvlPerFloor/lvlBase/lvlSpread)
        const _lt = lootCfg();
        const _eqLvlPerFloor = _lt.lvlPerFloor ?? (dungeon.settings.enemyLvlGap || 5);
        // NG+ freeze: gear level is pinned to the OMEGA band — deeper floors
        // strengthen enemies only, never the drops (matches enemy.js statFloor).
        const _eqNg0 = ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 100;
        const _eqStatFloor = Math.min(dungeon.progress.floor, _eqNg0);
        const maxLvl = _eqStatFloor * _eqLvlPerFloor + ((_lt.lvlBase != null ? _lt.lvlBase + 1 : dungeon.settings.enemyBaseLvl) - 1);
        const minLvl = maxLvl - ((_lt.lvlSpread != null ? _lt.lvlSpread + 1 : dungeon.settings.enemyLvlGap) - 1);
        // Item level scales with dungeon floor up to the NG+ freeze floor
        equipment.lvl = randomizeNum(minLvl, maxLvl);
        // Stat scaling and equipment tier Tier 10 cap.
        // Gear uses an effective scaling floored at 1.1 so item stats always
        // grow with item level; the curse (enemyScaling) can raise it further.
        const enemyScaling = gearScaling();
        let statMultiplier = (enemyScaling - 1) * equipment.lvl;
        equipment.tier = Math.round((enemyScaling - 1) * 10);
        let hpScaling = ((_gs.hpBase ?? 40) * randomizeDecimal(0.5, 1.5)) + (((_gs.hpBase ?? 40) * randomizeDecimal(0.5, 1.5)) * statMultiplier);
        let atkDefScaling = ((_gs.atkDefBase ?? 16) * randomizeDecimal(0.5, 1.5)) + (((_gs.atkDefBase ?? 16) * randomizeDecimal(0.5, 1.5)) * statMultiplier);
        let cdAtkSpdScaling = ((_gs.atkSpdBase ?? 3) * randomizeDecimal(0.5, 1.5)) + (((_gs.atkSpdBase ?? 3) * randomizeDecimal(0.5, 1.5)) * statMultiplier);
        let crVampScaling = ((_gs.crVampBase ?? 2) * randomizeDecimal(0.5, 1.5)) + (((_gs.crVampBase ?? 2) * randomizeDecimal(0.5, 1.5)) * statMultiplier);

        // Set randomized numbers to respective stats and increment sell value
        if (statType === "hp") {
            statValue = randomizeNum(hpScaling * 0.5, hpScaling);
            equipmentValue += statValue;
        } else if (statType === "atk") {
            statValue = randomizeNum(atkDefScaling * 0.5, atkDefScaling);
            equipmentValue += statValue * (_vm.atkDef ?? 2.5);
        } else if (statType === "def") {
            statValue = randomizeNum(atkDefScaling * 0.5, atkDefScaling);
            equipmentValue += statValue * (_vm.atkDef ?? 2.5);
        } else if (statType === "atkSpd") {
            statValue = randomizeDecimal(cdAtkSpdScaling * 0.5, cdAtkSpdScaling);
            if (statValue > (_caps.atkSpd ?? 15)) {
                statValue = (_caps.atkSpd ?? 15) * randomizeDecimal(0.5, 1);
                loopCount++;
            }
            equipmentValue += statValue * (_vm.atkSpd ?? 8.33);
        } else if (statType === "vamp") {
            statValue = randomizeDecimal(crVampScaling * 0.5, crVampScaling);
            if (statValue > (_caps.vamp ?? 8)) {
                statValue = (_caps.vamp ?? 8) * randomizeDecimal(0.5, 1);
                loopCount++;
            }
            equipmentValue += statValue * (_vm.crVamp ?? 20.83);
        } else if (statType === "critRate") {
            statValue = randomizeDecimal(crVampScaling * 0.5, crVampScaling);
            if (statValue > (_caps.critRate ?? 10)) {
                statValue = (_caps.critRate ?? 10) * randomizeDecimal(0.5, 1);
                loopCount++;
            }
            equipmentValue += statValue * (_vm.crVamp ?? 20.83);
        } else if (statType === "critDmg") {
            const _cdr = critDmgRollRange();
            statValue = randomizeDecimal(_cdr.min, _cdr.max);
            equipmentValue += statValue * (_vm.atkSpd ?? 8.33);
        }

        // Cap maximum stat rolls for equipment rarities
        const _rcDefaults = { Common: 3, Uncommon: 4, Rare: 5, Epic: 6, Legendary: 7, Heirloom: 9 };
        const _rc = ((lootCfg().statRollCaps) || {})[equipment.rarity] ?? _rcDefaults[equipment.rarity];
        if (loopCount > _rc) {
            loopCount--;
        }

        // Check if stat type already exists in stats array
        let statExists = false;
        for (let j = 0; j < equipment.stats.length; j++) {
            if (Object.keys(equipment.stats[j])[0] == statType) {
                statExists = true;
                break;
            }
        }

        // If stat type already exists, add values together
        if (statExists) {
            for (let j = 0; j < equipment.stats.length; j++) {
                if (Object.keys(equipment.stats[j])[0] == statType) {
                    equipment.stats[j][statType] += statValue;
                    if (statType === "critDmg") {
                        const _cdr = critDmgRollRange();
                        equipment.stats[j][statType] = Math.min(_cdr.max, Math.max(_cdr.min, equipment.stats[j][statType]));
                    }
                    break;
                }
            }
        }

        // If stat type does not exist, add new stat to stats array
        else {
            equipment.stats.push({ [statType]: statValue });
        }
    }
    // Affixes (Rare and above)
    rollAffixes(equipment);
    // Super affix: ultra-rare independent roll that does NOT consume a normal
    // affix slot. Any rarity can roll one; one per item at most.
    // superAffixChance is a PERCENT (1 = 1% of all generated gear) — house style
    const _saBase = Number((gearStatsCfg() || {}).superAffixChance);
    const _saChance = Number.isFinite(_saBase) ? _saBase : 1;
    if (Math.random() * 100 < _saChance) {
        const _sa = SUPER_AFFIXES[Math.floor(Math.random() * SUPER_AFFIXES.length)];
        equipment.affixes.push({ key: _sa.key, value: 1, super: true });
        equipment.stats.push({ [_sa.key]: 1 });
    }
    equipmentValue += equipment.affixes.reduce((sum, a) => sum + a.value + (a.pairValue || 0), 0) * (_vm.affix ?? 25);
    equipment.value = Math.round(equipmentValue * (_vm.final ?? 3));
    const autoSold = shouldAutoSell(equipment);
    if (autoSold) {
        autoSellItem(equipment);
    } else {
        player.inventory.equipment.push(JSON.stringify(equipment));
        markItemNew(equipment.uid);
    }

    saveData();
    showInventory();
    showEquipment();
    if (!autoSold && inventoryOpen) restartCssAnim(document.querySelector('#inventory'), 'inv-drop-pop');

    const itemShow = {
        category: equipment.category,
        rarity: equipment.rarity,
        lvl: equipment.lvl,
        tier: equipment.tier,
        icon: equipmentIcon(equipment.category),
        stats: equipment.stats,
        value: equipment.value,
        autoSold,
    }
    return itemShow;
}

// Inline SVG icon (single-path silhouette). fill=currentColor keeps rarity
// and iconColor tinting working like the font icons did.
const eqSvgIcon = (key) => {
    const d = EQ_ICON_SVG[key];
    return d ? `<svg class="eq-ic" viewBox="0 0 512 512" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>` : "";
};

const equipmentIcon = (equipment) => {
    if (equipment == "Sword") {
        return eqSvgIcon("sword");
    } else if (equipment == "Axe") {
        return eqSvgIcon("axe");
    } else if (equipment == "Hammer") {
        return eqSvgIcon("hammer");
    } else if (equipment == "Dagger") {
        return eqSvgIcon("dagger");
    } else if (equipment == "Flail") {
        return eqSvgIcon("flail");
    } else if (equipment == "Scythe") {
        return '<i class="ra ra-scythe"></i>';
    } else if (equipment == "Staff") {
        return eqSvgIcon("staff");
    } else if (equipment == "Spear") {
        return '<i class="ra ra-spear-head"></i>';
    } else if (equipment == "Mace") {
        return eqSvgIcon("mace");
    } else if (equipment == "Plate" || equipment == "Chain" || equipment == "Leather") {
        return eqSvgIcon("plate");
    } else if (equipment == "Tower") {
        return eqSvgIcon("tower");
    } else if (equipment == "Kite") {
        return eqSvgIcon("kite");
    } else if (equipment == "Buckler") {
        return eqSvgIcon("buckler");
    } else if (equipment == "Great Helm") {
        return eqSvgIcon("vhelm");
    } else if (equipment == "Horned Helm") {
        return eqSvgIcon("hhelm");
    } else if (equipment == "Greaves" || equipment == "Boots" || equipment == "Sabatons") {
        return eqSvgIcon("legs");
    } else if (equipment == "Gauntlets" || equipment == "Gloves" || equipment == "Claws") {
        return eqSvgIcon("fist");
    } else if (equipment == "Ring") {
        return eqSvgIcon("ring");
    } else if (equipment == "Talisman") {
        return eqSvgIcon("talisman");
    } else if (equipment == "Amulet") {
        return eqSvgIcon("amulet");
    } else if (equipment == "Mana Stone" || equipment == "Void Stone" || equipment == "Ember Stone") {
        return eqSvgIcon("stones");
    }
}

// Item icon wrapped in a color span when the item has a custom iconColor
const itemIcon = (item) => {
    const ic = equipmentIcon(item.category);
    return item.iconColor != null ? `<span class="itm-nc${item.iconColor}">${ic}</span>` : ic;
};

// Topmost toast for failed equip attempts (slot already taken) — rendered as
// a fixed overlay above every modal so it can't be missed inside the panel.
const showEquipDeny = (msg) => {
    sfxDeny.play();
    const toast = document.createElement("div");
    toast.className = "equip-deny-toast";
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add("show"), 10);
    setTimeout(() => {
        toast.classList.remove("show");
        setTimeout(() => toast.remove(), 300);
    }, 1700);
};

// Show full detail of the item
const showItemInfo = (item, icon, type, i) => {
    sfxOpen.play();

    dungeon.status.exploring = false;
    let itemInfo = document.querySelector("#equipmentInfo");
    let rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    let dimContainer = document.querySelector(`#inventory`);
    if (item.tier == undefined) {
        item.tier = 1;
    }
    itemInfo.style.display = "flex";
    dimContainer.style.filter = "brightness(50%)";
    // Inventory slots hold JSON strings; equipped slots hold live objects
    const persistItem = () => { if (type === "Equip") player.inventory.equipment[i] = JSON.stringify(item); showInventory(); showEquipment(); };
    itemInfo.innerHTML = `
            <div class="content${itemHasSuperAffix(item) ? " sa-frame" : ""}">${itemHasSuperAffix(item) ? saDustHtml(24) : ""}
                <h3 class="${item.rarity}">${icon}${itemName(item)}${item.gift ? ` <span class="gift-badge" title="${t("eq.gift")}">${eqSvgIcon("gift")}</span>` : ""}${item.locked ? ` <span class="lock-badge" title="${t("eq.locked")}">${eqSvgIcon("lock")}</span>` : ""}${item.fused ? ` <span class="fused-badge" title="${t("eq.fusedTip")}">${eqSvgIcon("hammer")}${t("eq.fused")}</span>` : ""}${itemLvBonus(item) > 0 ? ` <span class="rank-badge">Lv+${itemLvBonus(item)}</span>` : ''}${(item.goldTier || 0) > 0 ? ` <span class="gold-badge">G${item.goldTier}</span>` : ''}${item.finalized ? ' <span class="finalized-badge">★ MAX</span>' : ''}</h3>
                <h5 class="lvltier ${item.rarity}"><b>Lv.${item.lvl} ${tierLabel()} ${item.tier}</b></h5>
                <p class="slot-line">${t("eq.slot")}: ${slotLabel(item.type)}${item.type === "Weapon" ? ` — <span class="${isProficientWeapon(item) ? "proficient" : "improper"}">${isProficientWeapon(item) ? t("eq.proficient") : t("eq.improper")}</span>` : ""}</p>
                <ul>${item.stats.map((s, si) => formatStatLine(s, item, si)).join('')}</ul>
                <div class="button-container">
                    <button id="un-equip">${type === "Equip" ? t("eq.equip") : t("eq.unequip")}</button>
                    <button id="sell-equip" ${item.locked ? "disabled" : ""}>${t("eq.sell")} <i class="fas fa-coins" style="color: #FFD700;"></i>${nFormatter(item.value)}</button>
                    <button id="rename-equip"><i class="fas fa-pen"></i>${t("eq.rename")}</button>
                    <button id="tag-equip"><i class="fas fa-tag"></i>${t("eq.tag")}</button>
                    <button id="lock-equip"><i class="fas fa-${item.locked ? "lock-open" : "lock"}"></i><span class="lock-label">${item.locked ? t("eq.unlock") : t("eq.lock")}</span></button>
                    <button id="close-item-info">${t("eq.close")}</button>
                </div>
            </div>`;

    // Equip/Unequip button for the item
    let unEquip = document.querySelector("#un-equip");
    unEquip.onclick = function () {
        if (type == "Equip") {
            // Equipment slots: one item per type; MagicStone has its own Stone slot
            const slot = equipSlotOf(item);
            if (slot && equipSlotTaken(slot)) {
                showEquipDeny(t("eq.slotTaken"));
            } else {
                sfxEquip.play();

                // Equip the item
                player.inventory.equipment.splice(i, 1);
                player.equipped.push(item);

                itemInfo.style.display = "none";
                dimContainer.style.filter = "brightness(100%)";
                playerLoadStats();
                popEquippedSlot(item.type);
                saveData();
                continueExploring();
            }
        } else if (type == "Unequip") {
            sfxUnequip.play();

            // Remove the item from the equipment and add it to the inventory
            player.equipped.splice(i, 1);
            player.inventory.equipment.push(JSON.stringify(item));

            itemInfo.style.display = "none";
            dimContainer.style.filter = "brightness(100%)";
            playerLoadStats();
            saveData();
            continueExploring();
        }
    };

    // Sell equipment
    let sell = document.querySelector("#sell-equip");
    sell.onclick = function () {
        if (item.locked) { sfxDeny.play(); return; }
        sfxOpen.play();
        itemInfo.style.display = "none";
        defaultModalElement.style.display = "flex";
        defaultModalElement.innerHTML = `
        <div class="content">
            <p>${tParams("eq.sellQ", { r: item.rarity, item: `${icon}${itemName(item)}` })}</p>
            <div class="button-container">
                <button id="sell-confirm">${t("eq.sell")}</button>
                <button id="sell-cancel">${t("common.cancel")}</button>
            </div>
        </div>`;

        let confirm = document.querySelector("#sell-confirm");
        let cancel = document.querySelector("#sell-cancel");
        confirm.onclick = function () {
            sfxSell.play();

            // Sell the equipment
            if (type == "Equip") {
                player.gold += itemGold(item);
                player.inventory.equipment.splice(i, 1);
            } else if (type == "Unequip") {
                player.gold += itemGold(item);
                player.equipped.splice(i, 1);
            }
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            dimContainer.style.filter = "brightness(100%)";
            playerLoadStats();
            spawnSellGoldGain(itemGold(item));
            saveData();
            continueExploring();
        }
        cancel.onclick = function () {
            sfxDecline.play();
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            itemInfo.style.display = "flex";
            continueExploring();
        }
    };

    // Rename the item + name decoration (customName overrides the default label)
    let rename = itemInfo.querySelector("#rename-equip");
    rename.onclick = function () {
        sfxOpen.play();
        let curColor = item.nameColor ?? -1;
        let curIcon = item.iconColor ?? -1;
        let curName = item.customName || "";
        const previewItem = () => ({ ...item, customName: curName.trim().replace(/[<>]/g, "").slice(0, 18) || null, nameColor: curColor >= 0 ? curColor : null, iconColor: curIcon >= 0 ? curIcon : null });
        const swatchRow = (cur, gid) => `
                <div class="nc-swatches" id="${gid}">
                    <button class="nc-swatch nc-none ${cur < 0 ? "on" : ""}" data-c="-1">A</button>
                    ${[...Array(ITEM_COLOR_COUNT).keys()].map(c => `<button class="nc-swatch itm-nc${c} ${cur === c ? "on" : ""}" data-c="${c}">${gid === "nc-icon" ? equipmentIcon(item.category) : "A"}</button>`).join("")}
                </div>`;
        itemInfo.innerHTML = `
            <div class="content${itemHasSuperAffix(item) ? " sa-frame" : ""}">
                <h3 class="${item.rarity}"><span id="rename-icon">${itemIcon(previewItem())}</span><span id="rename-preview">${itemName(previewItem())}</span></h3>
                <input type="text" id="rename-input" value="${(item.customName || "").replace(/"/g, "&quot;")}" maxlength="18" autocomplete="off">
                <p class="legacy-hint">${t("eq.renamePh")}</p>
                <p class="legacy-hint">${t("eq.nameStyle")}</p>
                ${swatchRow(curColor, "nc-name")}
                <p class="legacy-hint">${t("eq.iconColor")}</p>
                ${swatchRow(curIcon, "nc-icon")}
                <div class="button-container">
                    <button id="rename-confirm">${t("common.confirm")}</button>
                    <button id="rename-cancel">${t("common.cancel")}</button>
                </div>
            </div>`;
        let input = itemInfo.querySelector("#rename-input");
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
        const refreshPreview = () => {
            const pv = previewItem();
            itemInfo.querySelector("#rename-preview").innerHTML = itemName(pv);
            itemInfo.querySelector("#rename-icon").innerHTML = itemIcon(pv);
        };
        const bindSwatches = (rowId, apply) => {
            itemInfo.querySelectorAll(`#${rowId} .nc-swatch`).forEach(btn => {
                btn.onclick = () => {
                    apply(Number(btn.dataset.c));
                    itemInfo.querySelectorAll(`#${rowId} .nc-swatch`).forEach(b => b.classList.toggle("on", b === btn));
                    refreshPreview();
                };
            });
        };
        bindSwatches("nc-name", v => curColor = v);
        bindSwatches("nc-icon", v => curIcon = v);
        input.oninput = () => { curName = input.value; refreshPreview(); };
        const back = () => showItemInfo(item, icon, type, i);
        itemInfo.querySelector("#rename-cancel").onclick = function () {
            sfxDecline.play();
            back();
        };
        itemInfo.querySelector("#rename-confirm").onclick = function () {
            // Strip markup chars — itemName is rendered via innerHTML elsewhere
            const name = curName.trim().slice(0, 18).replace(/[<>]/g, "");
            if (name) item.customName = name; else delete item.customName;
            if (curColor >= 0) item.nameColor = curColor; else delete item.nameColor;
            if (curIcon >= 0) item.iconColor = curIcon; else delete item.iconColor;
            delete item.nameMark;
            persistItem();
            sfxConfirm.play();
            playerLoadStats();
            saveData();
            showInventory();
            showEquipment();
            back();
        };
    };

    // Tags: free-form labels (max 3), shown as badges and usable as an inventory filter
    let tagBtn = document.querySelector("#tag-equip");
    tagBtn.onclick = function () {
        sfxOpen.play();
        const allTags = new Set();
        const collect = (s) => { try { (JSON.parse(s).tags || []).forEach(tg => allTags.add(tg)); } catch (e) {} };
        player.inventory.equipment.forEach(collect);
        (player.wardedItems || []).forEach(collect);
        (player.equipped || []).forEach(it => (it.tags || []).forEach(tg => allTags.add(tg)));
        const curTags = item.tags || [];
        const renderTags = () => {
            itemInfo.innerHTML = `
            <div class="content${itemHasSuperAffix(item) ? " sa-frame" : ""}">
                <h3 class="${item.rarity}">${icon}${itemName(item)}</h3>
                <p class="legacy-hint">${t("eq.tagMax")}</p>
                <div class="tag-list">
                    ${curTags.map((tg, ti) => `<span class="tag-badge">${tg}<b class="tag-x" data-untag="${ti}">×</b></span>`).join("")}
                </div>
                <div class="tag-add-row">
                    <input type="text" id="tag-input" list="tag-suggest" maxlength="9" placeholder="${t("eq.tagPh")}" autocomplete="off" oninput="this.maxLength = tagCharLimit(this.value); if (this.value.length > this.maxLength) this.value = this.value.slice(0, this.maxLength);">
                    <datalist id="tag-suggest">${[...allTags].sort().map(tg => `<option value="${tg}">`).join("")}</datalist>
                    <button id="tag-add">+</button>
                </div>
                <div class="button-container">
                    <button id="tag-back">${t("common.back")}</button>
                </div>
            </div>`;
            itemInfo.querySelectorAll(".tag-x").forEach(x => {
                x.onclick = () => {
                    curTags.splice(Number(x.dataset.untag), 1);
                    item.tags = curTags;
                    persistItem();
                    saveData();
                    renderTags();
                };
            });
            const addTag = () => {
                const raw = document.querySelector("#tag-input").value.trim().replace(/[<>]/g, "");
                const v = raw.slice(0, tagCharLimit(raw));
                // WARD_TAG is reserved for the stash pseudo-filter — a real item
                // carrying it would vanish under the Ward view yet stay sellable
                if (!v || v.toLowerCase() === WARD_TAG || curTags.length >= 3 || curTags.some(tg => tg.toLowerCase() === v.toLowerCase())) { sfxDeny.play(); return; }
                curTags.push(v);
                item.tags = curTags;
                persistItem();
                saveData();
                sfxConfirm.play();
                renderTags();
            };
            document.querySelector("#tag-add").onclick = addTag;
            document.querySelector("#tag-input").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } };
            document.querySelector("#tag-back").onclick = () => { sfxDecline.play(); showItemInfo(item, icon, type, i); };
        };
        renderTags();
    };

    // Lock: prevents selling and auto-salvage for this item
    let lock = document.querySelector("#lock-equip");
    lock.onclick = function () {
        item.locked = !item.locked;
        persistItem();
        saveData();
        sfxConfirm.play();
        showItemInfo(item, icon, type, i);
    };

    // Close item info
    let close = document.querySelector("#close-item-info");
    close.onclick = function () {
        sfxDecline.play();

        itemInfo.style.display = "none";
        dimContainer.style.filter = "brightness(100%)";
        continueExploring();
    };
}

// Tags containing Japanese/full-width chars are capped at 8 chars (wide
// glyphs crowd the badge row); ASCII-only tags keep the 9-char limit.
const tagCharLimit = (s) => /[぀-ヿ㐀-䶿一-鿿豈-﫿＀-￯]/.test(s) ? 8 : 9;

// Collect every tag used on inventory/equipped items (for filter + suggestions)
const allItemTags = () => {
    const tags = new Set();
    const collect = (item) => { try { (item.tags || []).forEach(tg => tags.add(tg)); } catch (e) {} };
    const collectStr = (s) => { try { collect(JSON.parse(s)); } catch (e) {} };
    player.inventory.equipment.forEach(collectStr);
    (player.wardedItems || []).forEach(collectStr);
    (player.equipped || []).forEach(collect);
    return [...tags].sort();
};
const tagBadgesHtml = (item) => (item.tags || []).map(tg => `<span class="tag-badge">${tg}</span>`).join("");

// Refresh the tag filter dropdown options (preserves current selection).
// "__ward" is a pseudo-tag matching only warded items.
const WARD_TAG = "__ward";
const refreshTagFilter = () => {
    if (!tagFilterElement) return;
    const cur = tagFilterElement.value;
    const tags = allItemTags();
    tagFilterElement.innerHTML = `<option value="">${t("inv.tagFilter")} ${t("inv.tagAll")}</option>` +
        ((player.wardedItems || []).length ? `<option value="${WARD_TAG}">${t("inv.tagWard")}</option>` : "") +
        tags.map(tg => `<option value="${tg}">${tg}</option>`).join("");
    if (cur === WARD_TAG || tags.includes(cur)) tagFilterElement.value = cur;
};

// Show inventory
// Multi-select sell mode: toggled from the inventory header. Selection is by
// item uid (stable across re-renders and splices)
let sellSelectMode = false;
const sellSelectedUids = new Set();
// Runtime-only freshness marker for newly dropped items. Not persisted: the
// badge is a session affordance, not save data.
const newItemUids = new Set();
const markItemNew = (uid) => {
    if (!uid) return;
    newItemUids.add(uid);
    setTimeout(() => {
        if (newItemUids.delete(uid) && inventoryOpen) showInventory();
    }, 9000);
};
// Count of selected items actually sellable (in inventory, has uid, unlocked)
const sellSelectedCount = () => {
    let n = 0, gold = 0;
    for (const s of player.inventory.equipment || []) {
        const it = parseItemSafe(s);
        if (it && sellSelectedUids.has(it.uid) && !it.locked) { n++; gold += itemGold(it); }
    }
    return { n, gold };
};
// The single Sell button doubles as the selective-sell button while
// sellSelectMode is on — its label then shows the live count/gold total.
// The count/gold lives in a fixed-width span so marking items can't reflow
// the header row (project rule: no layout jank).
const updateSellSelectedLabel = () => {
    const btn = document.getElementById("sell-all");
    if (!btn) return;
    if (!sellSelectMode) { btn.innerHTML = t("inv.sell"); return; }
    const { n, gold } = sellSelectedCount();
    btn.innerHTML = `${t("inv.sellSel")}<span class="sell-sel-info">${n > 0 ? ` (${n}) ${nFormatter(gold)}<i class="fas fa-coins" style="color: #FFD700;"></i>` : ""}</span>`;
};

// Floating sale proceeds inside the inventory modal. Purely visual; the real
// gold total is still rendered by playerLoadStats().
const spawnSellGoldGain = (amount) => {
    const host = document.querySelector("#inventory .content");
    if (!host || amount <= 0) return;
    const gain = document.createElement("span");
    gain.className = "sell-gold-float";
    gain.textContent = `+${nFormatter(amount)}`;
    host.appendChild(gain);
    setTimeout(() => gain.remove(), 720);
};

// Ward stash pool: account-shared bank of warded gear. Withdrawal moves an
// entry into the CURRENT run's inventory (one-way — re-warding at the smith
// is how gear becomes death-proof again). Returns true when it moved.
const withdrawWardItem = (idx) => {
    const stash = player.wardedItems || [];
    if (idx < 0 || idx >= stash.length) return false;
    let item = null;
    try { item = JSON.parse(stash[idx]); } catch (e) { return false; }
    if (!item || typeof item !== "object") return false;
    stash.splice(idx, 1);
    player.inventory.equipment.push(JSON.stringify(item));
    saveData();
    return true;
};

const showInventory = () => {
    // Skip the costly re-render while the modal is closed — playerLoadStats()
    // calls this on every combat tick. openInventory() refreshes on open.
    if (!inventoryOpen) return;
    // Clear the inventory container
    let playerInventoryList = document.getElementById("playerInventory");
    playerInventoryList.innerHTML = "";

    refreshTagFilter();
    const tagFilter = tagFilterElement ? tagFilterElement.value : "";
    const rarityFilter = rarityFilterElement ? rarityFilterElement.value : "";

    const wardOnly = tagFilter === WARD_TAG;
    const visible = player.inventory.equipment
        .map((s, idx) => { try { return { s, idx, item: JSON.parse(s) }; } catch (e) { return null; } })
        .filter(x => x && x.item && typeof x.item === "object" && !wardOnly && (!tagFilter || (x.item.tags || []).includes(tagFilter))
            && (!rarityFilter || x.item.rarity === rarityFilter));


    for (const { idx, item } of visible) {
        // Create an element to display the item's name
        let itemDiv = document.createElement('div');
        let icon = itemIcon(item);
        itemDiv.className = "items";
        if (sellSelectMode && item.uid && sellSelectedUids.has(item.uid)) itemDiv.classList.add("sell-marked");
        const isNewDrop = item.uid && newItemUids.has(item.uid);
        if (isNewDrop) itemDiv.classList.add("new-item");
        itemDiv.innerHTML = `<p class="${item.rarity}">${icon}${itemHasSuperAffix(item) ? `<span class="sa-namehost">${itemName(item)}${saDustHtml(7, 0.6)}</span>` : itemName(item)}${item.gift ? ` <span class="gift-badge" title="${t("eq.gift")}">${eqSvgIcon("gift")}</span>` : ""}${item.locked ? ` <span class="lock-badge" title="${t("eq.locked")}">${eqSvgIcon("lock")}</span>` : ""}${item.fused ? ` <span class="fused-badge" title="${t("eq.fusedTip")}">${eqSvgIcon("hammer")}${t("eq.fused")}</span>` : ""}${tagBadgesHtml(item)}</p>${isNewDrop ? `<span class="new-badge"><span>NEW</span></span>` : ""}`;
        itemDiv.addEventListener('click', function () {
            if (item.uid) newItemUids.delete(item.uid);
            if (sellSelectMode) {
                if (item.locked || !item.uid) { sfxDeny.play(); return; }
                if (sellSelectedUids.has(item.uid)) sellSelectedUids.delete(item.uid);
                else sellSelectedUids.add(item.uid);
                updateSellSelectedLabel();
                showInventory();
                return;
            }
            let type = "Equip";
            showItemInfo(item, icon, type, idx);
        });

        // Add the itemDiv to the inventory container
        playerInventoryList.appendChild(itemDiv);
    }

    // Warded items render inside the same list, after regular items, so the
    // rarity/tag filters treat them uniformly ("__ward" pseudo-tag isolates
    // them). They are never sellable — they are not in inventory.equipment —
    // and clicking one withdraws it into the run.
    const warded = (player.wardedItems || [])
        .map((s, idx) => { try { return { s, idx, item: JSON.parse(s) }; } catch (e) { return null; } })
        .filter(x => x && x.item && typeof x.item === "object")
        .filter(x => (wardOnly || !tagFilter || (x.item.tags || []).includes(tagFilter))
            && (!rarityFilter || x.item.rarity === rarityFilter));
    for (const { s, item } of warded) {
        const wardDiv = document.createElement("div");
        wardDiv.className = "items ward-stash-item";
        wardDiv.innerHTML = `<p class="${item.rarity}">${itemIcon(item)}${itemHasSuperAffix(item) ? `<span class="sa-namehost">${itemName(item)}${saDustHtml(7, 0.6)}</span>` : itemName(item)} <span class="ward-badge" title="${t("inv.wardStashHint")}">${t("inv.tagWard")}</span></p>`;
        wardDiv.addEventListener("click", function () {
            // Resolve the index at click time — the stash can mutate while the
            // list is open, and a stale index would withdraw the wrong entry
            const liveIdx = (player.wardedItems || []).indexOf(s);
            if (liveIdx < 0 || !withdrawWardItem(liveIdx)) { sfxDeny.play(); return; }
            sfxConfirm.play();
            showInventory();
        });
        playerInventoryList.appendChild(wardDiv);
    }

    if (visible.length == 0 && warded.length == 0) {
        playerInventoryList.innerHTML = t("eq.empty");
    }
}

// Show equipment
const showEquipment = () => {
    // Same guard as showInventory: no point rebuilding a hidden modal.
    if (!inventoryOpen) return;
    // Clear the inventory container
    let playerEquipmentList = document.getElementById("playerEquipment");
    playerEquipmentList.innerHTML = "";

    // Show a message if a player has no equipment
    if (player.equipped.length == 0) {
        playerEquipmentList.innerHTML = t("eq.nothing");
    }

    for (let i = 0; i < player.equipped.length; i++) {
        const item = player.equipped[i];

        // Create an element to display the item's name
        let equipDiv = document.createElement('div');
        let icon = itemIcon(item);
        equipDiv.className = "items";
        if (itemHasSuperAffix(item)) equipDiv.classList.add("sa-frame");
        const plainName = (item.customName || `${rarityLabel(item.rarity)} ${catLabel(item.category)}`)
            .replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
        const equipTitle = `${plainName}${item.locked ? ` — ${t("eq.locked")}` : ""}${item.fused ? ` — ${t("eq.fused")}` : ""}`;
        equipDiv.innerHTML = `<button class="${item.rarity}" title="${equipTitle}" aria-label="${equipTitle}">${icon}${item.locked ? `<span class="eq-lock">${eqSvgIcon("lock")}</span>` : ""}${item.fused ? `<span class="eq-fused">${eqSvgIcon("hammer")}</span>` : ""}</button>${itemHasSuperAffix(item) ? saDustHtml(8) : ""}`;
        const equipBtn = equipDiv.querySelector("button");
        if (equipBtn) equipBtn.dataset.eqType = item.type;
        equipDiv.addEventListener('click', function () {
            let type = "Unequip";
            showItemInfo(item, icon, type, i);
        });

        // Add the equipDiv to the inventory container
        playerEquipmentList.appendChild(equipDiv);
    }
}

const popEquippedSlot = (type) => {
    const btn = Array.from(document.querySelectorAll("#playerEquipment [data-eq-type]"))
        .find(el => el.dataset.eqType === type);
    restartCssAnim(btn, "equip-slot-pop");
};

// Legacy crystal level-ups raised the item's own Lv and rescaled base stats.
// The system was replaced by per-line crystal enhancement (see levelUpItem):
// item levels no longer grow, but already-enhanced legacy items keep their
// baked-in stats. itemLvBonus survives purely so the smith badge can still
// show how many bonus levels a LEGACY item carries.
const itemLvBonus = (item) => item.lvBase != null ? item.lvl - item.lvBase : (item.upgLvl ?? item.rank ?? 0);

// Crystal enhancement target pool: every stat line EXCEPT special/super
// affix lines. The scan is purely key-based — not zone-based — so crafted or
// legacy items whose special/super lines lack matching affixes metadata are
// excluded exactly like generated ones ("specials are never picked" holds
// for every item shape). Empty lines can't be boosted, so they never enter
// the pool either (a corrupt line must not eat one of the N picks).
const crystalEligibleLineIdx = (item) => {
    if (!item || !Array.isArray(item.stats)) return [];
    const pool = [];
    for (let i = 0; i < item.stats.length; i++) {
        const line = item.stats[i];
        if (!line || typeof line !== "object") continue;
        const keys = Object.keys(line);
        if (!keys.length) continue;
        if (!keys.some(k => SPECIAL_AFFIX_KEYS.has(k) || SUPER_AFFIX_KEYS.has(k))) pool.push(i);
    }
    return pool;
};
// Picks per enhancement by rarity — the design mirrors AFFIX_COUNT
// (heirlooms can touch up to 4 lines in one purchase).
const crystalPickCount = (rarity) => {
    const tbl = smithCfg().crystalPicks || {};
    const n = Math.floor(Number(tbl[rarity]));
    return Number.isFinite(n) && n > 0 ? n : 1;
};
const crystalBoostMult = () => { const raw = Number(smithCfg().crystalBoostPct); return 1 + (Number.isFinite(raw) ? raw : 20) / 100; };
// Choose up to n distinct random line indices from pool (partial shuffle).
const crystalPickLines = (pool, n) => {
    const rest = pool.slice();
    const out = [];
    while (rest.length && out.length < n) {
        const i = Math.floor(Math.random() * rest.length);
        out.push(rest.splice(i, 1)[0]);
    }
    return out;
};
// Gold enhancement: per-item tiers bought with gold (see blacksmith below).
// Each tier adds its fraction to the item's stat values, cumulatively.
const GOLD_ENHANCE_TIERS = (Array.isArray(smithCfg().goldTiers) && smithCfg().goldTiers.length) ? smithCfg().goldTiers : [
    { cost: 10000,  pct: 1 / 10 },
    { cost: 25000,  pct: 1 / 8 },
    { cost: 50000,  pct: 1 / 6 },
    { cost: 100000, pct: 1 / 4 },
    { cost: 500000, pct: 1 / 2 },
];
const GOLD_ENHANCE_MAX = GOLD_ENHANCE_TIERS.length;
const goldEnhancePct = (item) => GOLD_ENHANCE_TIERS.slice(0, item.goldTier || 0).reduce((s, x) => s + x.pct, 0);
// Stats eligible for gold enhancement (must already exist on the item)
const ENHANCEABLE_STATS = ["hp", "atk", "def", "atkSpd", "critRate", "critDmg"];
const itemEnhanceableStats = (item) => {
    const present = new Set();
    for (const stat of item.stats || []) for (const k in stat) present.add(k);
    return ENHANCEABLE_STATS.filter(k => present.has(k));
};

// Apply the equipment stats to the player
const applyEquipmentStats = () => {
    // Reset the equipment stats
    player.equippedStats = {
        hp: 0,
        atk: 0,
        def: 0,
        atkSpd: 0,
        vamp: 0,
        critRate: 0,
        critDmg: 0,
        hpPct: 0,
        atkPct: 0,
        defPct: 0,
        penPct: 0,
        thorns: 0,
        dodge: 0,
        acc: 0,
        goldFind: 0,
        expFind: 0,
        cdr: 0,
        abUse: 0,
        abRegen: 0,
        abDmg: 0,
        burst: 0,
        fullHpDmg: 0,
        lowHpDmg: 0,
        attackInvuln: 0,
        hpTradeDmg: 0,
        hpRegen: 0,
        bloodOath: 0,
        normAtkPct: 0,
        secretAtk: 0,
        opener: 0,
        siphon: 0,
        flourish: 0,
        hunterMark: 0,
        critHeal: 0,
        thornViper: 0,
        vampThorns: 0,
        healSurge: 0,
        warded75: 0,
        fury75: 0,
        rapidRegen: 0,
        vengeance: 0,
        bleeder: 0,
        hateGain: 0,
        hateDmg: 0,
        slow: 0,
        echo: 0,
        resonate: 0,
        guard: 0,
        critGuard: 0,
        itemFind: 0,
        trialRegen: 0
    };

    // Deduplicate proc affixes across equipped items (first equipped wins)
    const seenSpecial = new Set();
    for (let i = 0; i < player.equipped.length; i++) {
        const item = player.equipped[i];
        // Imported/corrupt saves can leave non-item entries in the slot
        if (!item || typeof item !== "object" || !Array.isArray(item.stats)) continue;
        const affixStatCount = (item.affixes || []).length;
        const baseStatCount = item.stats.length - affixStatCount;

        // Weapon proficiency: proper weapons for the class get +25% stats,
        // off-class weapons get -25% (still equippable)
        const wProf = item.type === "Weapon" ? (isProficientWeapon(item) ? 1.25 : 0.75) : 1;
        // Iterate through the stats array and update the player stats
        item.stats.forEach((stat, idx) => {
            if (!stat || typeof stat !== "object") return;
            const keys = Object.keys(stat);
            const isAffixStat = idx >= baseStatCount;
            if (isAffixStat) {
                // Same-kind proc/super affixes dedupe across equipped items
                // (first equipped wins) — supers share the rule even though
                // they never consumed a normal affix slot.
                const _dedupe = (k) => SPECIAL_AFFIX_KEYS.has(k) || SUPER_AFFIX_KEYS.has(k);
                if (keys.some(k => _dedupe(k) && seenSpecial.has(k))) return;
                keys.forEach(k => { if (_dedupe(k)) seenSpecial.add(k); });
            }
            const goldMult = 1 + goldEnhancePct(item);
            const goldStats = new Set(Array.isArray(item.goldStats) ? item.goldStats : []);
            for (const key in stat) {
                const v = Number(stat[key]);
                if (!Number.isFinite(v)) continue; // NaN stats would poison every derived stat
                const wardM = isWardBoostedKey(item, key, isAffixStat) ? 1 + wardAffixBoostPct() / 100 : 1;
                player.equippedStats[key] = (player.equippedStats[key] || 0) + v * wProf * (goldStats.has(key) ? goldMult : 1) * wardM;
            }
        });
    }

    // PEN is capped at 30% total across all gear
    player.equippedStats.penPct = Math.min(30, player.equippedStats.penPct);
    // SLOW is capped at slowCap% total across all gear — capping here keeps
    // the displayed total truthful; combat.js re-caps at the use site too
    const _slowCapNum = Number((gearStatsCfg() || {}).slowCap);
    player.equippedStats.slow = Math.min(Number.isFinite(_slowCapNum) ? _slowCapNum : 55, player.equippedStats.slow || 0);
    // GUARD / C.GRD / REGEN caps — use sites re-check so over-cap gear still
    // equips cleanly, but the aggregated stat stays truthful in the UI
    const _pc = (typeof BAL !== "undefined" && BAL.procCaps) || {};
    player.equippedStats.guard = Math.min(_pc.guard ?? 25, player.equippedStats.guard || 0);
    player.equippedStats.critGuard = Math.min(_pc.critGuard ?? 75, player.equippedStats.critGuard || 0);
    player.equippedStats.hpRegen = Math.min(_pc.hpRegen ?? 3, player.equippedStats.hpRegen || 0);
    player.equippedStats.trialRegen = Math.min(_pc.trialRegen ?? 3, player.equippedStats.trialRegen || 0);
    calculateStats();
}

const unequipAll = () => {
    for (let i = player.equipped.length - 1; i >= 0; i--) {
        const item = player.equipped[i];
        player.equipped.splice(i, 1);
        player.inventory.equipment.push(JSON.stringify(item));
    }
    playerLoadStats();
    saveData();
}

// Filter match shared by sellAll and the confirm-dialog target count.
// "What you see is what you sell": both the rarity and tag view filters
// narrow the sale set; corrupt entries only purge in the unfiltered view.
const sellTargetMatch = (equipment, rarity, tag) => {
    const rarityOk = !rarity || rarity === "All" || (equipment && equipment.rarity === rarity);
    const tagOk = !tag || (equipment && (equipment.tags || []).includes(tag));
    return rarityOk && tagOk;
};
const countSellTargets = (rarity, tag) => {
    let n = 0;
    for (const s of player.inventory.equipment) {
        const it = parseItemSafe(s);
        if (it && it.locked) continue;
        if (sellTargetMatch(it, rarity, tag)) n++;
    }
    return n;
};
const sellAll = (rarity, tag) => {
    const goldBefore = player.gold;
    let any = false;
    for (let i = 0; i < player.inventory.equipment.length; i++) {
        const equipment = parseItemSafe(player.inventory.equipment[i]);
        if (equipment && equipment.locked) continue;
        if (!sellTargetMatch(equipment, rarity, tag)) continue;
        any = true;
        // Corrupt entries are unsellable junk — purge them without gold
        player.gold += equipment ? itemGold(equipment) : 0;
        player.inventory.equipment.splice(i, 1);
        i--;
    }
    if (any) {
        sfxSell.play();
        playerLoadStats();
        spawnSellGoldGain(player.gold - goldBefore);
        saveData();
    } else {
        sfxDeny.play();
    }
};
// Sell the items whose uids are in the given set. Locked items are skipped.
// Iterates backwards so splices can't shift unmatched indices.
const sellSelected = (uids) => {
    const goldBefore = player.gold;
    let sold = 0;
    for (let i = player.inventory.equipment.length - 1; i >= 0; i--) {
        const it = parseItemSafe(player.inventory.equipment[i]);
        if (it && uids.has(it.uid) && !it.locked) {
            player.gold += itemGold(it);
            player.inventory.equipment.splice(i, 1);
            sold++;
        }
    }
    if (sold) {
        sfxSell.play();
        playerLoadStats();
        spawnSellGoldGain(player.gold - goldBefore);
        saveData();
    }
    return sold;
};

// ===== One-click "equip the best" =====
// Scores every item by sell value (aggregates base stats + affixes), gives a
// discount to weapons the class isn't proficient with, then fills each slot
// with the highest-scoring candidate. Locked items are never moved.
const equipBest = (silent) => {
    const inv = player.inventory.equipment || [];
    const scoreOf = (it) => itemGold(it) * ((it.type === "Weapon" && !isProficientWeapon(it)) ? 0.8 : 1);
    const candidates = [];
    (player.equipped || []).forEach(item => candidates.push({ item, from: "eq" }));
    inv.forEach((s, i) => { const it = parseItemSafe(s); if (it) candidates.push({ item: it, from: "inv", idx: i }); });
    candidates.sort((a, b) => scoreOf(b.item) - scoreOf(a.item));

    const taken = new Set();
    const picked = new Set();
    const newEquipped = [];
    // Locked equipped items reserve their slots first — they stay exactly
    // where they are even when a higher-scoring candidate exists
    for (const c of candidates) {
        if (!c.item.locked || c.from !== "eq") continue;
        const slot = equipSlotOf(c.item);
        if (!slot || taken.has(slot)) continue;
        taken.add(slot);
        newEquipped.push(c.item);
    }
    for (const c of candidates) {
        const slot = equipSlotOf(c.item);
        if (!slot || taken.has(slot) || c.item.locked) continue;
        taken.add(slot);
        newEquipped.push(c.item);
        picked.add(c);
    }
    if (!picked.size) { sfxDeny.play(); return; }

    const pickedInv = new Set([...picked].filter(c => c.from === "inv").map(c => c.idx));
    const restInv = inv.filter((s, i) => !pickedInv.has(i));
    for (const it of player.equipped) {
        if (!newEquipped.includes(it)) restInv.push(JSON.stringify(it));
    }
    player.equipped = newEquipped;
    player.inventory.equipment = restInv;
    if (!silent) sfxEquip.play();
    playerLoadStats();
    saveData();
    // Silent runs skip the UI churn unless the panel is open
    if (!silent || (typeof inventoryOpen !== "undefined" && inventoryOpen)) {
        showInventory();
        showEquipment();
    }
};

// ===== Auto-salvage settings modal (inventory ⚙ button) =====
const showSalvageModal = () => {
    if (!player.salvage || typeof player.salvage !== "object") {
        player.salvage = { rarityMax: 0, keepAffixes: [], keepLvl: 0, sellAffixes: [] };
    }
    const cfg = player.salvage;
    cfg.keepAffixes = Array.isArray(cfg.keepAffixes) ? cfg.keepAffixes : [];
    cfg.sellAffixes = Array.isArray(cfg.sellAffixes) ? cfg.sellAffixes : [];
    const invDim = document.querySelector('#inventory');
    const dimDungeon = document.querySelector('#dungeon-main');
    invDim.style.filter = "brightness(50%)";
    // The trash button lives in the header — the inventory may not be open, so
    // dim the dungeon itself unless openInventory already dimmed it.
    const dimDungeonHere = !inventoryOpen;
    if (dimDungeonHere) dimDungeon.style.filter = "brightness(50%)";
    dungeon.status.exploring = false;
    defaultModalElement.style.display = "flex";

    const affixChips = (key) => AFFIXES.filter(a => a.label).map(a =>
        `<button class="salvage-chip ${cfg[key].includes(a.key) ? "on" : ""}" data-key="${a.key}">${a.label}</button>`).join("");

    const render = () => {
        defaultModalElement.innerHTML = `
        <div class="content" id="salvage-modal">
            <div class="content-head">
                <h3>${t("salvage.title")}</h3>
                <p id="salvage-close"><i class="fa fa-xmark"></i></p>
            </div>
            <p class="legacy-hint">${t("salvage.hint")}</p>
            <div class="row">
                <p>${t("salvage.rarity")}</p>
                <select id="salv-rarity">
                    <option value="0" ${!cfg.rarityMax ? "selected" : ""}>${t("run.replayOff")}</option>
                    ${RARITY_ORDER.map((r, i) => `<option value="${i + 1}" class="${r}" ${cfg.rarityMax === i + 1 ? "selected" : ""}>${rarityLabel(r)}</option>`).join("")}
                </select>
            </div>
            <div class="row">
                <p>${t("salvage.keepLvl")}</p>
                <input type="number" id="salv-lvl" min="0" max="9999" value="${cfg.keepLvl || 0}">
            </div>
            <p class="legacy-hint">${t("salvage.keepAff")}</p>
            <div class="salvage-chips" data-list="keepAffixes">${affixChips("keepAffixes")}</div>
            <p class="legacy-hint">${t("salvage.sellAff")}</p>
            <div class="salvage-chips" data-list="sellAffixes">${affixChips("sellAffixes")}</div>
            <div class="button-container">
                <button id="salvage-back">${t("common.back")}</button>
            </div>
        </div>`;

        document.querySelector("#salvage-close").onclick = () => { sfxDecline.play(); close(); };
        document.querySelector("#salvage-back").onclick = () => { sfxDecline.play(); close(); };
        document.querySelector("#salv-rarity").onchange = (e) => {
            cfg.rarityMax = Number(e.target.value) || 0;
            saveData();
        };
        document.querySelector("#salv-lvl").onchange = (e) => {
            cfg.keepLvl = Math.max(0, parseInt(e.target.value, 10) || 0);
            saveData();
        };
        defaultModalElement.querySelectorAll(".salvage-chip").forEach(btn => {
            btn.onclick = () => {
                const key = btn.dataset.key;
                const arr = cfg[btn.closest(".salvage-chips").dataset.list];
                const ix = arr.indexOf(key);
                if (ix >= 0) arr.splice(ix, 1); else arr.push(key);
                btn.classList.toggle("on");
                saveData();
            };
        });
    };
    const close = () => {
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        invDim.style.filter = "brightness(100%)";
        if (dimDungeonHere) dimDungeon.style.filter = "brightness(100%)";
        continueExploring();
    };
    render();
};

// ===== Item normalization for player-to-player transfers =====
// Items arriving through the transfer system (transfer.js) are untrusted
// input: validate and rebuild them here before they enter the inventory.
const IMPORT_DANGER_KEYS = new Set(["__proto__", "constructor", "prototype"]);
// Whitelists: anything outside these is attacker-controlled noise. Enum fields
// (rarity/type/attribute) land in class attributes and stat keys land raw in
// innerHTML via formatStatLine — charset/enum validation is what stands
// between a crafted transfer item and stored XSS.
const IMPORT_RARITIES = new Set(["Common", "Uncommon", "Rare", "Epic", "Legendary", "Heirloom"]);
const IMPORT_TYPES = new Set(["Weapon", "Armor", "Shield", "Helmet", "Legs", "Hands", "Charm", "MagicStone"]);
const IMPORT_ATTRIBUTES = new Set(["Damage", "Defense", "Arcane"]);
const IMPORT_KEY_RE = /^[a-zA-Z][a-zA-Z0-9]*$/;
const normalizeImportedItem = (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (typeof raw.type !== "string" || typeof raw.rarity !== "string" || !Array.isArray(raw.stats)) return null;
    if (!IMPORT_RARITIES.has(raw.rarity) || !IMPORT_TYPES.has(raw.type)) return null;
    const item = { stats: [], affixes: [], uid: genItemUid() };
    for (const k of ["category", "attribute", "type", "rarity", "customName"]) {
        if (raw[k] != null) item[k] = String(raw[k]).slice(0, 60).replace(/[<>"]/g, "");
    }
    if (item.attribute != null && !IMPORT_ATTRIBUTES.has(item.attribute)) delete item.attribute;
    for (const k of ["lvl", "tier", "value", "nameColor", "iconColor", "goldTier", "lvUps", "lvBase"]) {
        const v = Number(raw[k]);
        if (Number.isFinite(v)) item[k] = v;
    }
    if (typeof raw.warded === "boolean") item.warded = raw.warded;
    // fused/fusedStats are legitimate game state — a traded fused item must
    // keep its identity (no re-fusion, +5 cap) and its stat layout invariant
    if (raw.fused === true) item.fused = true;
    const fsN = Math.floor(Number(raw.fusedStats));
    if (Number.isFinite(fsN) && fsN > 0) item.fusedStats = fsN;
    // stats: keep only {key: finiteNumber} entries with identifier-safe keys —
    // unknown keys render raw into innerHTML, so anything that isn't a plain
    // ascii identifier is an injection attempt, not a stat
    for (const s of raw.stats) {
        if (!s || typeof s !== "object") continue;
        const o = {};
        for (const k in s) {
            if (IMPORT_DANGER_KEYS.has(k) || !IMPORT_KEY_RE.test(k)) continue;
            const v = Number(s[k]);
            if (Number.isFinite(v)) o[k] = v;
        }
        if (Object.keys(o).length) item.stats.push(o);
    }
    if (!item.stats.length) return null;
    if (Array.isArray(raw.affixes)) {
        item.affixes = raw.affixes.filter(a => a && typeof a.key === "string" && IMPORT_KEY_RE.test(a.key)).map(a => {
            const o = { key: String(a.key).slice(0, 40) };
            for (const k of ["value", "pairValue"]) { const v = Number(a[k]); if (Number.isFinite(v)) o[k] = v; }
            if (typeof a.pairKey === "string" && IMPORT_KEY_RE.test(a.pairKey)) o.pairKey = a.pairKey.slice(0, 40);
            if (a.super === true) o.super = true;
            return o;
        });
    }
    if (Array.isArray(raw.tags)) {
        const tags = raw.tags.filter(tg => typeof tg === "string").map(tg => tg.slice(0, 9).replace(/[<>"]/g, "")).filter(Boolean).slice(0, 3);
        if (tags.length) item.tags = tags;
    }
    // goldStats: chosen enhance stats must be enhanceable and actually exist on the item
    if (Array.isArray(raw.goldStats)) {
        const present = new Set();
        for (const s of item.stats) for (const k in s) present.add(k);
        const gs = raw.goldStats.filter(k => typeof k === "string" && ENHANCEABLE_STATS.includes(k) && present.has(k)).slice(0, 2);
        if (gs.length) item.goldStats = gs;
    }
    if (item.lvl == null) item.lvl = 1;
    if (item.tier == null) item.tier = 1;
    if (item.value == null) item.value = 0;
    item.gift = true;
    return item;
};
// Dev-console import path (no player-facing UI ships in the game): the item
// editor's JSON output is pasted here by hand, e.g. importItemData('{...}').
// normalizeImportedItem validates everything before it touches the inventory.
const importItemData = (text) => {
    let raw;
    try { raw = JSON.parse(text); } catch (e) { return null; }
    const item = normalizeImportedItem(raw);
    if (!item) return null;
    player.inventory.equipment = player.inventory.equipment || [];
    player.inventory.equipment.push(JSON.stringify(item));
    saveData();
    return item;
};

const createEquipmentPrint = (condition) => {
    let rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    let item = createEquipment();
    dungeon.statistics.items = (dungeon.statistics.items || 0) + 1;
    if (item.autoSold) {
        // Auto-salvage: compact log line instead of the full item panel
        const msg = tParams("eq.autoSold", { r: item.rarity, item: `${item.icon}${itemName(item)}`, g: nFormatter(item.value) });
        if (condition == "combat") {
            addCombatLog(msg);
        } else {
            addDungeonLog(msg);
        }
        return;
    }
    let panel = `
        <div class="primary-panel loot-drop-panel${itemHasSuperAffix(item) ? " sa-frame" : ""}" style="padding: 0.5rem; margin-top: 0.5rem;">${itemHasSuperAffix(item) ? saDustHtml(20) : ""}
                <h4 class="${item.rarity}"><b>${item.icon}${itemName(item)}</b></h4>
                <h5 class="${item.rarity}"><b>Lv.${item.lvl} ${tierLabel()} ${item.tier}</b></h5>
                <ul>${item.stats.map((s, si) => formatStatLine(s, item, si)).join('')}</ul>
        </div>`;
    if (condition == "combat") {
        addCombatLog(tParams("cb.itemDropped", { name: enemy.name, r: item.rarity, item: itemName(item), panel }));
    } else if (condition == "dungeon") {
        addDungeonLog(tParams("eq.gotItem", { r: item.rarity, item: `${item.icon}${itemName(item)}`, panel }));
    }
}
// ===== Crystal Ward stash (warded gear survives death) =====
// Items that can be stashed on death: inventory (JSON strings) + equipped (objects)
const carryCandidates = () => {
    const isItemObj = (it) => it && typeof it === "object";
    const inv = (player.inventory.equipment || [])
        .map((s, idx) => { try { const it = JSON.parse(s); return isItemObj(it) ? { src: "inv", idx, item: it } : null; } catch (e) { return null; } })
        .filter(Boolean);
    const eq = (player.equipped || []).map((item, idx) => ({ src: "eq", idx, item })).filter(c => isItemObj(c.item));
    return [...inv, ...eq];
};

// On death, warded gear moves to player.wardedItems; progressReset returns it
// to the inventory at the start of the next run.
const stashWardedItems = () => {
    player.wardedItems = player.wardedItems || [];
    for (;;) {
        const c = carryCandidates().find(c => c.item.warded);
        if (!c) break;
        if (c.src === "inv") player.inventory.equipment.splice(c.idx, 1);
        else player.equipped.splice(c.idx, 1);
        player.wardedItems.push(JSON.stringify(c.item));
    }
};

// Equip-preset support: presets store item uids (reference type, no duplication).
// Pulls the referenced items out of equipped/inventory/warded stash and equips them in order.
const applyEquipPreset = (uids) => {
    const found = [];
    for (const uid of uids) {
        if (!uid) continue;
        let idx = player.equipped.findIndex(it => it.uid === uid);
        if (idx >= 0) {
            found.push(player.equipped.splice(idx, 1)[0]);
            continue;
        }
        for (const pool of [player.inventory.equipment, player.wardedItems || []]) {
            idx = pool.findIndex(s => { try { return JSON.parse(s).uid === uid; } catch (e) { return false; } });
            if (idx >= 0) {
                found.push(JSON.parse(pool.splice(idx, 1)[0]));
                break;
            }
        }
    }
    // Enforce slot uniqueness: first item per slot wins, rejects go to inventory
    const seenSlots = new Set();
    const accepted = [];
    for (const it of found) {
        const slot = equipSlotOf(it);
        if (slot && seenSlots.has(slot)) {
            player.inventory.equipment.push(JSON.stringify(it));
        } else {
            if (slot) seenSlots.add(slot);
            accepted.push(it);
        }
    }
    // Return currently equipped items that are not part of the preset to inventory
    for (const it of player.equipped) {
        player.inventory.equipment.push(JSON.stringify(it));
    }
    player.equipped = accepted;
    playerLoadStats();
    saveData();
    return accepted.length;
};

// ========== Blacksmith (per-item gold enhance / crystal rank / item ward) ==========
const ITEM_WARD_COST = smithCfg().wardCost ?? 50; // per-item ward price at the blacksmith
const RANK_UP_COST = smithCfg().rankUpCost ?? 10;
const LEVEL_UP_MAX = smithCfg().levelUpMax ?? 5; // crystal enhancements per item, permanent across the save
const itemLvUpCount = (item) => Math.max(0, Math.floor(Number(item && item.lvUps) || 0));
// Crystal cost escalates per enhancement already on the item (balance.js: smith.rankUpCostStep)
const lvUpCost = (item) => Math.max(0, RANK_UP_COST + (smithCfg().rankUpCostStep ?? 5) * itemLvUpCount(item));

// Inventory entries are JSON strings; a corrupt/imported entry must not crash callers
const parseItemSafe = (s) => {
    try {
        const it = JSON.parse(s);
        return (it && typeof it === "object") ? it : null;
    } catch (e) { return null; }
};
const itemGold = (item) => {
    const v = Number(item && item.value);
    return Number.isFinite(v) && v > 0 ? v : 0;
};
const itemHasSuperAffix = (it) => {
    if (!it || typeof it !== "object") return false;
    if (Array.isArray(it.affixes) && it.affixes.some(a => a && a.super)) return true;
    if (Array.isArray(it.stats)) return it.stats.some(s => s && typeof s === "object" && Object.keys(s).some(k => SUPER_AFFIX_KEYS.has(k)));
    return false;
};
// Sparkling dust overlay for super-affix gear: N particles (dots + 4-point
// stars) scattered over the host panel. Positions/delays are randomized at
// render time; the animation itself is pure CSS, no timers involved.
const saDustHtml = (n, scale = 1) => {
    // Jittered-grid placement: one particle per cell of a roughly square grid,
    // so coverage spreads across the whole panel instead of clumping by chance.
    const cols = Math.max(2, Math.round(Math.sqrt(n * 1.7)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
    // shuffle so unused cells (rows*cols > n) are random
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    let p = "";
    for (let i = 0; i < n; i++) {
        const [c, r] = cells[i % cells.length];
        const star = Math.random() < 0.35;
        const x = ((c + 0.15 + Math.random() * 0.7) * 100 / cols).toFixed(1);
        const y = ((r + 0.15 + Math.random() * 0.7) * 100 / rows).toFixed(1);
        const s = (star ? (Math.random() * 4 + 6) : (Math.random() * 2 + 2)) * scale;
        const dl = (-(Math.random() * 2.6)).toFixed(2);
        const du = (Math.random() * 1.6 + 1.6).toFixed(2);
        p += `<i class="${star ? "st" : ""}" style="left:${x}%;top:${y}%;width:${s.toFixed(1)}px;height:${s.toFixed(1)}px;animation-delay:${dl}s;animation-duration:${du}s"></i>`;
    }
    return `<span class="sa-dust" aria-hidden="true">${p}</span>`;
};
const itemAt = (src, idx) => {
    const v = src === "eq" ? player.equipped[idx] : parseItemSafe(player.inventory.equipment[idx]);
    return (v && typeof v === "object" && !Array.isArray(v)) ? v : null;
};
const writeItemAt = (src, idx, item) => { if (src === "inv") player.inventory.equipment[idx] = JSON.stringify(item); };

// Choose which of the item's own stats gold enhancement applies to (max 2)
const setItemGoldStats = (src, idx, keys) => {
    const item = itemAt(src, idx);
    if (!item) return false;
    const allowed = itemEnhanceableStats(item);
    item.goldStats = (keys || []).filter(k => allowed.includes(k)).slice(0, 2);
    writeItemAt(src, idx, item);
    playerLoadStats();
    saveData();
    return true;
};

// Gold enhance: raises the item's CHOSEN stats by the next tier's fraction
const goldEnhanceItem = (src, idx) => {
    const item = itemAt(src, idx);
    const tier = item ? (item.goldTier || 0) : GOLD_ENHANCE_MAX;
    if (!item || tier >= GOLD_ENHANCE_MAX || !(item.goldStats || []).length) { sfxDeny.play(); return false; }
    const { cost } = GOLD_ENHANCE_TIERS[tier];
    if (player.gold < cost) { sfxDeny.play(); return false; }
    player.gold -= cost;
    item.goldTier = tier + 1;
    writeItemAt(src, idx, item);
    playerLoadStats();
    saveData();
    sfxEquip.play();
    return true;
};

// Crystal enhancement: randomly picks up to N stat lines (N by rarity —
// Common/Uncommon/Rare 1, Epic 2, Legendary 3, Heirloom 4) from the lines
// that are NOT special or super affixes, and boosts each picked line's
// values by crystalBoostPct (default +20%). Cost escalates per enhancement
// and the item's lvUps counter caps the total purchases (shared with the
// legacy level-up system, so already-maxed legacy items stay maxed).
const levelUpItem = (src, idx) => {
    const item = itemAt(src, idx);
    const cost = lvUpCost(item);
    if (!item || (player.crystals || 0) < cost || itemLvUpCount(item) >= crystalCapFor(item)) { sfxDeny.play(); return false; }
    const pool = crystalEligibleLineIdx(item);
    if (!pool.length) { sfxDeny.play(); return false; }
    player.crystals -= cost;
    item.lvUps = itemLvUpCount(item) + 1;
    const mult = crystalBoostMult();
    const picks = crystalPickLines(pool, crystalPickCount(item.rarity));
    for (const lineIdx of picks) {
        const line = item.stats[lineIdx];
        for (const k in line) {
            const v = Number(line[k]);
            if (!Number.isFinite(v)) continue;
            const nv = v * mult;
            // Flats keep 1 decimal (affix generation produces decimals too) so
            // small values still grow; percent stats keep their 2-decimal style.
            line[k] = PCT_STATS.has(k) ? Number(nv.toFixed(2)) : Math.round(nv * 10) / 10;
        }
    }
    delete item.upgLvl;
    delete item.rank;
    writeItemAt(src, idx, item);
    playerLoadStats();
    saveData();
    sfxEquip.play();
    return true;
};

// Per-item Ward: this gear auto-stashes on death and returns next run
const buyItemWard = (src, idx) => {
    const item = itemAt(src, idx);
    if (!item || item.warded || (player.crystals || 0) < ITEM_WARD_COST) { sfxDeny.play(); return false; }
    player.crystals -= ITEM_WARD_COST;
    item.warded = true;
    writeItemAt(src, idx, item);
    saveData();
    sfxConfirm.play();
    return true;
};

const smithSuccessFlash = () => restartCssAnim(defaultModalElement, "smith-success");
const showBlacksmithModal = (onDone) => {
    defaultModalElement.style.display = "flex";
    const pctLabel = (p) => Math.round(p * 1000) / 10;
    let smithTab = "enhance";

    const rankableItems = () => {
        const list = [];
        // Same shape guard as itemAt: corrupt entries are denied everywhere, so
        // skip them here too instead of rendering a junk row.
        const push = (src, idx, item) => { if (item && typeof item === "object" && !Array.isArray(item)) list.push({ src, idx, item }); };
        (player.equipped || []).forEach((item, idx) => push("eq", idx, item));
        (player.inventory.equipment || []).forEach((s, idx) => push("inv", idx, parseItemSafe(s)));
        return list;
    };

    const render = () => {
        const items = rankableItems();
        // Preserve the item-list scroll position across re-renders — forging
        // used to slam the user back to the top of a long inventory
        const _smithScroll = (defaultModalElement.querySelector(".smith-item-list") || {}).scrollTop || 0;
        defaultModalElement.innerHTML = `
        <div class="content smith-forge" id="blacksmith-modal">
            <div class="content-head smith-head">
                <h3><i class="fas fa-hammer"></i> ${t("smith.title")}</h3>
                <p class="smith-wallet">
                    <span><i class="fas fa-coins" style="color:#FFD700"></i> ${nFormatter(player.gold)}</span>
                    <span><i class="fas fa-gem" style="color:#7ec8e3"></i> ${nFormatter(player.crystals || 0)}</span>
                </p>
            </div>
            <div class="smith-tabs">
                <button class="smith-tab ${smithTab === "enhance" ? "on" : ""}" data-smithtab="enhance">${t("smith.tabEnhance")}</button>
                <button class="smith-tab ${smithTab === "fusion" ? "on" : ""}" data-smithtab="fusion">${t("smith.tabFusion")}</button>
                <button class="smith-tab ${smithTab === "reforge" ? "on" : ""}" data-smithtab="reforge">${t("smith.tabReforge")}</button>
            </div>
            ${smithTab !== "enhance" ? `<div id="smith-${smithTab}-host"></div><div class="button-container" id="smith-actions"><button id="smith-close">${t("smith.close")}</button></div>` : `
            <h4 class="smith-section"><i class="fas fa-hammer"></i> ${t("smith.items")}</h4>
            <p class="legacy-hint">${t("smith.hint")}</p>
            <div class="smith-item-list">
                ${items.length ? items.map(c => {
                    const icon = itemIcon(c.item);
                    const lvUp = itemLvBonus(c.item);
                    const lvUps = itemLvUpCount(c.item);
                    const lvCap = crystalCapFor(c.item);
                    const lvMaxed = lvUps >= lvCap;
                    const lvPoolEmpty = crystalEligibleLineIdx(c.item).length === 0;
                    const lvCost = lvUpCost(c.item);
                    const warded = !!c.item.warded;
                    const gTier = c.item.goldTier || 0;
                    const gMaxed = gTier >= GOLD_ENHANCE_MAX;
                    const nextG = GOLD_ENHANCE_TIERS[gTier];
                    return `<div class="smith-item ${c.item.rarity}${c.src === "eq" ? " smith-equipped" : ""}">
                        <div class="smith-item-icon">${icon}</div>
                        <div class="smith-item-info">
                            <p class="${c.item.rarity}">${itemName(c.item)}</p>
                            <div class="smith-badges">
                                ${c.src === "eq" ? `<span class="equipped-badge">${t("smith.equipped")}</span>` : ""}
                                ${lvUp > 0 ? `<span class="rank-badge">Lv+${lvUp}</span>` : ""}
                                ${warded ? `<span class="gold-badge ward">${t("smith.wardedTag")}</span>` : ""}
                                ${gTier > 0 ? `<span class="gold-badge">G${gTier}</span>` : ""}
                                ${gMaxed ? `<span class="gold-badge max">MAX</span>` : ""}
                            </div>
                        </div>
                        <div class="smith-item-btns">
                            <button class="smith-buy smith-gold" data-gold="${c.src}:${c.idx}" ${gMaxed ? "disabled" : ""}
                                title="${t("smith.enhanceTitle")}">
                                ${gMaxed ? t("smith.enhMax") : `+${pctLabel(nextG.pct)}% · ${nFormatter(nextG.cost)}G`}
                            </button>
                            <button class="smith-buy smith-rank" data-lvup="${c.src}:${c.idx}" ${(player.crystals || 0) < lvCost || lvMaxed || lvPoolEmpty ? "disabled" : ""}
                                title="${tParams("smith.rankUp", { n: lvCost, pct: Math.round((crystalBoostMult() - 1) * 100), picks: crystalPickCount(c.item.rarity), step: (smithCfg().rankUpCostStep ?? 5), max: lvCap })}">
                                ${lvMaxed ? "MAX" : `+${Math.round((crystalBoostMult() - 1) * 100)}% ${lvCost}◆ · ${lvUps}/${lvCap}`}
                            </button>
                            <button class="smith-buy smith-item-ward" data-ward="${c.src}:${c.idx}" ${warded || (player.crystals || 0) < ITEM_WARD_COST ? "disabled" : ""}
                                title="${tParams("smith.wardItem", { n: ITEM_WARD_COST })}">
                                ${warded ? t("smith.wardedTag") : `Ward ${ITEM_WARD_COST}◆`}
                            </button>
                        </div>
                    </div>`;
                }).join("") : `<p class="legacy-hint">${t("smith.noItems")}</p>`}
            </div>

            <div class="button-container">
                <button id="smith-close">${t("smith.close")}</button>
            </div>
            `}
        </div>`;

        defaultModalElement.querySelectorAll("[data-gold]").forEach(btn => {
            btn.onclick = () => {
                const [src, idx] = btn.dataset.gold.split(":");
                showItemEnhanceModal(src, Number(idx), render);
            };
        });
        defaultModalElement.querySelectorAll("[data-lvup]").forEach(btn => {
            btn.onclick = () => {
                const [src, idx] = btn.dataset.lvup.split(":");
                if (levelUpItem(src, Number(idx))) { render(); smithSuccessFlash(); }
            };
        });
        defaultModalElement.querySelectorAll("[data-ward]").forEach(btn => {
            btn.onclick = () => {
                const [src, idx] = btn.dataset.ward.split(":");
                if (buyItemWard(src, Number(idx))) { render(); smithSuccessFlash(); }
            };
        });
        defaultModalElement.querySelectorAll("[data-smithtab]").forEach(btn => {
            btn.onclick = () => { smithTab = btn.dataset.smithtab; render(); };
        });
        // Surface render errors inside the panel instead of dying silently —
        // a data-specific crash must be visible and reportable, not a dead UI
        const renderSmithPanel = (fn, host, label) => {
            try { fn(host, render); } catch (e) {
                if (host) host.innerHTML = `<p class="legacy-hint">${label} error: ${(e && e.message) || e}</p>`;
                throw e;
            }
        };
        // The close button is wired BEFORE panel rendering — if a panel throws,
        // the error surface must not take the escape hatch down with it
        defaultModalElement.querySelector("#smith-close").onclick = () => {
            sfxDecline.play();
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            onDone && onDone();
        };
        if (smithTab === "fusion") renderSmithPanel(renderFusionPanel, defaultModalElement.querySelector("#smith-fusion-host"), "fusion");
        if (smithTab === "reforge") renderSmithPanel(renderReforgePanel, defaultModalElement.querySelector("#smith-reforge-host"), "reforge");
        { const _sl = defaultModalElement.querySelector(".smith-item-list"); if (_sl) _sl.scrollTop = _smithScroll; }
    };
    render();
};


// Shared blacksmith action row: fusion/reforge panels register their buttons
// into the modal's single footer so [戻る][実行][立ち去る] always share one
// row instead of scattering across stacked containers.
const smithSetActions = (btns) => {
    const row = document.querySelector("#smith-actions");
    if (!row) return;
    row.querySelectorAll(".smith-act").forEach(b => b.remove());
    const close = row.querySelector("#smith-close");
    for (const b of btns) {
        const el = document.createElement("button");
        el.className = "smith-act";
        el.innerHTML = b.label;
        if (b.disabled) el.disabled = true;
        if (b.title) el.title = b.title;
        el.onclick = b.onclick;
        row.insertBefore(el, close);
    }
};

// ----- Fusion panel (鍛冶屋 > 合成) -----
// Step flow: pick base -> pick exactly N fodder -> per fodder pick 1 stat line
// (+optional affix) -> execute. Selection is keyed by uid so re-renders and
// inventory mutations can't mismatch items.
const renderFusionPanel = (host, renderAll) => {
    if (!host) return;
    if (!renderFusionPanel.st) renderFusionPanel.st = { baseUid: null, fodderUids: [], picks: {} };
    const st = renderFusionPanel.st;

    const allItems = () => {
        const list = [];
        (player.equipped || []).forEach((item, idx) => { if (item && item.uid) list.push({ src: "eq", idx, item }); });
        (player.inventory.equipment || []).forEach((s, idx) => { const it = parseItemSafe(s); if (it && it.uid) list.push({ src: "inv", idx, item: it }); });
        return list;
    };
    const items = allItems();
    const byUid = (u) => items.find(c => c.item.uid === u);
    const base = st.baseUid ? byUid(st.baseUid) : null;
    // Base vanished (sold/discarded mid-flow) — reset the flow
    if (st.baseUid && !base) { st.baseUid = null; st.fodderUids = []; st.picks = {}; }

    const itemRow = (c, extraCls) => `<div class="smith-item ${c.item.rarity} ${extraCls}" data-fuid="${c.item.uid}">
        <div class="smith-item-icon">${itemIcon(c.item)}</div>
        <div class="smith-item-info"><p class="${c.item.rarity}">${itemName(c.item)}</p>
        <div class="smith-badges">${c.src === "eq" ? `<span class="equipped-badge">${t("smith.equipped")}</span>` : ""}${c.item.fused ? `<span class="gold-badge">${t("smith.fusionFused")}</span>` : ""}</div></div>
    </div>`;

    if (!base) {
        smithSetActions([]);
        const eligible = items.filter(c => fusionFodderNeed(c.item.rarity) > 0 && !c.item.fused);
        host.innerHTML = `
            <h4 class="smith-section">${t("smith.fusionPickBase")}</h4>
            <p class="legacy-hint">${tParams("smith.fusionHint", { n: "1/2/3/4" })}</p>
            <div class="smith-item-list smith-fusion-list">
                ${eligible.length ? eligible.map(c => itemRow(c, "fusion-pick")).join("") : `<p class="legacy-hint">${t("smith.noItems")}</p>`}
            </div>`;
        host.querySelectorAll(".fusion-pick").forEach(el => {
            el.onclick = () => { sfxOpen.play(); st.baseUid = el.dataset.fuid; st.fodderUids = []; st.picks = {}; renderAll(); };
        });
        return;
    }

    const need = fusionFodderNeed(base.item.rarity);
    const cost = fusionCostFor();
    // Locked fodder is protected everywhere else in the game from accidental
    // loss — fusion destroys fodder, so locked items are ineligible here too.
    // "Same kind" means same type AND same category: a Flail fuses Flails only.
    const fodderCands = items.filter(c => c.item.uid !== base.item.uid && !c.item.fused && !c.item.locked && c.item.rarity === base.item.rarity && c.item.type === base.item.type && c.item.category === base.item.category);
    // Prune dead uids (sold/discarded mid-flow) so the flow can't wedge
    st.fodderUids = st.fodderUids.filter(u => byUid(u));
    const pickedFodder = st.fodderUids.map(byUid).filter(Boolean);

    let html = `
        <h4 class="smith-section">${t("smith.fusionBaseLabel")}: ${itemName(base.item)} <span class="gold-badge">T${base.item.tier || 1}</span></h4>
        <p class="legacy-hint">${tParams("smith.fusionNeed", { n: need })} — ${t("smith.fusionCost")}: <i class="fas fa-gem" style="color:#7ec8e3"></i>${cost}</p>
        <p class="smith-label">${t("smith.fusionFodderLabel")}</p>
        <div class="smith-item-list smith-fusion-list">
            ${fodderCands.length ? fodderCands.map(c => itemRow(c, "fusion-fodder" + (st.fodderUids.includes(c.item.uid) ? " on" : ""))).join("") : `<p class="legacy-hint">${t("smith.noItems")}</p>`}
        </div>`;

    // Per-fodder pick panels once the exact count is selected
    let allPicked = pickedFodder.length === need;
    if (pickedFodder.length === need) {
        html += `<div class="fusion-picks">`;
        pickedFodder.forEach((c) => {
            const p = st.picks[c.item.uid] || (st.picks[c.item.uid] = { statIdx: null, affixKey: null });
            const tb = trueBaseCount(c.item);
            // Normal affixes are always offerable (duplicates stack like stat
            // lines); special dupes of the base and supers beyond the cap-1
            // would be rejected at execute time, so don't offer them at all
            const baseSpecialKeys = new Set((base.item.affixes || []).filter(a => SPECIAL_AFFIX_KEYS.has(a.key)).map(a => a.key));
            const baseHasSuper = (base.item.affixes || []).some(a => a.super) || itemHasSuperAffix(base.item);
            const affixes = (c.item.affixes || []).filter(a => {
                if (a.super || SUPER_AFFIX_KEYS.has(a.key)) return !baseHasSuper;
                if (SPECIAL_AFFIX_KEYS.has(a.key)) return !baseSpecialKeys.has(a.key);
                return true;
            });
            html += `<div class="fusion-fodder-picks">
                <p class="${c.item.rarity}">${itemName(c.item)}</p>
                <p class="legacy-hint">${t("smith.fusionPickStat")}</p>
                <div class="enhance-stats">
                    ${Array.from({ length: tb }, (_, si) => {
                        const k = Object.keys(c.item.stats[si])[0];
                        return `<button class="enhance-stat ${p.statIdx === si ? "on" : ""}" data-fstat="${c.item.uid}:${si}">${STAT_LINE_LABEL[k] || k} ${fmtStatValShort(k, c.item.stats[si][k])}</button>`;
                    }).join("")}
                </div>
                ${affixes.length ? `<p class="legacy-hint">${t("smith.fusionPickAffix")}</p>
                <div class="enhance-stats">
                    ${affixes.map(a => `<button class="enhance-stat ${p.affixKey === a.key ? "on" : ""}" data-faffix="${c.item.uid}:${a.key}">${STAT_LINE_LABEL[a.key] || a.key}${a.super ? "★" : ""}</button>`).join("")}
                </div>` : ""}
            </div>`;
            if (p.statIdx == null) allPicked = false;
        });
        html += `</div>`;
        // Result preview: tier delta is the irreversible headline — say exactly
        // what changes and what stays put before the player commits
        if (allPicked) html += `<p class="fusion-result">${tParams("smith.fusionResultT", { a: base.item.tier || 1, b: (base.item.tier || 1) + need })}</p>`;
    }

    host.innerHTML = html;

    host.querySelectorAll(".fusion-fodder").forEach(el => {
        el.onclick = () => {
            const u = el.dataset.fuid;
            const i = st.fodderUids.indexOf(u);
            if (i >= 0) { st.fodderUids.splice(i, 1); delete st.picks[u]; }
            else if (st.fodderUids.length < need) { sfxOpen.play(); st.fodderUids.push(u); }
            else { sfxDeny.play(); return; }
            renderAll();
        };
    });
    host.querySelectorAll("[data-fstat]").forEach(btn => {
        btn.onclick = () => {
            const [u, si] = btn.dataset.fstat.split(":");
            st.picks[u] = st.picks[u] || { statIdx: null, affixKey: null };
            st.picks[u].statIdx = Number(si);
            sfxConfirm.play();
            renderAll();
        };
    });
    host.querySelectorAll("[data-faffix]").forEach(btn => {
        btn.onclick = () => {
            const [u, key] = btn.dataset.faffix.split(":");
            st.picks[u] = st.picks[u] || { statIdx: null, affixKey: null };
            st.picks[u].affixKey = st.picks[u].affixKey === key ? null : key;
            sfxConfirm.play();
            renderAll();
        };
    });
    // Footer actions live in the modal's shared single row: [戻る][合成][立ち去る]
    const crysShort = (player.crystals || 0) < cost;
    smithSetActions([
        {
            label: t("common.back"),
            onclick: () => { sfxDecline.play(); st.baseUid = null; st.fodderUids = []; st.picks = {}; renderAll(); },
        },
        {
            label: `${t("smith.fusionExec")} — <i class="fas fa-gem" style="color:#7ec8e3"></i>${cost}`,
            disabled: !allPicked || crysShort,
            title: crysShort ? `${t("smith.fusionCost")}: ${cost}` : "",
            onclick: () => {
                const bRef = byUid(st.baseUid);
                const refs = st.fodderUids.map(u => { const c = byUid(u); return c ? { src: c.src, idx: c.idx } : null; }).filter(Boolean);
                const picks = st.fodderUids.map(u => st.picks[u] || { statIdx: null });
                if (!bRef || refs.length !== need) { sfxDeny.play(); return; }
                if (fuseEquipment({ src: bRef.src, idx: bRef.idx }, refs, picks)) {
                    st.baseUid = null; st.fodderUids = []; st.picks = {};
                    smithSuccessFlash();
                    renderAll();
                }
            },
        },
    ]);
};

// ----- Reforge panel (鍛冶屋 > 打ち直し) -----
// Two-step flow: pick an item, then SELECT the target category (highlighted,
// nothing happens yet) and confirm with the footer exec button — a 100M gold
// purchase must never fire from a single exploratory click.
const renderReforgePanel = (host, renderAll) => {
    if (!host) return;
    if (!renderReforgePanel.st) renderReforgePanel.st = { uid: null, sel: null };
    const st = renderReforgePanel.st;
    const items = [];
    (player.equipped || []).forEach((item, idx) => { if (item && item.uid) items.push({ src: "eq", idx, item }); });
    (player.inventory.equipment || []).forEach((s, idx) => { const it = parseItemSafe(s); if (it && it.uid) items.push({ src: "inv", idx, item: it }); });
    const cur = st.uid ? items.find(c => c.item.uid === st.uid) : null;
    if (st.uid && !cur) { st.uid = null; st.sel = null; }
    const cost = reforgeCost();

    if (!cur) {
        smithSetActions([]);
        host.innerHTML = `
            <h4 class="smith-section">${t("smith.tabReforge")}</h4>
            <p class="legacy-hint">${t("smith.reforgeHint")} — ${nFormatter(cost)}G</p>
            <div class="smith-item-list smith-fusion-list">
                ${items.length ? items.map(c => `<div class="smith-item ${c.item.rarity} reforge-pick" data-fuid="${c.item.uid}">
                    <div class="smith-item-icon">${itemIcon(c.item)}</div>
                    <div class="smith-item-info"><p class="${c.item.rarity}">${itemName(c.item)}</p>
                    <div class="smith-badges">${c.src === "eq" ? `<span class="equipped-badge">${t("smith.equipped")}</span>` : ""}</div></div>
                </div>`).join("") : `<p class="legacy-hint">${t("smith.noItems")}</p>`}
            </div>`;
        host.querySelectorAll(".reforge-pick").forEach(el => {
            el.onclick = () => { sfxOpen.play(); st.uid = el.dataset.fuid; st.sel = null; renderAll(); };
        });
        return;
    }

    // A target is unavailable when it is the item's current type+category, or
    // when reforging an equipped item into a slot already occupied by another
    const catBlocked = (type, cat) => {
        if (cur.item.type === type && cur.item.category === cat) return "current";
        if (cur.src === "eq" && type !== cur.item.type && equipSlotTaken(type === "MagicStone" ? "Stone" : type)) return "slot";
        return null;
    };
    const selParts = st.sel ? st.sel.split("|") : null;
    host.innerHTML = `
        <h4 class="smith-section">${t("smith.tabReforge")}: ${itemName(cur.item)}</h4>
        <p class="legacy-hint">${t("smith.reforgePickType")}</p>
        <div class="reforge-grid">
            ${Object.keys(REFORGE_TYPE_CATEGORIES).map(type => `
                <div class="reforge-type">
                    <p class="reforge-type-name">${type.replace(/([A-Z])/g, " $1").trim()}</p>
                    ${REFORGE_TYPE_CATEGORIES[type].map(cat => {
                        const blocked = catBlocked(type, cat);
                        const key = `${type}|${cat}`;
                        return `<button class="enhance-stat reforge-cat ${st.sel === key ? "on" : ""}" data-rf="${key}" ${blocked ? "disabled" : ""} ${blocked === "slot" ? `title="${t("smith.reforgeSlotTaken")}"` : ""}>${catLabel(cat)}</button>`;
                    }).join("")}
                </div>`).join("")}
        </div>
        ${selParts ? `<p class="reforge-preview">${itemName(cur.item)} → ${rarityLabel(cur.item.rarity)} ${catLabel(selParts[1])}</p>` : ""}`;
    host.querySelectorAll("[data-rf]").forEach(btn => {
        btn.onclick = () => {
            // Instant visual feedback independent of the re-render: if anything
            // downstream throws, the click is still visibly acknowledged.
            host.querySelectorAll("[data-rf].on").forEach(b => b.classList.remove("on"));
            const unselect = st.sel === btn.dataset.rf;
            st.sel = unselect ? null : btn.dataset.rf;
            if (!unselect) btn.classList.add("on");
            sfxConfirm.play();
            renderAll();
        };
    });
    const goldShort = (player.gold || 0) < cost;
    // The disabled exec button must say WHY it is dead — a bare disabled
    // button looks like a broken game, not a missing requirement.
    const execLabel = !st.sel
        ? `${t("smith.reforgeExec")} — ${t("smith.reforgeNeedCat")}`
        : goldShort
            ? `${t("smith.reforgeExec")} — <i class="fas fa-coins" style="color:#FFD700"></i>${nFormatter(cost)} (${t("smith.goldShort")})`
            : `${t("smith.reforgeExec")} — <i class="fas fa-coins" style="color:#FFD700"></i>${nFormatter(cost)}`;
    smithSetActions([
        {
            label: t("common.back"),
            onclick: () => { sfxDecline.play(); st.uid = null; st.sel = null; renderAll(); },
        },
        {
            label: execLabel,
            disabled: !st.sel || goldShort,
            title: goldShort ? `${t("smith.fusionCost")}: ${nFormatter(cost)}G` : "",
            onclick: () => {
                if (!st.sel) { sfxDeny.play(); return; }
                const [type, cat] = st.sel.split("|");
                const c = items.find(x => x.item.uid === st.uid);
                if (!c) { sfxDeny.play(); return; }
                if (reforgeEquipment({ src: c.src, idx: c.idx }, type, cat)) {
                    st.uid = null; st.sel = null;
                    smithSuccessFlash();
                    renderAll();
                }
            },
        },
    ]);
};

// ===== Equipment Fusion (合成) & Reforge (打ち直し) =====
// Fusion: sacrifice an exact number of same-type same-rarity fodder items to
// transplant one player-picked stat line each (plus optionally one special or
// super affix per fodder), raising the base item's tier and rescaling its
// BASE values only — imported values and affixes are never recalculated.
// A fused item gains +5 crystal level-up cap but can never fuse again,
// neither as base nor as fodder.
const FUSION_FODDER_COUNT = { Rare: 1, Epic: 2, Legendary: 3, Heirloom: 4 };
const fusionFodderNeed = (rarity) => FUSION_FODDER_COUNT[rarity] || 0;
const fusionCostFor = () => smithCfg().fusionCrystalCost ?? 100;
// Display formatting for stat values in picker labels: pct stats get the
// same toFixed(2)-trim+"%" as formatStatLine; flat values trim to 1 decimal
// so rescale ratios never leak 1.6666666666667-style noise into the UI.
const fmtStatValShort = (key, val) => {
    const rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    const v = Number(val);
    if (!Number.isFinite(v)) return String(val);
    if (PCT_STATS.has(key)) return v.toFixed(2).replace(rx, "$1") + "%";
    return v.toFixed(1).replace(rx, "$1");
};
const reforgeCost = () => smithCfg().reforgeCost ?? 100000000;
const crystalCapFor = (item) => LEVEL_UP_MAX + ((item && item.fused) ? (smithCfg().fusedBonusLevels ?? 5) : 0);
// Count of true base stat lines — layout is [base..., fused-imported..., affix...]
const trueBaseCount = (item) => (item.stats || []).length - ((item.affixes || []).length) - (item.fusedStats || 0);

// picks: per-fodder array of { statIdx, affixKey? } — statIdx indexes the
// fodder's TRUE BASE stat lines; affixKey optionally transfers one special or
// super affix (super limited to one total on the base item).
const fuseEquipment = (baseRef, fodderRefs, picks) => {
    const base = itemAt(baseRef.src, baseRef.idx);
    if (!base || !Array.isArray(base.stats) || !Array.isArray(fodderRefs) || !Array.isArray(picks)) { sfxDeny.play(); return false; }
    const need = fusionFodderNeed(base.rarity);
    if (!need || base.fused) { sfxDeny.play(); return false; }
    if (fodderRefs.length !== need || picks.length !== need) { sfxDeny.play(); return false; }
    const cost = fusionCostFor();
    if ((player.crystals || 0) < cost) { sfxDeny.play(); return false; }

    // Resolve and validate every fodder before touching anything. "Same kind"
    // means same type AND same category — a Flail only fuses Flails.
    const fodders = [];
    const seenUids = new Set([base.uid]);
    for (const ref of fodderRefs) {
        if (!ref || (ref.src !== "eq" && ref.src !== "inv")) { sfxDeny.play(); return false; }
        const f = itemAt(ref.src, ref.idx);
        if (!f || !Array.isArray(f.stats) || f.fused || f.locked || f.rarity !== base.rarity || f.type !== base.type || f.category !== base.category) { sfxDeny.play(); return false; }
        if (!f.uid || seenUids.has(f.uid)) { sfxDeny.play(); return false; }
        seenUids.add(f.uid);
        fodders.push(f);
    }
    // Validate picks: statIdx within the fodder's true base lines; affixKey
    // must be an affix actually on the fodder. Normal affixes are stat-family
    // lines and may duplicate freely (they aggregate additively); special and
    // super affixes must not duplicate the base or another pick in the same
    // fusion (duplicate proc keys would stack undefined behavior)
    let superPicked = 0;
    const pickedAffixKeys = new Set();
    const baseSuper = (base.affixes || []).filter(a => a.super).length + (itemHasSuperAffix(base) && !(base.affixes || []).some(a => a.super) ? 1 : 0);
    for (let i = 0; i < need; i++) {
        const f = fodders[i], p = picks[i] || {};
        const tb = trueBaseCount(f);
        if (!Number.isInteger(p.statIdx) || p.statIdx < 0 || p.statIdx >= tb) { sfxDeny.play(); return false; }
        if (p.affixKey != null) {
            const af = (f.affixes || []).find(a => a.key === p.affixKey);
            const isSuper = af && (af.super || SUPER_AFFIX_KEYS.has(af.key));
            if (!af) { sfxDeny.play(); return false; }
            const baseHasKey = (base.affixes || []).some(a => a.key === af.key)
                // legacy items may carry a special/super line only in stats (no affixes metadata)
                || (Array.isArray(base.stats) && base.stats.some(sl => sl && Object.prototype.hasOwnProperty.call(sl, af.key)));
            if ((isSuper || SPECIAL_AFFIX_KEYS.has(af.key)) && (baseHasKey || pickedAffixKeys.has(af.key))) { sfxDeny.play(); return false; }
            pickedAffixKeys.add(af.key);
            if (isSuper) superPicked++;
        }
    }
    if (baseSuper + superPicked > 1) { sfxDeny.play(); return false; }

    // ---- execute ----
    // Resolve every external read before paying: the deduction must be the
    // point of no return, with only throw-free arithmetic beyond it.
    const s = gearScaling();
    const lvl = Math.max(1, Number(base.lvl) || 1);
    player.crystals -= cost;
    for (let i = 0; i < need; i++) {
        const f = fodders[i], p = picks[i];
        // Transplant the chosen base stat line as a separate fused line so it
        // stays exempt from every future rescale (spec: values don't recalc)
        const line = { ...f.stats[p.statIdx] };
        base.stats.splice(trueBaseCount(base), 0, line);
        base.fusedStats = (base.fusedStats || 0) + 1;
        base.value = Math.round((base.value || 0) + (f.value || 0) / (need * 4));
        if (p.affixKey != null) {
            const af = (f.affixes || []).find(a => a.key === p.affixKey);
            base.affixes = base.affixes || [];
            base.affixes.push({ key: af.key, value: af.value, pairKey: af.pairKey ?? null, pairValue: af.pairValue ?? null, super: af.super || undefined });
            base.stats.push(af.pairKey ? { [af.key]: af.value, [af.pairKey]: af.pairValue } : { [af.key]: af.value });
        }
    }
    // Tier rises by the fodder count and base values rescale along the same
    // generation scaling axis (one tier = 0.1 enemyScaling, matching how tier
    // is derived at creation). Imported/affix lines are untouched by design.
    base.tier = (base.tier || 1) + need;
    const ratio = (1 + (s - 1 + 0.1 * need) * lvl) / (1 + (s - 1) * lvl);
    if (ratio !== 1) {
        const tb = trueBaseCount(base);
        for (let i = 0; i < tb; i++) {
            for (const k in base.stats[i]) {
                if (k === "critDmg") {
                    const _cdr = critDmgRollRange();
                    const cv = Number(base.stats[i][k]);
                    base.stats[i][k] = Number.isFinite(cv) ? Math.min(_cdr.max, Math.max(_cdr.min, cv)) : _cdr.min;
                    continue;
                }
                const v = base.stats[i][k] * ratio;
                base.stats[i][k] = PCT_STATS.has(k) ? Number(v.toFixed(2)) : Math.round(v);
            }
        }
        if (base.value) base.value = Math.round(base.value * ratio);
    }
    base.fused = true;

    // Write the base back BEFORE removing fodder: fodder splices shift array
    // positions, but the writeback index is still correct at this point.
    writeItemAt(baseRef.src, baseRef.idx, base);
    // Remove fodder items — descending index per array so splices don't shift
    const invIdx = fodderRefs.filter(r => r.src === "inv").map(r => r.idx).sort((a, b) => b - a);
    const eqIdx = fodderRefs.filter(r => r.src === "eq").map(r => r.idx).sort((a, b) => b - a);
    for (const i of invIdx) player.inventory.equipment.splice(i, 1);
    for (const i of eqIdx) player.equipped.splice(i, 1);

    playerLoadStats();
    saveData();
    showInventory();
    showEquipment();
    sfxEquip.play();
    return true;
};

// Reforge (打ち直し): rewrite an item's type/category for a flat gold cost.
// Every value — stats, affixes, tier, lvl, enhancements — stays untouched;
// only what the item IS changes. Class proficiency follows the new category.
const REFORGE_TYPE_CATEGORIES = {
    Weapon: ["Sword", "Axe", "Hammer", "Dagger", "Flail", "Scythe", "Staff", "Spear", "Mace"],
    Armor: ["Plate", "Chain", "Leather"],
    Shield: ["Tower", "Kite", "Buckler"],
    Helmet: ["Great Helm", "Horned Helm"],
    Legs: ["Greaves", "Boots", "Sabatons"],
    Hands: ["Gauntlets", "Gloves", "Claws"],
    Charm: ["Amulet", "Ring", "Talisman"],
    MagicStone: ["Mana Stone", "Void Stone", "Ember Stone"],
};
const reforgeEquipment = (ref, newType, newCategory) => {
    const item = itemAt(ref.src, ref.idx);
    const cats = REFORGE_TYPE_CATEGORIES[newType];
    if (!item || !cats || !cats.includes(newCategory)) { sfxDeny.play(); return false; }
    if (item.type === newType && item.category === newCategory) { sfxDeny.play(); return false; }
    // Reforging an EQUIPPED item into a type whose slot is already occupied
    // would break the one-item-per-slot invariant — the item's own type
    // differs from the target, so any occupancy is a conflicting second item.
    if (ref.src === "eq" && newType !== item.type && equipSlotTaken(newType === "MagicStone" ? "Stone" : newType)) { sfxDeny.play(); return false; }
    const cost = reforgeCost();
    if ((player.gold || 0) < cost) { sfxDeny.play(); return false; }
    player.gold -= cost;
    item.type = newType;
    item.category = newCategory;
    item.attribute = newType === "Weapon" ? "Damage" : (newType === "MagicStone" ? "Arcane" : "Defense");
    writeItemAt(ref.src, ref.idx, item);
    playerLoadStats();
    saveData();
    showInventory();
    showEquipment();
    sfxEquip.play();
    return true;
};

// Per-item gold enhance panel: pick up to 2 of the item's own stats, then buy tiers
const showItemEnhanceModal = (src, idx, onBack) => {
    const pctLabel = (p) => Math.round(p * 1000) / 10;
    const render = () => {
        const item = itemAt(src, idx);
        if (!item) { onBack && onBack(); return; }
        const eligible = itemEnhanceableStats(item);
        const selected = item.goldStats || [];
        const tier = item.goldTier || 0;
        const nextG = GOLD_ENHANCE_TIERS[tier];
        const icon = itemIcon(item);
        defaultModalElement.innerHTML = `
        <div class="content" id="enhance-modal">
            <div class="content-head"><h3 class="${item.rarity}">${icon}${itemName(item)}${tier > 0 ? ` <span class="gold-badge">G${tier}</span>` : ""}</h3></div>
            <p class="legacy-hint">${t("smith.pickStats")}</p>
            <div class="enhance-stats">
                ${eligible.length ? eligible.map(k => `
                    <button class="enhance-stat ${selected.includes(k) ? "on" : ""}" data-stat="${k}">${STAT_LINE_LABEL[k] || k}</button>
                `).join("") : `<p class="legacy-hint">${t("smith.noStats")}</p>`}
            </div>
            <p class="legacy-hint">${tParams("smith.enhanceStatus", { t: tier, max: GOLD_ENHANCE_MAX })}${selected.length ? "" : ` — ${t("smith.pickFirst")}`}</p>
            <div class="button-container">
                ${tier < GOLD_ENHANCE_MAX
                    ? `<button id="enhance-buy" ${!selected.length || !nextG || player.gold < nextG.cost ? "disabled" : ""}>+${nextG ? pctLabel(nextG.pct) : 0}% — ${nextG ? nFormatter(nextG.cost) : 0}G</button>`
                    : `<button disabled>${t("smith.enhMax")}</button>`}
                <button id="enhance-back">${t("common.back")}</button>
            </div>
        </div>`;

        defaultModalElement.querySelectorAll(".enhance-stat").forEach(btn => {
            btn.onclick = () => {
                const k = btn.dataset.stat;
                const cur = [...(item.goldStats || [])];
                if (cur.includes(k)) {
                    item.goldStats = cur.filter(x => x !== k);
                } else if (cur.length < 2) {
                    item.goldStats = [...cur, k];
                } else {
                    sfxDeny.play();
                    return;
                }
                writeItemAt(src, idx, item);
                playerLoadStats();
                saveData();
                sfxConfirm.play();
                render();
            };
        });
        const buy = defaultModalElement.querySelector("#enhance-buy");
        if (buy) buy.onclick = () => {
            if (goldEnhanceItem(src, idx)) { render(); smithSuccessFlash(); }
        };
        defaultModalElement.querySelector("#enhance-back").onclick = () => {
            sfxDecline.play();
            onBack && onBack();
        };
    };
    render();
};
