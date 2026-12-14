// ===== Classes & Abilities =====
const CLASSES = {
    warrior: { name: "Warrior", desc: "Frontline fighter. High HP/ATK/DEF.", mult: { hp: 1.25, atk: 1.1, def: 1.2, atkSpd: 1 }, add: { critRate: 0, critDmg: 0 } },
    mage:    { name: "Mage",    desc: "Glass cannon. High ATK and crit damage.", mult: { hp: 0.85, atk: 1.15, def: 0.9, atkSpd: 1 }, add: { critRate: 5, critDmg: 25 } },
    rogue:   { name: "Rogue",   desc: "Speedster. High ATK.SPD and crit rate.", mult: { hp: 0.9, atk: 1.05, def: 0.95, atkSpd: 1.3 }, add: { critRate: 12, critDmg: 10 } },
    lancer:  { name: "Lancer",  desc: "Reach fighter. High ATK.SPD, solid ATK/DEF.", mult: { hp: 1.0, atk: 1.08, def: 1.05, atkSpd: 1.2 }, add: { critRate: 5, critDmg: 10 } },
    paladin: { name: "Paladin", desc: "Holy defender. Reflects damage, shields and heals.", mult: { hp: 1.3, atk: 0.95, def: 1.25, atkSpd: 0.95 }, add: { critRate: 0, critDmg: 0 } },
};
// balance.js overrides: BAL.classes.<cls> merges over the default stat mults.
// Read at eval time — classes.js must load after balance.js.
const _BAL_CLASSES = (typeof BAL !== "undefined" && BAL.classes) || {};
for (const _k in CLASSES) {
    const _o = _BAL_CLASSES[_k];
    if (_o) {
        CLASSES[_k].mult = Object.assign({}, CLASSES[_k].mult, _o.mult || _o);
        if (_o.add) CLASSES[_k].add = Object.assign({}, CLASSES[_k].add, _o.add);
    }
}

// balance.js section accessors — {} when balance.js is missing so `??` fallbacks fire
const skillsCfg = () => ((typeof BAL !== "undefined" && BAL.skills) || {});
const petrifyCfg = () => ((typeof BAL !== "undefined" && BAL.petrify) || {});
const invulnCfg = () => ((typeof BAL !== "undefined" && BAL.invuln) || {});
const vampCfg = () => ((typeof BAL !== "undefined" && BAL.vamp) || {});
const procCapsCfg = () => ((typeof BAL !== "undefined" && BAL.procCaps) || {});
const hateCfg = () => ((typeof BAL !== "undefined" && BAL.hate) || {});
const dmgRollCfg = () => ((typeof BAL !== "undefined" && BAL.dmgRoll) || {});
const procFxCfg = () => ((typeof BAL !== "undefined" && BAL.procFx) || {});

// Each class: 6 abilities with distinct roles (nuke / multi-hit / DoT / CC / buff / sustain / defense / finisher)
// `fx` is a data-driven effect list executed by runAbilityFx — see ABILITY_MECHS
// for the few abilities whose logic can't be expressed as fx entries.
// fx entry types:
//   {t:"dmg", v:<vals idx>, defScale?}   attack for vals[v]/100 of ATK
//   {t:"edebuff", type, m?|pct?|red?:<vals idx>, sec}  enemy debuff (mult via mScale)
//   {t:"pbuff", type, pct?|red?|add?:<vals idx>, sec, pow?}  player buff
//   {t:"dot", v:<vals idx>, ticks}       enemy DoT (% of player ATK per tick, scales with ap)
//   {t:"hot", v:<vals idx>, ticks}       player regen (% max HP per tick, scales with ap)
//   {t:"shield", v:<vals idx>}           shield = % max HP (scales with ap)
//   {t:"heal", v:<vals idx>}             heal = % max HP (scales with ap)
// `pct`/`red`/`add`/`v` are indexes into the ability's `vals` array.
const ABILITIES = {
    // ===== Warrior: balanced bruiser — nuke, control, defense, buffs, sustain, finisher =====
    cleave:        { cls: "warrior", lvl: 1,  cd: 3.2, rec: 0.75, uses: 4, hate: 3, name: "Cleave",          descT: "Deal {0}% ATK damage.", vals: [260], icon: "img:assets/icon/abilities/cleave.png?v=2", fxPlay: true, fx: [{ t: "dmg", v: 0 }] },
    temporal_snare:{ cls: "warrior", lvl: 8,  cd: 6, rec: 1, uses: 3, hate: 2, name: "Temporal Snare",   descT: "{0}% ATK dmg, enemy ATK.SPD -{1}% for 6s.", vals: [150, 50], icon: "img:assets/icon/abilities/temporal_snare.png?v=2", fxPlay: true, fx: [{ t: "dmg", v: 0 }, { t: "edebuff", type: "atkSpdMult", red: 1, sec: 6 }], logT: "cb.ab.timeSlows", logWho: "e" },
    shield_wall:   { cls: "warrior", lvl: 5,  cd: 5.5, rec: 1, uses: 2, hate: 9, name: "Shield Wall",    descT: "Shield {0}% max HP + take {1}% less damage for 8s.", vals: [25, 25], icon: "img:assets/icon/abilities/shield_wall.png?v=2", fxPlay: true, ally: true, fx: [{ t: "shield", v: 0 }, { t: "pbuff", type: "damageTakenMult", red: 1, sec: 8 }], logT: "cb.ab.shieldWall", logWho: "p" },
    warcry:        { cls: "warrior", lvl: 12, cd: 5, rec: 1, uses: 3, hate: 4, name: "War Cry",         descT: "+{0}% damage for 12s.", vals: [35], icon: "img:assets/icon/abilities/war_cry.png?v=2", fxPlay: true, fx: [{ t: "pbuff", type: "atkMult", pct: 0, sec: 12 }], logT: "cb.ab.warcry", logWho: "p" },
    undying_oath:  { cls: "warrior", lvl: 20, cd: 6.5, rec: 1.25, uses: 2, hate: 6, name: "Undying Oath",   descT: "{0}% ATK dmg + regen {1}% max HP/s for 10s.", vals: [100, 3], icon: "img:assets/icon/abilities/undying_oath.png?v=2", fxPlay: true, fx: [{ t: "dmg", v: 0 }, { t: "hot", v: 1, ticks: 10 }], logT: "cb.ab.oath", logWho: "p" },
    execute:       { cls: "warrior", lvl: 25, cd: 7.5, rec: 1.25, uses: 2, hate: 6, name: "Execute",         descT: "{0}% ATK dmg — {1}% if enemy HP is below 30%.", vals: [220, 550], icon: "img:assets/icon/abilities/execute.png?v=2", fxPlay: true, mech: "execute" },
    // ===== Mage: glass cannon — nuke, multi-hit, DoT, slow, hard CC, shield =====
    fireball:      { cls: "mage",    lvl: 1,  cd: 3.5, rec: 0.75, uses: 4, hate: 4, name: "Fireball",        descT: "{0}% ATK dmg, ignores 50% DEF.", vals: [350], icon: "img:assets/icon/abilities/fireball.png", fx: [{ t: "dmg", v: 0, defScale: 0.5 }] },
    petrify:       { cls: "mage",    lvl: 8,  cd: 6, rec: 1, uses: 3, hate: 3, name: "Petrify",          descT: "{0}% dmg. Builds petrify (5 stacks = petrified 4s: no attacks, +25% dmg taken). Hits during petrify deal bonus damage.", vals: [150], icon: "img:assets/icon/abilities/petrify.png", mech: "petrify" },
    flame_nova:    { cls: "mage",    lvl: 5,  cd: 4, rec: 0.75, uses: 3, hate: 4, name: "Flame Nova",      descT: "{0}% ATK dmg + burn ({1}% ATK/s for 8s).", vals: [200, 15], icon: "img:assets/icon/abilities/flame_nova.png", fx: [{ t: "dmg", v: 0 }, { t: "dot", v: 1, ticks: 8 }], logT: "cb.ab.flames", logWho: "e" },
    frostbolt:     { cls: "mage",    lvl: 12, cd: 4, rec: 0.75, uses: 3, hate: 3, name: "Frostbolt",       descT: "{0}% dmg, slows enemy ATK.SPD {1}%/6s.", vals: [180, 35], icon: "img:assets/icon/abilities/frostbolt.png", fx: [{ t: "dmg", v: 0 }, { t: "edebuff", type: "atkSpdMult", red: 1, sec: 6 }], logT: "cb.ab.movementsSlow", logWho: "e" },
    stasis:        { cls: "mage",    lvl: 15, cd: 8, rec: 1.25, uses: 2, hate: 2, name: "Stasis",          descT: "Freezes enemy for 2s (ATK.SPD -{0}%).", vals: [95], icon: "img:assets/icon/abilities/stasis.png", fx: [{ t: "edebuff", type: "atkSpdMult", m: 0.05, sec: 2 }], logT: "cb.ab.frozenStasis", logWho: "e" },
    mana_shield:   { cls: "mage",    lvl: 25, cd: 5.5, rec: 1, uses: 3, hate: 7, name: "Mana Shield",     descT: "Shield absorbing {0}% of max HP.", vals: [45], icon: "img:assets/icon/abilities/mana_shield.png", ally: true, fx: [{ t: "shield", v: 0 }], logT: "cb.ab.manaShield", logWho: "p" },
    // ===== Rogue: speedster — nuke, atk-spd buff, poison, defense, crit buff, multi-hit =====
    backstab:      { cls: "rogue",   lvl: 1,  cd: 3.2, rec: 0.75, uses: 4, hate: 2, name: "Backstab",        descT: "Deal {0}% ATK damage.", vals: [350], icon: "img:assets/icon/abilities/backstab.png", fx: [{ t: "dmg", v: 0 }] },
    fan_of_knives: { cls: "rogue",   lvl: 1,  cd: 3.8, rec: 0.75, uses: 5, hate: 4, name: "Fan of Knives",   descT: "{0}% ATK dmg, +{1}% ATK.SPD for 6s.", vals: [180, 30], icon: "img:assets/icon/abilities/fan_of_knives.png", fx: [{ t: "dmg", v: 0 }, { t: "pbuff", type: "atkSpdMult", pct: 1, sec: 6 }], logT: "cb.ab.fanKnives", logWho: "p" },
    venom_dagger:  { cls: "rogue",   lvl: 5,  cd: 4.8, rec: 1, uses: 3, hate: 4, name: "Venom Dagger",    descT: "{0}% ATK dmg + poison ({1}% ATK/s for 8s).", vals: [120, 12.5], icon: "img:assets/icon/abilities/venom_dagger.png", fx: [{ t: "dmg", v: 0 }, { t: "dot", v: 1, ticks: 8 }], logT: "cb.ab.envenomed", logWho: "e" },
    godspeed:      { cls: "rogue",   lvl: 12, cd: 7, rec: 1.25, uses: 2, hate: 1, name: "Godspeed",        descT: "+{0}% ATK.SPD for 10s.", vals: [100], icon: "img:assets/icon/abilities/godspeed.png", ally: true, fx: [{ t: "pbuff", type: "atkSpdMult", pct: 0, sec: 10 }], logT: "cb.ab.godspeed", logWho: "p" },
    deadly_precision:{ cls: "rogue", lvl: 18, cd: 5, rec: 1, uses: 2, hate: 2, name: "Deadly Precision",descT: "{0}% ATK dmg, +{1}% crit rate for 8s.", vals: [300, 30], icon: "img:assets/icon/abilities/deadly_precision.png", fx: [{ t: "dmg", v: 0 }, { t: "pbuff", type: "critRateAdd", add: 1, sec: 8 }], logT: "cb.ab.deadlyStance", logWho: "p" },
    thousand_cuts: { cls: "rogue",   lvl: 25, cd: 6, rec: 1, uses: 5, hate: 5, name: "Thousand Cuts",   descT: "7 hits of {0}% ATK damage.", vals: [70], icon: "img:assets/icon/abilities/thousand_cuts.png", mech: "multi" },
    // ===== Lancer: reach fighter — pierce nukes, atk-spd, sweep control, stun, atk debuff, ultimate =====
    impale:        { cls: "lancer",  lvl: 1,  cd: 3.2, rec: 0.75, uses: 4, hate: 4, name: "Impale",          descT: "{0}% ATK dmg, pierces 25% of DEF.", vals: [300], icon: "img:assets/icon/abilities/impale.png?v=2", fx: [{ t: "dmg", v: 0, defScale: 0.75 }] },
    dragon_thrust: { cls: "lancer",  lvl: 1,  cd: 3.8, rec: 0.75, uses: 4, hate: 4, name: "Dragon's Thrust",  descT: "{0}% ATK dmg, +{1}% ATK.SPD for 5s.", vals: [220, 40], icon: "img:assets/icon/abilities/dragons_thrust.png?v=2", fx: [{ t: "dmg", v: 0 }, { t: "pbuff", type: "atkSpdMult", pct: 1, sec: 5 }], logT: "cb.ab.surges", logWho: "p" },
    afterimage:    { cls: "lancer",  lvl: 8,  cd: 5.5, rec: 1, uses: 3, hate: 2, name: "Afterimage",       descT: "{0}% ATK dmg. For 8s, attacks have {1}% chance to strike again at {2}% (can chain).", vals: [100, 30, 50], icon: "img:assets/icon/abilities/after_image.png?v=2", fx: [{ t: "dmg", v: 0 }, { t: "pbuff", type: "afterimage", pow: true, sec: 8 }], logT: "cb.ab.afterimageSplit", logWho: "p" },
    sky_piercer:   { cls: "lancer",  lvl: 5,  cd: 6.5, rec: 1.25, uses: 2, hate: 5, name: "Sky Piercer",     descT: "{0}% ATK dmg, pierces 60% DEF, stuns 1s.", vals: [280], icon: "img:assets/icon/abilities/sky_piercer.png?v=2", fx: [{ t: "dmg", v: 0, defScale: 0.4 }, { t: "edebuff", type: "atkSpdMult", m: 0.1, sec: 1 }], logT: "cb.ab.impaled", logWho: "e" },
    dragon_roar:   { cls: "lancer",  lvl: 15, cd: 5, rec: 1, uses: 3, hate: 7, name: "Dragon Roar",     descT: "{0}% ATK dmg, enemy ATK -{1}% for 5s.", vals: [180, 40], icon: "img:assets/icon/abilities/dragon_roar.png?v=2", fxPlay: true, fx: [{ t: "dmg", v: 0 }, { t: "edebuff", type: "atkMult", red: 1, sec: 5 }], logT: "cb.ab.dragonRoar", logWho: "e" },
    dragon_fall:   { cls: "lancer",  lvl: 25, cd: 8, rec: 1.25, uses: 2, hate: 6, name: "Dragon's Fall",   descT: "{0}% ATK dmg, ignores 50% DEF.", vals: [450], icon: "img:assets/icon/abilities/dragon_fall.png?v=2", fx: [{ t: "dmg", v: 0, defScale: 0.5 }] },
    // ===== Paladin: holy counterattacker — strike+heal, reflect, armor break, shield, conditional nuke, ultimate =====
    holy_strike:   { cls: "paladin", lvl: 1,  cd: 3.5, rec: 0.75, uses: 4, hate: 4, name: "Holy Strike",     descT: "{0}% ATK dmg, recover {1}% max HP.", vals: [240, 8], icon: "img:assets/icon/abilities/holy_strike.png?v=2", fxPlay: true, fx: [{ t: "dmg", v: 0 }, { t: "heal", v: 1 }] },
    judgment_counter:{ cls: "paladin",lvl: 15, cd: 6, rec: 1, uses: 2, hate: 8, name: "Judgment Counter",descT: "For 8s, reflect {0}% damage taken but take +{1}% damage.", vals: [200, 30], icon: "img:assets/icon/abilities/judgment_counter.png?v=2", fxPlay: true, fx: [{ t: "pbuff", type: "reflectPct", add: 0, sec: 8 }, { t: "pbuff", type: "damageTakenMult", pct: 1, sec: 8 }], logT: "cb.ab.judgment", logWho: "p" },
    thorns_nova:   { cls: "paladin", lvl: 10, cd: 5.5, rec: 1, uses: 3, hate: 7, name: "Thorns Nova",     descT: "{0}% ATK dmg. For 10s, reflected damage also bursts for +{1}%.", vals: [150, 50], icon: "img:assets/icon/abilities/thorns_nova.png?v=2", fxPlay: true, fx: [{ t: "dmg", v: 0 }, { t: "pbuff", type: "thornsNova", pow: true, sec: 10 }], logT: "cb.ab.thornsNova", logWho: "p" },
    aegis_oath:    { cls: "paladin", lvl: 12, cd: 6, rec: 1, uses: 2, hate: 9, name: "Aegis Oath",      descT: "Shield {0}% max HP, reflect {1}% for 10s.", vals: [30, 50], icon: "img:assets/icon/abilities/aegis_oath.png?v=2", ally: true, fxPlay: true, fx: [{ t: "shield", v: 0 }, { t: "pbuff", type: "reflectPct", add: 1, sec: 10 }], logT: "cb.ab.aegisOath", logWho: "p" },
    divine_judgement:{ cls: "paladin",lvl: 20, cd: 7.5, rec: 1.25, uses: 2, hate: 6, name: "Divine Judgement",descT: "{0}% ATK dmg — {1}% while shielded.", vals: [300, 500], icon: "img:assets/icon/abilities/divine_judgement.png?v=2", mech: "shielded", fxPlay: true },
    sanctuary:     { cls: "paladin", lvl: 25, cd: 8, rec: 1.25, uses: 2, hate: 9, name: "Sanctuary",       descT: "Heal {0}% max HP, shield {1}%, reflect {2}% for 12s.", vals: [30, 20, 40], icon: "img:assets/icon/abilities/sanctuary.png?v=2", ally: true, fxPlay: true, fx: [{ t: "heal", v: 0 }, { t: "shield", v: 1 }, { t: "pbuff", type: "reflectPct", add: 2, sec: 12 }], logT: "cb.ab.sanctuary", logWho: "p" },
};

// balance.js: BAL.abilityOverrides — per-ability {cd/uses/rec/lvl/vals/descT/hate} merges.
// BAL.mech/BAL.petrify feed the mech-driven descT text so descriptions track the knobs.
const _BAL_ABOVR = (typeof BAL !== "undefined" && BAL.abilityOverrides) || {};
for (const _id in _BAL_ABOVR) {
    const _a = ABILITIES[_id];
    if (_a) Object.assign(_a, _BAL_ABOVR[_id]);
}
const _BAL_MECH = (typeof BAL !== "undefined" && BAL.mech) || {};
const _BAL_PET = (typeof BAL !== "undefined" && BAL.petrify) || {};
if (ABILITIES.execute) ABILITIES.execute.descT = "{0}% ATK dmg — {1}% if enemy HP is below " + (_BAL_MECH.executeBelow ?? 30) + "%.";
if (ABILITIES.petrify) ABILITIES.petrify.descT = "{0}% dmg. Builds petrify (" + (_BAL_PET.stacks ?? 5) + " stacks = petrified " + (_BAL_PET.sec ?? 4) + "s: no attacks, +" + (_BAL_PET.dmgTaken ?? 25) + "% dmg taken). Hits during petrify deal bonus damage.";
if (ABILITIES.thousand_cuts) ABILITIES.thousand_cuts.descT = (_BAL_MECH.cutsHits ?? 7) + " hits of {0}% ATK damage.";

const playerClassKey = () => (player && CLASSES[player.cls]) ? player.cls : "warrior";

const unlockedAbilities = () => {
    const out = [];
    for (const id in ABILITIES) {
        const a = ABILITIES[id];
        if (a.cls === playerClassKey() && player.lvl >= a.lvl) out.push({ id, ...a });
    }
    return out;
};

// Max 4 abilities can be slotted. Loadout is stored on player.abilityLoadout (persisted via saveData).
const MAX_ABILITY_SLOTS = 3;

// Charges: player.abilityCharges[id] (0..uses). Missing entry = full stock.
const abilityMaxUses = (id) => {
    const a = ABILITIES[id];
    if (!a) return 1;
    // OVERSTOCK (super): every ability gains +1 use
    const saBonus = ((typeof player !== "undefined" && player.equippedStats && player.equippedStats.saAbUse) > 0) ? 1 : 0;
    return (a.uses || 1) + saBonus;
};
const abilityCharges = (id) => {
    const ch = (player && player.abilityCharges) || {};
    const a = ABILITIES[id];
    if (!a) return 0;
    return Math.min(abilityMaxUses(id), Math.max(0, ch[id] ?? abilityMaxUses(id)));
};
// player.abilityCds[id] = timestamp when the next charge finishes regenerating
const abilityCdLeft = (id) => {
    const cds = (player && player.abilityCds) || {};
    return Math.max(0, ((cds[id] || 0) - combatNow()) / 1000);
};
// player.abilityRecs[id] = timestamp when this ability's recovery ends (per-ability lock)
const abilityRecLeft = (id) => {
    const recs = (player && player.abilityRecs) || {};
    return Math.max(0, ((recs[id] || 0) - combatNow()) / 1000);
};
// Ability balance knobs (balance.js: BAL.ability — eval-time snapshot like SUP_BAL_CFG)
const _BAL_ABILITY = (typeof BAL !== "undefined" && BAL.ability) || {};
// Effective cooldown after CDR affix (cap cdrCap% reduction; A.REC adds up to +25%)
const abilityEffectiveCd = (id) => {
    const a = ABILITIES[id];
    if (!a) return 0;
    const es = player.equippedStats || {};
    const cdr = Math.min((_BAL_ABILITY.cdrCap ?? 50), (es.cdr || 0) + (es.abUse || 0) * 5 + Math.min(25, es.abRegen || 0)); // legacy AB.USE counts as +5% CDR each
    return Math.max((_BAL_ABILITY.cdFloorSec ?? 0.5), (a.cd || 1) * (_BAL_ABILITY.cdMult ?? 1) * (1 - cdr / 100));
};
const abilityReady = (id) => abilityCharges(id) >= 1 && abilityRecLeft(id) <= 0;

// ===== Ability power: global nerf + per-class upgrade ranks =====
// All abilities are globally scaled to ~1/3 potency (ABILITY_NERF). Each class
// has a fixed pool of 10 ability points; each ability can be upgraded up to 5
// ranks (+20% of the nerfed value per rank), reaching ~70% of the original
// strength at max rank.
const ABILITY_NERF = _BAL_ABILITY.basePower ?? 0.35;
const ABILITY_MAX_RANK = _BAL_ABILITY.maxRank ?? 5;
const ABILITY_RANK_STEP = _BAL_ABILITY.rankStep ?? 0.2;
const ABILITY_AP_PER_CLASS = _BAL_ABILITY.apPerClass ?? 10;

const abilityClassRanks = () => {
    player.abilityRanks = player.abilityRanks || {};
    const cls = playerClassKey();
    player.abilityRanks[cls] = player.abilityRanks[cls] || {};
    return player.abilityRanks[cls];
};
const abilityRank = (id) => abilityClassRanks()[id] || 0;
const abilityApSpent = () => Object.values(abilityClassRanks()).reduce((s, r) => s + (r || 0), 0);
const abilityApLeft = () => Math.max(0, ABILITY_AP_PER_CLASS - abilityApSpent());
// Fraction of ORIGINAL ability strength: 0.35 at rank 0 -> 0.70 at rank 5
const abilityPower = (id) => ABILITY_NERF * (1 + ABILITY_RANK_STEP * abilityRank(id));
// Upgrade-only multiplier for UI display: 1.00 -> 2.00
const abilityUpgradeMult = (id) => 1 + ABILITY_RANK_STEP * abilityRank(id);
// Rank-aware description: descT placeholders {0},{1}... are filled with the
// ability's potency values scaled by the global nerf and current upgrade rank.
const abilityDescOf = (id) => {
    const a = ABILITIES[id];
    if (!a) return "";
    if (!a.descT) return a.desc || "";
    const ap = abilityPower(id);
    const fmt = (v) => {
        const s = Math.round(v * ap * 10) / 10;
        return String(s);
    };
    return a.descT.replace(/\{(\d+)\}/g, (_, i) => fmt(a.vals[+i]));
};
const abilityCanUpgrade = (id) => {
    const a = ABILITIES[id];
    return !!a && a.cls === playerClassKey() && player.lvl >= a.lvl &&
        abilityRank(id) < ABILITY_MAX_RANK && abilityApLeft() > 0;
};
const abilityUpgrade = (id) => {
    if (!abilityCanUpgrade(id)) { sfxDeny.play(); return false; }
    abilityClassRanks()[id] = abilityRank(id) + 1;
    sfxConfirm.play();
    saveData();
    return true;
};
// Respec: refund one rank (or all ranks for the class) back to the AP pool
const abilityDowngrade = (id) => {
    const ranks = abilityClassRanks();
    if (!(ranks[id] > 0)) { sfxDeny.play(); return false; }
    ranks[id]--;
    if (ranks[id] <= 0) delete ranks[id];
    sfxDecline.play();
    saveData();
    return true;
};
const abilityResetAll = () => {
    const ranks = abilityClassRanks();
    if (!Object.keys(ranks).length) { sfxDeny.play(); return false; }
    for (const k in ranks) delete ranks[k];
    sfxDecline.play();
    saveData();
    return true;
};
// Potency of the ability currently being cast (set in useAbility, read by abilityDamage)
let _abPower = 1;
// Auto-cast pacing: the last auto-fired cast time (cadence = BAL.auto.castMs)
let _autoCastAt = 0;
// Round-robin cursor: id of the ability the auto pilot cast most recently
let _autoCastLastId = null;
// Auto-explore: at a fixed cadence pick ONE ready ability at random and cast
// it — not "the instant anything readies", so the auto pilot paces itself
// like a player would. Ally-cast abilities go to whichever of
// player/supporter has the lower HP share.
const autoCast = (now) => {
    const _castMs = ((typeof BAL !== "undefined" && BAL.auto) || {}).castMs ?? 500;
    if (typeof autoExplore === "undefined" || !autoExplore.on || autoExplore.ability === false) return;
    if (!player.inCombat || enemyDead || playerDead) return;
    if (combatSpeed() <= 0) return; // battle speed 0 freezes combat time — don't burn charges
    if (now - _autoCastAt < _castMs * 0.9) return; // 0.9 tolerance: timer jitter must not skip a cycle
    const order = equippedAbilities();
    const ready = order.filter(a => abilityReady(a.id));
    if (!ready.length) return;
    // Rotate strictly left-to-right in bar order: the next cast is the first
    // ready ability AFTER the previously cast one — the same ability can
    // never fire twice in a row while any other is ready.
    let a = ready[0];
    const startIdx = order.findIndex(x => x.id === _autoCastLastId);
    if (startIdx >= 0) {
        for (let k = 1; k <= order.length; k++) {
            const cand = order[(startIdx + k) % order.length];
            if (ready.includes(cand)) { a = cand; break; }
        }
    }
    let tgt = "player";
    if (a.ally && supporterAlive()) {
        const s = supporterCurrent();
        const sPct = (s.stats.hp || 0) / Math.max(1, s.stats.hpMax || 1);
        const pPct = (player.stats.hp || 0) / Math.max(1, player.stats.hpMax || 1);
        if (sPct < pPct) tgt = "supporter";
    }
    useAbility(a.id, tgt);
    _autoCastAt = now;
    _autoCastLastId = a.id;
};
// Charge regen tick + ability bar UI refresh
setInterval(() => {
    if (!player) return;
    const now = combatNow();
    player.abilityCharges = player.abilityCharges || {};
    player.abilityCds = player.abilityCds || {};
    for (const a of equippedAbilities()) {
        const max = abilityMaxUses(a.id);
        const cur = player.abilityCharges[a.id] ?? max;
        if (cur > 0) continue; // only empty stock triggers the refill cooldown
        const nextAt = player.abilityCds[a.id] || 0;
        if (!nextAt) {
            player.abilityCds[a.id] = now + abilityEffectiveCd(a.id) * 1000;
        } else if (nextAt <= now) {
            player.abilityCharges[a.id] = max;
            delete player.abilityCds[a.id];
        }
    }
    updateAbilityBar();
}, (((typeof BAL !== "undefined" && BAL.tick) || {}).abilityMs ?? 200));
// Auto-cast rides its own timer so the cadence is exactly castMs — on the
// 200ms ability tick a 500ms gate quantizes up to 600ms
setInterval(() => autoCast(combatNow()), ((typeof BAL !== "undefined" && BAL.auto) || {}).castMs ?? 500);
const equippedAbilities = () => {
    const unlocked = unlockedAbilities();
    const picked = (player.abilityLoadout || []).filter(id => unlocked.some(a => a.id === id));
    for (const a of unlocked) {
        if (picked.length >= MAX_ABILITY_SLOTS) break;
        if (!picked.includes(a.id)) picked.push(a.id);
    }
    return unlocked.filter(a => picked.includes(a.id)).slice(0, MAX_ABILITY_SLOTS);
};

// ===== Buff / Debuff helpers =====
const buffMult = (list, type, dflt = 1) => {
    const now = combatNow();
    let m = dflt;
    (list || []).forEach(b => { if (b.type === type && b.expire > now) m *= b.mult; });
    return m;
};
const playerBuffMult = (type) => buffMult(player.combatBuffs, type);
const enemyDebuffMult = (type) => buffMult(enemy && enemy.combatDebuffs, type);
const buffAdd = (list, type) => {
    const now = combatNow();
    let s = 0;
    (list || []).forEach(b => { if (b.type === type && b.expire > now) s += b.add || 0; });
    return s;
};
const playerCritRate = () => {
    // DEADEYE (super): crit rate is fixed at 100%
    if ((player.equippedStats && player.equippedStats.saCritFull) > 0) return 100;
    return Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 100), player.stats.critRate + buffAdd(player.combatBuffs, "critRateAdd"));
};
// VAMP lifesteal: effective heal rate = vamp/div percent, capped at cap%
// (vamp 100 -> 5%, vamp 500 -> 25%, vamp 600+ still 25%; balance.js: vamp)
const vampLifestealPct = () => {
    const _v = vampCfg();
    return Math.min(Math.min(player.stats.vamp || 0, _v.statCap ?? 500) / (_v.div ?? 20), _v.cap ?? 25);
};

// (cooldown system removed — each ability is usable once per battle)

const spawnDamageNumber = (damage, crit, overcrit) => {
    const dmgContainer = document.querySelector("#dmg-container");
    if (!dmgContainer) return;
    const dmgNumber = document.createElement("p");
    // OVERCRIT: crits empowered by excess crit rate render purple instead of yellow
    dmgNumber.className = "dmg-numbers" + (crit ? (overcrit ? " crit ocrit" : " crit") : "");
    dmgNumber.innerHTML = nFormatter(damage);
    // Scatter horizontally so multi-hit fragments don't stack perfectly
    dmgNumber.style.left = "auto";
    dmgNumber.style.right = "auto";
    dmgNumber.style.width = "3em";
    dmgNumber.style.marginLeft = "-1.5em";
    dmgNumber.style.left = (30 + Math.random() * 40) + "%";
    dmgContainer.appendChild(dmgNumber);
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
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 1400);
};

// Hate pinned at 100 by the MAGNET super affix — every hate write routes here.
const hateWrite = (v) => ((player.equippedStats && player.equippedStats.saHateFix) > 0 ? 100 : v);

const spawnHealNumber = (amount) => {
    const host = document.querySelector("#playerPanel");
    if (!host || amount <= 0) return;
    let healContainer = host.querySelector("#heal-container");
    if (!healContainer) {
        healContainer = document.createElement("div");
        healContainer.id = "heal-container";
        healContainer.className = "heal-container";
        host.appendChild(healContainer);
    }
    const healNumber = document.createElement("p");
    healNumber.className = "dmg-numbers heal";
    healNumber.textContent = "+" + nFormatter(amount);
    healNumber.style.left = (30 + Math.random() * 40) + "%";
    healContainer.appendChild(healNumber);
    setTimeout(() => { if (healNumber.parentNode) healNumber.parentNode.removeChild(healNumber); }, 430);
};

// Petrify helpers: enemy.petrifyStacks builds while "petrifyLink" buff is active (balance.js: petrify)
const isEnemyPetrified = () => !!(enemy && enemy.petrifiedUntil && enemy.petrifiedUntil > combatNow());
const petrifyOnHit = () => {
    if (!enemy || enemyDead || isEnemyPetrified()) return;
    const linked = (player.combatBuffs || []).some(b => b.type === "petrifyLink" && b.expire > combatNow());
    if (!linked) return;
    const _pt = petrifyCfg();
    const _pmax = _pt.stacks ?? 5;
    enemy.petrifyStacks = Math.min(_pmax, (enemy.petrifyStacks || 0) + 1);
    if (enemy.petrifyStacks >= _pmax) {
        enemy.petrifyStacks = 0;
        enemy.petrifiedUntil = combatNow() + (_pt.sec ?? 4) * 1000;
        addCombatLog(tParams("cb.ab.petrified4s", { name: enemy.name }));
    }
};
const petrifyDamageMult = () => isEnemyPetrified() ? 1 + (petrifyCfg().dmgTaken ?? 25) / 100 : 1;

// ===== Unified player damage engine =====
// Single pipeline shared by normal attacks (playerAttack in combat.js) and
// ability nukes (abilityDamage below). Options:
//   mult     ATK multiplier (attack = 1, ability = vals[i]/100)
//   defScale enemy DEF scaling (<1 pierces armor, default 1)
//   ap       ability-power multiplier (normal attacks run with _abPower = 1)
//   normal   true  = full auto-attack package: normal-attack-only damage%
//                    (N.ATK/secretAtk), on-hit procs (OPENER, BURST, MOMENTUM,
//                    ADRENALINE, FURY compensation, TITAN'S WILL, BLOOD TITHE,
//                    attackInvuln, AFTERIMAGE chains, FLOURISH).
//            false = ability package (no normal-attack procs).
//   hitFx    enemy-sprite reaction: "attack" (shake/flash) or "ability" (burst)
// Returns { damage, crit, dodged }.
const dealPlayerDamage = ({ mult = 1, defScale = 1, ap = 1, normal = false, hitFx = normal ? "attack" : "ability", echo = false } = {}) => {
    const out = { damage: 0, crit: false, dodged: false };
    if (enemyDead || !enemy || !enemy.stats || enemy.stats.hp <= 0) return out;
    const penFactor = 1 - Math.min(procCapsCfg().pen ?? 90, (player.equippedStats && player.equippedStats.penPct) || 0) / 100;
    const defDebuff = enemyDebuffMult("defMult");
    let damage = player.stats.atk * mult * ap * (player.stats.atk / (player.stats.atk + enemy.stats.def * defScale * defDebuff * penFactor));
    // Randomizes the damage by 90% - 110%
    const _dr = dmgRollCfg();
    damage *= (_dr.min ?? 0.9) + Math.random() * (_dr.range ?? 0.2);
    // ATK%: equipment-only damage multiplier now (level-up ATK+ is baked into stats.atk)
    const atkPctTotal = ((player.equippedStats && player.equippedStats.atkPct) || 0);
    if (atkPctTotal > 0) damage = damage * (1 + atkPctTotal / 100);
    if (normal) {
        // Normal-attack-only damage: level-up N.ATK + equipment N.ATK + hidden secretAtk (total cap 200%)
        const _nAtkCap = procCapsCfg().nAtk ?? 200;
        const normAtkPct = Math.min(_nAtkCap,
            Math.min(_nAtkCap, (player.bonusStats && player.bonusStats.nAtk) || 0)
            + ((player.equippedStats && player.equippedStats.normAtkPct) || 0)
            + ((player.equippedStats && player.equippedStats.secretAtk) || 0));
        if (normAtkPct > 0) damage = damage * (1 + normAtkPct / 100);
    } else {
        // A.DMG: equipment bonus to ability damage only (total cap 40%)
        const abDmg = Math.min(procCapsCfg().abDmg ?? 40, (player.equippedStats && player.equippedStats.abDmg) || 0);
        if (abDmg > 0) damage = damage * (1 + abDmg / 100);
        // CANNON (super): attack speed is pinned at 0.1 — ability damage +50% as the tradeoff
        if ((player.equippedStats && player.equippedStats.saSlowPower) > 0) damage = Math.round(damage * 1.5);
    }
    // ALL IN: normal attacks miss 25% of the time — out.dodged reuses the
    // existing miss machinery (damage zeroed, no opener/hunter/petrify chains)
    const allInPct = (player.equippedStats && player.equippedStats.allIn) || 0;
    if (normal && allInPct > 0 && Math.random() < 0.25) out.dodged = true;
    // Critical hit
    if (!out.dodged && Math.floor(Math.random() * 100) < playerCritRate()) {
        out.crit = true;
        dmgtype = "crit damage";
        // OVERCRIT: raw crit rate above 100% converts X% of the excess into
        // bonus crit damage — the cap at playerCritRate() must not eat it
        const overcritPct = (player.equippedStats && player.equippedStats.overcrit) || 0;
        let critDmgEff = player.stats.critDmg;
        if (overcritPct > 0) {
            const rawRate = player.stats.critRate + buffAdd(player.combatBuffs, "critRateAdd");
            const excess = Math.max(0, rawRate - 100);
            if (excess > 0) {
                critDmgEff += excess * overcritPct / 100;
                out.overcrit = true;
            }
        }
        damage = damage * (1 + (critDmgEff / 100));
        // CRIT BLEED: critical hits apply a bleed — X% ATK per second for 10s.
        // Own slot, refreshes on re-crit (mirrors the poison affix handling)
        const critbleedPct = (player.equippedStats && player.equippedStats.critbleed) || 0;
        if (critbleedPct > 0 && enemy.stats.hp > 0) {
            const fresh = !enemy.critBleedDot || enemy.critBleedDot.ticks <= 0;
            enemy.critBleedDot = { dps: Math.max(1, Math.round(player.stats.atk * critbleedPct / 100)), ticks: 10 };
            if (fresh) spawnProcPop("bleed"); // pop once per application, not per refresh — high crit rate would spam otherwise
        }
    } else {
        dmgtype = "damage";
        // STEADY HAND: non-critical hits deal +X%
        const steadyPct = (player.equippedStats && player.equippedStats.steadyhand) || 0;
        if (!out.dodged && steadyPct > 0) damage = damage * (1 + steadyPct / 100);
    }
    damage = Math.round(damage);
    if (normal) objectValidation(false);
    const _sk = skillsCfg();
    if (normal && player.skills.includes("Remnant Razor")) {
        // +dmg% and attacks deal extra % of enemies' current health on hit
        const _rr = _sk.remnantRazor || {};
        damage = Math.round(damage * (1 + (_rr.dmg ?? 20) / 100)) + Math.round(((_rr.curHp ?? 2) * enemy.stats.hp) / 100);
    }
    if (normal && player.skills.includes("Titan's Will")) {
        // Attacks deal extra % of your maximum health on hit
        damage += Math.round((((_sk.titansWill || {}).hpMax ?? 6) * player.stats.hpMax) / 100);
    }
    // Passives shared by attacks and abilities
    if (player.skills.includes("Devastator")) damage = Math.round(damage * (1 + ((_sk.devastator || {}).dmg ?? 40) / 100)); // +dmg%, -base atk.spd
    // Glass Cannon: +dmg% dealt, -max HP (penalty baked into baseStats at creation)
    if (player.skills.includes("Glass Cannon")) damage = Math.round(damage * (1 + ((_sk.glassCannon || {}).dmg ?? 35) / 100));
    if (normal && !echo && player.skills.includes("Rampager")) {
        // Increase base attack after each hit. Stack resets after battle.
        const _rp = (_sk.rampager || {}).atk ?? 5;
        player.baseStats.atk += _rp;
        objectValidation(false);
        player.tempStats.atk += _rp;
        saveData();
    }
    // Blade Dance: +5% ATK.SPD per hit — also shortens ability recovery. Resets after battle.
    if (!echo && player.skills.includes("Blade Dance")) player.bladeDanceStacks = (player.bladeDanceStacks || 0) + 1;
    damage = Math.round(damage * playerBuffMult("atkMult"));
    const hpPctNow = (player.stats.hp / player.stats.hpMax) * 100;
    if (normal) {
        // Attacking builds player hate — HATE+ affix multiplies the gain
        if (!echo) player.hate = hateWrite((Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0))
            + (hateCfg().normalAtk ?? 1) * (1 + ((player.equippedStats && player.equippedStats.hateGain) || 0) / 100));
        renderPlayerHateChip();
        // HP-conditional damage affixes
        if (hpPctNow >= (procFxCfg().fullHpThreshold ?? 70) && ((player.equippedStats && player.equippedStats.fullHpDmg) || 0) > 0) {
            damage = Math.round(damage * (1 + player.equippedStats.fullHpDmg / 100));
        }
        if (hpPctNow <= 50 && ((player.equippedStats && player.equippedStats.lowHpDmg) || 0) > 0) {
            damage = Math.round(damage * (1 + player.equippedStats.lowHpDmg / 100));
        }
        // BLEEDER: bonus damage on normal attacks (HP cost applied after the hit lands)
        const bleederPct = (player.equippedStats && player.equippedStats.bleeder) || 0;
        if (bleederPct > 0) damage = Math.round(damage * (1 + bleederPct / 100));
        // CHARGE BRAKE (Weapon affix): attacks build charge — at 6 charges the
        // NEXT attack is empowered. The empowered hit consumes the flag here.
        const chargeBrakePct = (player.equippedStats && player.equippedStats.chargeBrake) || 0;
        if (!echo && chargeBrakePct > 0) {
            // a whiffed attack (ALLIN) must not consume the empowered hit —
            // the 6-charge payoff evaporating on a miss feels terrible
            if (player.chargeBrakeEmpowered && !out.dodged) {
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
    }
    // GRUDGE: bonus damage scaled by how much aggro the player holds
    // (normal + ability hits both; 0 while a supporter's Provoke is up)
    const _hateDmg = (player.equippedStats && player.equippedStats.hateDmg) || 0;
    if (_hateDmg > 0) damage = Math.round(damage * (1 + _hateDmg / 100 * (1 - supporterHateShare())));
    // RESONATE: the enemy's own enhancements feed your damage — +X% per mod,
    // boss rank, elite rank and warhorn pick (total capped).
    const _rsn = (player.equippedStats && player.equippedStats.resonate) || 0;
    if (_rsn > 0) {
        const _rCount = (Array.isArray(enemy.mods) ? enemy.mods.length : 0)
            + (enemy.isBoss ? 1 : 0)
            + (enemy.elite ? 1 : 0)
            + (typeof warhornTotal === "function" ? warhornTotal() : 0);
        if (_rCount > 0) damage = Math.round(damage * (1 + Math.min(_rCount * _rsn, procCapsCfg().resonate ?? 60) / 100));
    }
    // MUSCLE HEAD: all damage dealt +X% (the HP bonus lives in calculateStats,
    // the damage-taken penalty in enemyAttack)
    const _musclePct = (player.equippedStats && player.equippedStats.muscleHead) || 0;
    if (_musclePct > 0) damage = Math.round(damage * (1 + _musclePct / 100));
    // ALL IN: the damage bonus half of the miss gamble (normal attacks only)
    if (normal && allInPct > 0) damage = Math.round(damage * (1 + allInPct / 100));
    // DELVER: damage grows with dungeon depth — X% per floor, capped
    const delverPct = (player.equippedStats && player.equippedStats.delver) || 0;
    if (delverPct > 0 && typeof dungeon !== "undefined" && dungeon && dungeon.progress) {
        const _dlBonus = Math.min((procCapsCfg().delver ?? 100), (dungeon.progress.floor || 1) * delverPct);
        if (_dlBonus > 0) damage = Math.round(damage * (1 + _dlBonus / 100));
    }
    // SLAY (super): all damage dealt +33%
    if ((player.equippedStats && player.equippedStats.saDmgUp) > 0) damage = Math.round(damage * 1.33);
    // GREED (super): +0.01% damage per crystal held — hoarding itself becomes a build
    const _saGemPower = (player.equippedStats && player.equippedStats.saGemPower) > 0;
    if (_saGemPower && (player.crystals || 0) > 0) damage = Math.round(damage * (1 + player.crystals * 0.0001));
    // Enemies have no dodge/accuracy — player-side attacks always land.
    if (normal) {
        // Burst: each attack stacks (max = affix value, capped at 5); stacks burst into bonus fragment hits below
        if (!out.dodged && !echo) player.burstStacks = Math.min((player.burstStacks || 0) + 1, Math.min((player.equippedStats && player.equippedStats.burst) || 0, procCapsCfg().burstStacks ?? 5));
        // Adrenaline: below threshold HP deals bonus damage
        const _ad = _sk.adrenaline || {};
        if (player.skills.includes("Adrenaline") && hpPctNow < (_ad.thresh ?? 30)) damage = Math.round(damage * (1 + (_ad.dmg ?? 20) / 100));
    }
    // Passives: Executioner / Leech Lord / petrified bonus
    const _ex = _sk.executioner || {};
    if (player.skills.includes("Executioner") && enemy.stats.hp < enemy.stats.hpMax * (_ex.thresh ?? 66) / 100) damage = Math.round(damage * (1 + (_ex.dmg ?? 33) / 100));
    if (player.skills.includes("Leech Lord")) damage = Math.round(damage * (1 + ((_sk.leechLord || {}).dmg ?? 5) / 100));
    damage = Math.round(damage * petrifyDamageMult());
    if (normal) {
        // Momentum: consecutive hits build stacking damage
        const _mo = _sk.momentum || {};
        if (!out.dodged && player.skills.includes("Momentum")) {
            damage = Math.round(damage * (1 + Math.min(player.momentumStacks || 0, _mo.max ?? 20) * (_mo.dmg ?? 3) / 100));
            if (!echo) player.momentumStacks = Math.min((player.momentumStacks || 0) + 1, _mo.max ?? 20);
        }
        // OPENER: first connecting hit of the battle deals bonus damage
        const openerPct = (player.equippedStats && player.equippedStats.opener) || 0;
        if (player.openerReady && openerPct > 0) {
            damage = Math.round(damage * (1 + openerPct / 100));
        }
    }
    // HUNTER'S MARK: consecutive hits on the same enemy stack bonus damage
    const markPct = Math.min(player.hunterStacks || 0, procCapsCfg().hunterStacks ?? 20) * ((player.equippedStats && player.equippedStats.hunterMark) || 0);
    if (markPct > 0) damage = Math.round(damage * (1 + markPct / 100));
    // SURGE: the next attack after a heal deals bonus damage (5s window)
    if (!echo && player.surgeNext && player.surgeNext.expire > combatNow() && player.surgeNext.pct > 0) {
        damage = Math.round(damage * (1 + player.surgeNext.pct / 100));
        if (!out.dodged) player.surgeNext = null;
    }
    // FURY: battles start at 75% HP — deal bonus damage as compensation
    const fury75Pct = (player.equippedStats && player.equippedStats.fury75) || 0;
    if (fury75Pct > 0) damage = Math.round(damage * (1 + fury75Pct / 100));
    // VENGEANCE: bonus damage scales with missing HP (affix value = % bonus at 0 HP, cap 40%)
    const vengeancePct = Math.min(procCapsCfg().vengeance ?? 40, (player.equippedStats && player.equippedStats.vengeance) || 0);
    if (vengeancePct > 0 && player.stats.hpMax > 0) {
        damage = Math.round(damage * (1 + vengeancePct * (1 - player.stats.hp / player.stats.hpMax) / 100));
    }
    if (out.dodged) damage = 0;
    out.damage = damage;

    // Apply the damage
    enemy.stats.hp -= damage;
    if (!out.dodged) {
        if (normal) player.openerReady = false;
        player.hunterStacks = echo ? (player.hunterStacks || 0) : Math.min((player.hunterStacks || 0) + 1, procCapsCfg().hunterStacks ?? 20);
        if (!echo) petrifyOnHit();
    }
    // Blood Tithe: each attack costs % of your max HP (cannot drop below 1 HP)
    if (normal && !echo && damage > 0 && player.skills.includes("Blood Tithe")) {
        player.stats.hp = Math.max(1, player.stats.hp - Math.round(player.stats.hpMax * ((_sk.bloodTithe || {}).cost ?? 2) / 100));
    }
    // BLEEDER: each connecting attack costs 1% of max HP (cannot drop below 1 HP)
    if (normal && damage > 0 && ((player.equippedStats && player.equippedStats.bleeder) || 0) > 0) {
        if (!echo) player.stats.hp = Math.max(1, player.stats.hp - Math.round(player.stats.hpMax * 0.01));
    }
    // Leech Lord: each connecting attack restores % of max HP
    if (normal && !out.dodged && damage > 0 && player.skills.includes("Leech Lord")) {
        applyPlayerHeal(Math.round(player.stats.hpMax * ((_sk.leechLord || {}).heal ?? 5) / 100));
    }
    // SIPHON: heal for a % of the damage dealt
    const siphonPct = (player.equippedStats && player.equippedStats.siphon) || 0;
    if (!out.dodged && damage > 0 && siphonPct > 0) {
        applyPlayerHeal(Math.round(damage * siphonPct / 100));
    }
    // VAMP: lifesteal — heal for a % of all damage dealt (in addition to the on-kill heal)
    const vampLsPct = vampLifestealPct();
    if (!out.dodged && damage > 0 && vampLsPct > 0) {
        applyPlayerHeal(Math.round(damage * vampLsPct / 100));
    }
    // C.HEAL: critical hits restore a % of max HP
    const critHealPct = (player.equippedStats && player.equippedStats.critHeal) || 0;
    if (!out.dodged && out.crit && damage > 0 && critHealPct > 0) {
        applyPlayerHeal(Math.round(player.stats.hpMax * critHealPct / 100));
    }
    // Combat log
    if (out.dodged) {
        addCombatLog(tParams("cb.attackMisses", { name: player.name, target: enemy.name }));
    } else if (normal) {
        addCombatLog(tParams("cb.dealt", { name: player.name, dmg: tParams("cb.dmgTypeLabel", { dmg: nFormatter(damage), type: dmgtype === "crit damage" ? t("cb.dmgCrit") : t("cb.dmgNormal") }), target: enemy.name }));
    } else {
        addCombatLog(tParams("cb.ab.unleashed", { name: player.name, dmg: nFormatter(damage), target: enemy.name }));
    }
    // Phase: attacking grants brief invulnerability
    const invulnSec = normal && !echo ? Math.min((player.equippedStats && player.equippedStats.attackInvuln) || 0, invulnCfg().attackCap ?? 3) : 0;
    if (!out.dodged && invulnSec > 0) {
        player.invulnUntil = combatNow() + invulnSec * 1000;
    }
    // On-hit chain effects (normal attacks only)
    if (normal && !echo && !out.dodged) {
        // (skipped for echo hits — no chains off a duplicated hit)
        // Afterimage: chance per attack to strike again at bonus damage, can chain (max 10)
        // Chance/damage scale with the ability's upgrade rank (buff.pow = fraction of original)
        const afterimageBuff = (player.combatBuffs || []).find(b => b.type === "afterimage" && b.expire > combatNow());
        if (!enemyDead && afterimageBuff) {
            const pw = afterimageBuff.pow ?? 0.35;
            let chains = 0;
            while (chains < (procCapsCfg().afterimageMax ?? 10) && !enemyDead && Math.random() < 0.3 * pw) {
                chains++;
                const bonus = Math.max(1, Math.round(damage * 0.5 * pw));
                enemy.stats.hp -= bonus;
                spawnDamageNumber(bonus, false);
            }
            if (chains) addCombatLog(tParams("cb.afterimages", { name: player.name, n: chains, s: chains > 1 ? "s" : "" }));
        }
        // Burst: each stack explodes into a separate fragment hit (10% of damage each)
        const burstStacks = player.burstStacks || 0;
        if (burstStacks > 0 && enemy.stats.hp > 0) {
            let frags = 0;
            for (let i = 0; i < burstStacks && enemy.stats.hp > 0; i++) {
                const frag = Math.max(1, Math.round(damage * (procFxCfg().burstFrag ?? 10) / 100));
                enemy.stats.hp -= frag;
                spawnDamageNumber(frag, false);
                frags++;
            }
            if (frags) addCombatLog(tParams("cb.fragments", { name: player.name, n: frags, s: frags > 1 ? "s" : "" }));
        }
        // Flourish: chance for the attack to strike twice for full damage
        const flourishPct = (player.equippedStats && player.equippedStats.flourish) || 0;
        if (flourishPct > 0 && enemy.stats.hp > 0 && Math.random() * 100 < flourishPct) {
            const bonus = Math.max(1, damage);
            enemy.stats.hp -= bonus;
            spawnDamageNumber(bonus, out.crit, out.overcrit);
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
    }
    // ECHO: ability casts re-fire the whole ability for free (see
    // echoRecastAbility); normal attacks re-strike the damage instance only.
    // echo=true hits skip stack building, per-attack costs, proc chains and
    // the echo roll itself. On-damage heals (vamp/siphon/critHeal) and boss
    // thorns DO apply — they react to the hit.
    if (!echo && !_echoRecasting && !out.dodged && damage > 0 && enemy.stats.hp > 0) {
        const echoPct = (player.equippedStats && player.equippedStats.echo) || 0;
        if (echoPct > 0) {
            if (_castEchoCtx && !_castEchoCtx.rolled) {
                // Ability echo — exactly one roll per cast, taken at the first
                // landed damage instance and CONSUMED either way (multi-hit
                // abilities get no retries). On success the ability itself
                // fires again for free after a beat, full payload replayed.
                _castEchoCtx.rolled = true;
                if (Math.random() * 100 < echoPct) {
                    addCombatLog(tParams("cb.echo", { name: player.name }));
                    const rc = _castEchoCtx;
                    setTimeout(() => echoRecastAbility(rc.id, rc.target, rc.ap), 160);
                }
            } else if (!_castEchoCtx && Math.random() * 100 < echoPct) {
                // Normal-attack echo — the damage instance strikes again.
                addCombatLog(tParams("cb.echo", { name: player.name }));
                const echoTarget = enemy;
                const strikeEcho = () => {
                    if (!player.inCombat || enemyDead || !enemy || !enemy.stats || enemy.stats.hp <= 0 || enemy !== echoTarget) return;
                    if (combatSpeed() <= 0) {
                        setTimeout(strikeEcho, 100);
                        return;
                    }
                    dealPlayerDamage({ mult, defScale, ap, normal, hitFx, echo: true });
                };
                setTimeout(strikeEcho, 160);
            }
        }
    }
    hpValidation();
    playerLoadStats();
    enemyLoadStats();

    // Damage effect on the enemy sprite
    const enemySprite = document.querySelector("#enemy-sprite");
    if (enemySprite) {
        if (hitFx === "ability" && !out.dodged) {
            enemySprite.classList.remove("ability-hit");
            void enemySprite.offsetWidth;
            enemySprite.classList.add("ability-hit");
            setTimeout(() => enemySprite.classList.remove("ability-hit"), 450);
        } else if (hitFx === "attack") {
            restartCssAnim(enemySprite, "attack-hit");
        }
    }

    // Damage numbers — BARRAGE (super): every damage instance splits visually
    // into 5 hits (same total; first chunk carries the rounding remainder).
    if (!out.dodged) {
        if (((player.equippedStats && player.equippedStats.saSplitHit) > 0) && damage > 0) {
            const chunk = Math.max(1, Math.floor(damage / 5));
            for (let i = 0; i < 5; i++) {
                spawnDamageNumber(i === 0 ? damage - chunk * 4 : chunk, out.crit, out.overcrit);
            }
        } else {
            spawnDamageNumber(damage, out.crit, out.overcrit);
        }
    }
    return out;
};

// Direct nuke damage used by damage abilities — thin wrapper over the engine.
const abilityDamage = (mult, defScale = 1) => {
    return dealPlayerDamage({ mult, defScale, ap: _abPower, normal: false }).damage;
};

// Ability visual effects (GIF overlays on the enemy panel)
const ABILITY_FX = {
    holy_strike:       { sheet: "./assets/effects/holy_strike_gold.png", cols: 9, rows: 1, frames: 9, delay: 63, dx: 4, dy: -18 },
    thorns_nova:       { sheet: "./assets/effects/thorns_nova.png?v=2", cols: 5, rows: 3, frames: 15, delay: 56, dx: 0, dy: 0 },
    aegis_oath:        { sheet: "./assets/effects/aegis_oath.png?v=2", cols: 5, rows: 2, frames: 10, delay: 80, dx: 0, dy: 0 },
    judgment_counter:  { sheet: "./assets/effects/impact_orange.png", cols: 5, rows: 2, frames: 10, delay: 54, dx: 0, dy: 0 },
    divine_judgement:  { sheet: "./assets/effects/divine_judgement.png", cols: 14, rows: 1, frames: 14, delay: 50, dx: 0, dy: 0 },
    dragon_roar:       { sheet: "./assets/effects/dragon_roar.png", cols: 8, rows: 9, frames: 64, delay: 18, filter: "brightness(2.2) saturate(1.6)", zoom: 1.45, dx: 0, dy: 0 },
    sanctuary:         { sheet: "./assets/effects/sanctuary.png", cols: 8, rows: 12, frames: 96, delay: 17, filter: "brightness(2.2) saturate(1.6)", zoom: 1.33, dx: 0, dy: 0 },
    cleave:            { sheet: "./assets/effects/cleave.png", cols: 5, rows: 3, frames: 15, delay: 40, dx: 0, dy: 0 },
    execute:           { sheet: "./assets/effects/execute.png", cols: 5, rows: 5, frames: 25, delay: 40, dx: 0, dy: 0 },
    undying_oath:      { sheet: "./assets/effects/undying_oath.png", cols: 5, rows: 3, frames: 15, delay: 50, dx: 0, dy: 0 },
    temporal_snare:    { sheet: "./assets/effects/temporal_snare.png", cols: 5, rows: 7, frames: 35, delay: 40, dx: 0, dy: 0 },
    warcry:            { sheet: "./assets/effects/warcry.png?v=10", cols: 5, rows: 3, frames: 15, delay: 46, zoomAlly: 0.742,  dx: 0, dy: 0, dyRem: -0.15 },
    shield_wall:       { sheet: "./assets/effects/shield_wall.png", cols: 5, rows: 5, frames: 25, delay: 40, dx: 0, dy: 0 },
    s_slam:            { sheet: "./assets/effects/shield_slam.png?v=1", cols: 5, rows: 5, frames: 23, delay: 45, dx: 0, dy: 0 },
    s_bulwark:         { sheet: "./assets/effects/bulwark.png?v=1", cols: 5, rows: 4, frames: 17, delay: 55, zoomAlly: 0.9, ally: true, panel: "supporter", dx: 0, dy: 0 },
    s_provoke:         { sheet: "./assets/effects/provoke.png?v=1", cols: 5, rows: 3, frames: 10, delay: 55, dx: 0, dy: 0 },
};
// Per-ability sound overrides (fallback: generic sfxAbility)
const ABILITY_SFX = {
    holy_strike:       () => (typeof sfxHolyStrike !== "undefined" && sfxHolyStrike) || sfxAbility,
    thorns_nova:       () => (typeof sfxThornsNova !== "undefined" && sfxThornsNova) || sfxAbility,
    aegis_oath:        () => (typeof sfxAegisOath !== "undefined" && sfxAegisOath) || sfxAbility,
    judgment_counter:  () => (typeof sfxJudgmentCounter !== "undefined" && sfxJudgmentCounter) || sfxAbility,
    divine_judgement:  () => (typeof sfxDivineJudgement !== "undefined" && sfxDivineJudgement) || sfxAbility,
    sanctuary:         () => (typeof sfxSanctuary !== "undefined" && sfxSanctuary) || sfxAbility,
    cleave:            () => (typeof sfxCleave !== "undefined" && sfxCleave) || sfxAbility,
    execute:           () => (typeof sfxExecute !== "undefined" && sfxExecute) || sfxAbility,
    undying_oath:      () => (typeof sfxUndyingOath !== "undefined" && sfxUndyingOath) || sfxAbility,
    temporal_snare:    () => (typeof sfxTemporalSnare !== "undefined" && sfxTemporalSnare) || sfxAbility,
    warcry:            () => (typeof sfxWarcry !== "undefined" && sfxWarcry) || sfxAbility,
    shield_wall:       () => (typeof sfxShieldWall !== "undefined" && sfxShieldWall) || sfxAbility,
};
// Support-only abilities (no damage component) project onto the PLAYER panel —
// buffs and heals belong on the caster, not the enemy. Anything carrying a
// damage effect stays on the enemy even if it also heals/buffs (it is an attack).
const abilityFxIsSupport = (id) => {
    const a = ABILITIES[id];
    if (!a || !Array.isArray(a.fx) || !a.fx.length) return false;
    if (a.fx.some(f => f.t === "dmg")) return false;
    // a pure enemy-control kit (edebuff only) still belongs on the enemy
    return a.fx.some(f => f.t === "heal" || f.t === "shield" || f.t === "pbuff" || f.t === "hot");
};
const playAbilityFx = (id, target = "player") => {
    const fxDef = ABILITY_FX[id];
    if (!fxDef) return;
    const _support = abilityFxIsSupport(id) || fxDef.ally === true;
    // Support visuals follow the cast target — a shield wall cast on the
    // supporter blooms on the supporter's card, not the player's.
    const _allyPanel = fxDef.panel === "supporter"
        ? "#supporterPanel"
        : (target === "supporter" && typeof supporterAlive === "function" && supporterAlive())
            ? "#supporterPanel" : "#playerPanel";
    const wrap = _support
        ? (document.querySelector(_allyPanel) || document.querySelector("#playerPanel") || document.querySelector("#enemy-sprite-wrap") || document.querySelector("#enemyPanel"))
        : (document.querySelector("#enemy-sprite-wrap") || document.querySelector("#enemyPanel"));
    if (!wrap) return;
    const fx = document.createElement("div");
    fx.className = "ability-fx" + (_support ? " ability-fx-ally" : "");
    if (fxDef.dx || fxDef.dy || fxDef.dyRem || fxDef.dxRem) { const _off = (p, r) => p + "%" + (r ? (r < 0 ? " - " + (-r) + "rem" : " + " + r + "rem") : ""); fx.style.transform = "translate(calc(" + _off(fxDef.dx || 0, fxDef.dxRem) + "), calc(" + _off(fxDef.dy || 0, fxDef.dyRem) + "))"; }
    wrap.appendChild(fx);
    if (fxDef.sheet) {
        // Sprite-sheet animation: step background-position through the grid
        const sheet = document.createElement("div");
        sheet.className = "ability-fx-sheet";
        // Ally fx: the panel itself is the stage — modest fixed scale (enemy-panel
        // zoom values like sanctuary's 1.33 would overflow the shallow panel).
        const size = (Math.min(fx.clientWidth, fx.clientHeight) || 176) * (_support ? (fxDef.zoomAlly || 0.85) : (fxDef.zoom || 1.2));
        sheet.style.width = sheet.style.height = size + "px";
        sheet.style.backgroundImage = `url("${fxDef.sheet}")`;
        if (fxDef.filter) sheet.style.filter = fxDef.filter;
        if (fxDef.mask) { sheet.style.maskImage = fxDef.mask; sheet.style.webkitMaskImage = fxDef.mask; }
        sheet.style.backgroundSize = `${fxDef.cols * 100}% ${fxDef.rows * 100}%`;
        fx.appendChild(sheet);
        const delay = fxDef.delay || 80;
        let f = 0;
        const timer = setInterval(() => {
            if (!fx.isConnected) { clearInterval(timer); return; } // panel closed mid-animation
            f++;
            if (f >= fxDef.frames) { clearInterval(timer); fx.remove(); return; }
            const c = f % fxDef.cols, r = Math.floor(f / fxDef.cols);
            sheet.style.backgroundPosition = `${(c * 100 / (fxDef.cols - 1))}% ${fxDef.rows > 1 ? (r * 100 / (fxDef.rows - 1)) : 0}%`;
        }, delay);
        return;
    }
    fx.innerHTML = `<img src="${fxDef.src}" alt="">`;
    setTimeout(() => fx.remove(), fxDef.ms || 1600);
};

// ===== Ability effect engine (data-driven) =====
// Buff/debuff helpers shared by the fx interpreter and mech handlers.
const pushEnemyDebuff = (type, mult, sec) => {
    enemy.combatDebuffs = enemy.combatDebuffs || [];
    enemy.combatDebuffs.push({ type, mult, expire: combatNow() + Math.round(sec * 1000) });
};
const pushPlayerBuff = (type, mult, sec, add = 0, pow = 0) => {
    player.combatBuffs = player.combatBuffs || [];
    const entry = { type, mult, add, pow, expire: combatNow() + Math.round(sec * 1000) };
    player.combatBuffs.push(entry);
    return entry;
};
const healPlayerPct = (pct) => {
    const before = player.stats.hp;
    applyPlayerHeal(Math.round(player.stats.hpMax * pct / 100));
    const healed = player.stats.hp - before;
    if (healed > 0) {
        addCombatLog(tParams("cb.ab.recovers", { name: player.name, hp: nFormatter(healed) }));
    }
};

// Executes an ability's `fx` list. `ap` = ability power, `mScale` scales a
// buff/debuff multiplier's deviation from 1.0 by current potency.
// `target` routes ally-effects (heal/hot/shield/pbuff) — "supporter" needs a
// living supporter, otherwise effects fall back to the player.
const runAbilityFx = (a, ap, mScale, target = "player", abKey = null) => {
    const allySup = target === "supporter" && supporterAlive();
    const sup = allySup ? supporterCurrent() : null;
    for (const f of a.fx || []) {
        switch (f.t) {
            case "dmg":
                abilityDamage(a.vals[f.v] / 100, f.defScale);
                break;
            case "edebuff": {
                const mult = f.m != null ? mScale(f.m) : f.red != null ? mScale(1 - a.vals[f.red] / 100) : mScale(1 + a.vals[f.pct] / 100);
                pushEnemyDebuff(f.type, mult, f.sec);
                break;
            }
            case "pbuff": {
                let mult = 1;
                if (f.pct != null) mult = mScale(1 + a.vals[f.pct] / 100);
                else if (f.red != null) mult = mScale(1 - a.vals[f.red] / 100);
                else if (f.m != null) mult = mScale(f.m);
                // RALLY (super): War Cry's duration halves, but recasting while
                // a rally buff lives multiplies its power into the existing one
                // and extends it by the halved duration +1s instead of resetting
                if (abKey === "warcry" && !allySup && ((player.equippedStats && player.equippedStats.saWarcryRally) || 0) > 0) {
                    const sec = f.sec / 2;
                    const now = combatNow();
                    const existing = (player.combatBuffs || []).find(b => b.type === f.type && b.warcryRally && b.expire > now);
                    if (existing) {
                        existing.mult *= mult;
                        existing.expire += Math.round((sec + 1) * 1000);
                    } else {
                        pushPlayerBuff(f.type, mult, sec, f.add != null ? a.vals[f.add] * ap : 0, f.pow ? ap : 0).warcryRally = true;
                    }
                    break;
                }
                (allySup ? pushSupporterBuff : pushPlayerBuff)(f.type, mult, f.sec, f.add != null ? a.vals[f.add] * ap : 0, f.pow ? ap : 0);
                break;
            }
            case "dot":
                // DoT scales off PLAYER ATK (vals = % of ATK per tick) —
                // %-of-enemy-HP DoTs would melt HP-inflated bosses for free.
                enemy.dot = { dps: Math.round(player.stats.atk * a.vals[f.v] / 100 * ap), ticks: f.ticks };
                break;
            case "hot":
                // HoTは対象自身の最大HP基準(サポーター対象ならサポーターのhpMax)
                (sup || player).hot = { dps: Math.round((sup || player).stats.hpMax * a.vals[f.v] / 100 * ap), ticks: f.ticks };
                break;
            case "shield":
                if (allySup) sup.shield = Math.max(sup.shield || 0, Math.round(sup.stats.hpMax * a.vals[f.v] / 100 * ap));
                else player.shield = Math.max(player.shield || 0, Math.round(player.stats.hpMax * a.vals[f.v] / 100 * ap));
                break;
            case "heal":
                // DIVINITY (super): Holy Strike's healing is x1.5
                (allySup ? healSupporterPct : healPlayerPct)(a.vals[f.v] * ap * (abKey === "holy_strike" && ((player.equippedStats && player.equippedStats.saHolyStrike) || 0) > 0 ? 1.5 : 1));
                break;
        }
    }
};

// Mechs for abilities whose logic can't be expressed as fx entries.
const ABILITY_MECHS = {
    // Execute: bonus multiplier when enemy HP is below the threshold
    execute: (a) => {
        const mult = enemy.stats.hp / enemy.stats.hpMax < (_BAL_MECH.executeBelow ?? 30) / 100 ? a.vals[1] / 100 : a.vals[0] / 100;
        abilityDamage(mult, 1);
        if (mult > 3) addCombatLog(tParams("cb.ab.executes", { name: player.name, target: enemy.name }));
    },
    // Petrify: damage + build petrify stacks; 5 stacks = petrified 4s
    petrify: (a) => {
        abilityDamage(a.vals[0] / 100, 1);
        const _pmax = _BAL_PET.stacks ?? 5;
        enemy.petrifyStacks = Math.min(_pmax, (enemy.petrifyStacks || 0) + (_BAL_PET.castStacks ?? 2));
        pushPlayerBuff("petrifyLink", 1, _BAL_PET.linkSec ?? 15);
        if (enemy.petrifyStacks >= _pmax) {
            enemy.petrifyStacks = 0;
            enemy.petrifiedUntil = combatNow() + (_BAL_PET.sec ?? 4) * 1000;
            addCombatLog(tParams("cb.ab.petrified4s", { name: enemy.name }));
        } else {
            addCombatLog(tParams("cb.ab.petrifying", { name: enemy.name, n: enemy.petrifyStacks }));
        }
    },
    // Thousand Cuts: N hits of vals[0]% ATK each
    multi: (a) => {
        for (let i = 0; i < (_BAL_MECH.cutsHits ?? 7); i++) abilityDamage(a.vals[0] / 100, 1);
    },
    // Divine Judgement: empowered while shielded
    shielded: (a) => {
        const shielded = (player.shield || 0) > 0;
        abilityDamage((shielded ? a.vals[1] : a.vals[0]) / 100, 1);
        if (shielded) addCombatLog(tParams("cb.ab.aegisEmpowered", { name: player.name }));
    },
};

// ---- ECHO recast machinery ----
// Echo on an ABILITY cast re-fires the ability itself for free: full fx list,
// mech, sfx, visuals and log replay — only the charge/cooldown/hate costs are
// skipped. _castEchoCtx links a damage instance back to the cast that caused
// it (null during normal attacks). _echoRecasting suppresses echo rolls during
// a recast, making echo-of-echo structurally impossible.
let _castEchoCtx = null;
let _echoRecasting = false;
const echoRecastAbility = (id, target, ap) => {
    if (!player.inCombat || enemyDead || !enemy || !enemy.stats || enemy.stats.hp <= 0) return;
    if (combatSpeed() <= 0) {
        setTimeout(() => echoRecastAbility(id, target, ap), 100);
        return;
    }
    const a = ABILITIES[id];
    if (!a) return;
    _echoRecasting = true;
    _abPower = ap;
    try {
        const mScale = (m) => 1 + (m - 1) * ap;
        (ABILITY_SFX[id] ? ABILITY_SFX[id]() : sfxAbility).play();
        runAbilityFx(a, ap, mScale, target, id);
        if (a.mech) ABILITY_MECHS[a.mech](a, ap, mScale);
        if (a.fxPlay) playAbilityFx(id, target);
        if (a.logT) {
            addCombatLog(tParams(a.logT, {
                name: a.logWho === "e" ? enemy.name : player.name,
                s: nFormatter((target === "supporter" && supporterAlive()) ? ((supporterCurrent() || {}).shield || 0) : (player.shield || 0)),
            }));
        }
    } finally {
        _abPower = 1;
        _echoRecasting = false;
    }
    restartCssAnim(document.querySelector(`#ability-bar [data-ab="${id}"]`), "ability-cast");
    playerLoadStats();
};

const useAbility = (id, target = "player") => {
    const a = ABILITIES[id];
    if (!a || !player.inCombat || enemyDead) return;
    // Charge + per-ability recovery: consumes 1 charge, starts charge regen timer and swing lock
    if (!abilityReady(id)) { sfxDeny.play(); return; }
    player.abilityCharges = player.abilityCharges || {};
    player.abilityCds = player.abilityCds || {};
    player.abilityRecs = player.abilityRecs || {};
    const cur = player.abilityCharges[id] ?? abilityMaxUses(id);
    player.abilityCharges[id] = cur - 1;
    const nowMs = combatNow();
    // RECAST (affix): X% chance the charge is not consumed — no refill
    // cooldown starts on this cast (the per-ability swing lock still applies)
    const recastPct = (player.equippedStats && player.equippedStats.recast) || 0;
    const recastProc = recastPct > 0 && Math.random() * 100 < recastPct;
    if (recastProc) {
        player.abilityCharges[id] = cur;
        spawnProcPop("recast", "player");
        addCombatLog(tParams("cb.proc.recast", { name: player.name }));
    }
    // Stock empty -> start the full-refill cooldown
    if (!recastProc && cur - 1 <= 0 && (!player.abilityCds[id] || player.abilityCds[id] <= nowMs)) {
        player.abilityCds[id] = nowMs + abilityEffectiveCd(id) * 1000;
    }
    player.abilityRecs[id] = nowMs + (a.rec || 0.3) * 1000;
    // Ability potency for this cast: global nerf x upgrade rank (0.35 -> 0.70 of original)
    const ap = abilityPower(id);
    _abPower = ap;
    // Scales a buff/debuff multiplier's deviation from 1.0 by current potency
    const mScale = (m) => 1 + (m - 1) * ap;

    (ABILITY_SFX[id] ? ABILITY_SFX[id]() : sfxAbility).play();
    _castEchoCtx = { id, target, ap, rolled: false };
    try {
        runAbilityFx(a, ap, mScale, target, id);
        if (a.mech) ABILITY_MECHS[a.mech](a, ap, mScale);
    } finally {
        _castEchoCtx = null;
        _abPower = 1;
    }
    if (a.fxPlay) playAbilityFx(id, target);
    if (a.logT) {
        addCombatLog(tParams(a.logT, {
            name: a.logWho === "e" ? enemy.name : player.name,
            // ally対象でサポーターに盾が乗った場合はサポーター側の値を表示
            s: nFormatter((target === "supporter" && supporterAlive()) ? ((supporterCurrent() || {}).shield || 0) : (player.shield || 0)),
        }));
    }
    // Ability use generates player hate — HATE+ affix multiplies the gain
    player.hate = hateWrite((Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0))
        + (a.hate || 0) * (1 + ((player.equippedStats && player.equippedStats.hateGain) || 0) / 100));
    renderPlayerHateChip();
    _abPower = 1;
    updateAbilityBar();
    restartCssAnim(document.querySelector(`#ability-bar [data-ab="${id}"]`), "ability-cast");
    playerLoadStats();
};

// Per-second combat tick: dots, regen, ability cooldown UI
const combatSecondTick = () => {
    if (!player.inCombat) return;
    // Adrenaline: once per battle, dropping below threshold HP grants brief invulnerability
    const _adSec = invulnCfg().adrenalineSec ?? 6;
    if (player.skills.includes("Adrenaline") && !player.adrenalineUsed &&
        player.stats.hp > 0 && player.stats.hp < player.stats.hpMax * ((skillsCfg().adrenaline || {}).thresh ?? 30) / 100) {
        player.adrenalineUsed = true;
        player.invulnTrueUntil = combatNow() + _adSec * 1000;
        addCombatLog(tParams("cb.trueInvuln", { name: player.name, s: _adSec }));
    }
    if (enemy && enemy.dot && enemy.dot.ticks > 0 && enemy.stats.hp > 0) {
        enemy.stats.hp -= enemy.dot.dps;
        enemy.dot.ticks--;
        if (enemy.dot.ticks <= 0) delete enemy.dot;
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
    if (enemy && enemy.regenPerSec && enemy.stats.hp > 0 && enemy.stats.hp < enemy.stats.hpMax) {
        enemy.stats.hp = Math.min(enemy.stats.hpMax, enemy.stats.hp + enemy.regenPerSec);
        enemy.stats.hpPercent = Math.round((enemy.stats.hp / enemy.stats.hpMax) * 100);
        enemyLoadStats();
    }
    if (player.hot && player.hot.ticks > 0 && player.stats.hp > 0 && player.stats.hp < player.stats.hpMax) {
        applyPlayerHeal(Math.round(player.hot.dps));
        player.stats.hpPercent = Math.round((player.stats.hp / player.stats.hpMax) * 100);
        player.hot.ticks--;
        if (player.hot.ticks <= 0) delete player.hot;
        playerLoadStats();
    }
    // サポーターのHoT(ally対象のhot技で付与) — プレイヤー側と同じ口径
    // POISON (affix): own DoT slot — mirrors the ability dot handling above.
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
    // CRIT BLEED (affix): own DoT slot — mirrors the poison affix handling above.
    if (enemy && enemy.critBleedDot && enemy.critBleedDot.ticks > 0 && enemy.stats.hp > 0) {
        enemy.stats.hp -= enemy.critBleedDot.dps;
        enemy.critBleedDot.ticks--;
        if (enemy.critBleedDot.ticks <= 0) delete enemy.critBleedDot;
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
    // TRENCH (affix): every combat second the protection deepens — combat-scoped,
    // reset in startCombat, consumed in enemyAttack. Ticks are combat-time
    // (combatSecondTick only fires while the battle clock runs), so pause/freeze
    // correctly stalls the accumulation
    const _trenchPct = (player.equippedStats && player.equippedStats.trench) || 0;
    if (_trenchPct > 0 && !enemyDead && !playerDead) {
        const _trenchCap = ((typeof BAL !== "undefined" && BAL.procCaps) || {}).trench ?? 15;
        player.trenchCur = Math.min(_trenchCap, (player.trenchCur || 0) + _trenchPct);
    }
    // MOODY (affix): every 3s a coin flip — damage +X% or -(X/moodyDownDiv)% for 3s; the
    // downswing also drops damage taken by X/5% (compensation, user-confirmed).
    const _moodyPct = (player.equippedStats && player.equippedStats.moody) || 0;
    if (_moodyPct > 0 && combatSeconds > 0 && combatSeconds % 3 === 0) {
        if (Math.random() < 0.5) {
            pushPlayerBuff("atkMult", 1 + _moodyPct / 100, 3);
            spawnProcPop("moodyUp", "player");
            addCombatLog(tParams("cb.proc.moodyUp", { pct: Math.round(_moodyPct) }));
        } else {
            const _mCfg = ((typeof BAL !== "undefined" && BAL.procFx) || {});
            const _dDiv = _mCfg.moodyDownDiv ?? 4;
            pushPlayerBuff("atkMult", 1 - (_moodyPct / _dDiv) / 100, 3);
            pushPlayerBuff("damageTakenMult", 1 - (_moodyPct / (_mCfg.moodyTakenDiv ?? 5)) / 100, 3);
            spawnProcPop("moodyDown", "player");
            addCombatLog(tParams("cb.proc.moodyDown", { pct: Math.round(_moodyPct / _dDiv) }));
        }
    }
    // DECOY (affix): every X seconds (rolled 4-8) gain a charge that nullifies
    // one enemy hit. One charge max — re-grants while holding are skipped.
    const _decoyRaw = (player.equippedStats && player.equippedStats.decoy) || 0;
    const _decoySec = Math.max(2, Math.round(_decoyRaw));
    if (_decoyRaw > 0 && combatSeconds > 0 && combatSeconds % _decoySec === 0 && !player.decoyReady) {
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
    if (_s && _s.hot && _s.hot.ticks > 0 && !_s.dead && _s.stats.hp > 0 && _s.stats.hp < _s.stats.hpMax) {
        _s.stats.hp = Math.min(_s.stats.hpMax, _s.stats.hp + Math.round(_s.hot.dps));
        _s.hot.ticks--;
        if (_s.hot.ticks <= 0) delete _s.hot;
        refreshSupporterHp();
    }
    updateAbilityBar();
};

// Icon renderer: "ra-*" uses the icon font; "img:<path>" uses an image file
const abilityIconHtml = (icon) => icon && icon.startsWith("img:")
    ? `<img class="ability-icon-img" src="${icon.slice(4)}" alt="">`
    : `<i class="ra ${icon}"></i>`;

// ===== Ability bar UI =====
const renderAbilityBar = () => {
    const bar = document.querySelector("#ability-bar");
    if (!bar) return;
    const abs = equippedAbilities();
    if (!abs.length) { bar.innerHTML = ""; return; }
    bar.innerHTML = abs.map(a =>
        `<button class="ability-btn" data-ab="${a.id}" title="${a.name}: ${abilityDescOf(a.id)}">${abilityIconHtml(a.icon)}</button>`
    ).join("");
    // Loadout is managed from the dungeon header gear button only — never inside combat
    bar.querySelectorAll(".ability-btn").forEach(btn => {
        btn.onclick = () => requestAbilityCast(btn.dataset.ab);
    });
    updateAbilityBar();
};

// Loadout picker: choose up to MAX_ABILITY_SLOTS abilities from unlocked ones
const showLoadoutModal = () => {
    if (player.inCombat) { sfxDeny.play(); return; }
    const unlocked = unlockedAbilities();
    if (!unlocked.length) { sfxDeny.play(); return; }
    sfxOpen.play();
    // Pause exploration while the picker is open — same contract as other modals
    dungeon.status.exploring = false;
    const closeOverlay = () => { overlay.remove(); continueExploring(); };
    const current = (player.abilityLoadout || []).filter(id => unlocked.some(a => a.id === id));
    const overlay = document.createElement("div");
    overlay.className = "loadout-overlay";
    overlay.innerHTML = `
        <div class="loadout-panel">
            <h3>${t("loadout.title")} <span class="loadout-count" id="loadoutCount">${current.length}/${MAX_ABILITY_SLOTS}</span></h3>
            <p class="loadout-hint">${tParams("loadout.hint", { c: CLASSES[playerClassKey()].name, n: MAX_ABILITY_SLOTS })}</p>
            <div class="loadout-list">
                ${unlocked.map(a => `
                    <label class="loadout-item ${current.includes(a.id) ? "on" : ""}">
                        <input type="checkbox" value="${a.id}" ${current.includes(a.id) ? "checked" : ""}>
                        ${abilityIconHtml(a.icon)}
                        <span class="loadout-name">${a.name}</span>
                        <span class="loadout-desc">${abilityDescOf(a.id)}</span>
                        <span class="loadout-cd">x${a.uses} / ${a.cd}s</span>
                        <span class="loadout-lv">Lv.${a.lvl}</span>
                    </label>`).join("")}
            </div>
            <div class="upgrade-section">
                <div class="upgrade-head">
                    <span>${t("loadout.upgrade")}</span>
                    <span>
                        <button id="upgradeReset" class="upgrade-reset">${t("loadout.resetUp")}</button>
                        <span class="upgrade-ap" id="upgradeAp">AP ${abilityApLeft()}/${ABILITY_AP_PER_CLASS}</span>
                    </span>
                </div>
                <div id="upgradeList"></div>
                <div id="upgradeTable"></div>
            </div>
            <div class="preset-row">
                <span class="preset-label">${t("loadout.presets")}:</span>
                ${[0, 1, 2].map(i => `<button class="preset-btn" data-p="${i}">P${i + 1}</button>`).join("")}
                <button id="presetSave">${t("loadout.savePreset")}</button>
            </div>
            <div class="loadout-actions">
                <button id="loadoutCancel">${t("loadout.cancel")}</button>
                <button id="loadoutSave">${t("loadout.confirm")}</button>
            </div>
        </div>`;
    document.body.appendChild(overlay);
    const boxes = [...overlay.querySelectorAll("input[type=checkbox]")];
    const countEl = overlay.querySelector("#loadoutCount");
    const sync = () => {
        const n = boxes.filter(b => b.checked).length;
        countEl.textContent = `${n}/${MAX_ABILITY_SLOTS}`;
        boxes.forEach(b => {
            b.closest(".loadout-item").classList.toggle("on", b.checked);
            if (!b.checked && boxes.filter(x => x.checked).length >= MAX_ABILITY_SLOTS) b.disabled = true;
            else b.disabled = false;
        });
    };
    boxes.forEach(b => b.onchange = sync);
    sync();

    // Ability upgrade section: spend the class's fixed AP pool on rank-ups
    const upgradeListEl = overlay.querySelector("#upgradeList");
    const upgradeTableEl = overlay.querySelector("#upgradeTable");
    const upgradeApEl = overlay.querySelector("#upgradeAp");
    // Rank value table: rows = abilities, columns = ranks 0-5.
    // Cells show the ability's PRIMARY effect value (vals[0]) at that rank —
    // the same numbers that appear in the rank-aware description.
    const rankCellVal = (a, r) => {
        const p = ABILITY_NERF * (1 + ABILITY_RANK_STEP * r);
        const s = Math.round((a.vals[0] || 0) * p * 10) / 10;
        return String(s);
    };
    const renderUpgradeTable = () => {
        const ranks = [0, 1, 2, 3, 4, 5];
        upgradeTableEl.innerHTML = `
        <table class="upgrade-table">
            <thead><tr><th></th>${ranks.map(r => `<th class="${r === ABILITY_MAX_RANK ? "max" : ""}">+${r}</th>`).join("")}</tr></thead>
            <tbody>
            ${unlocked.map(a => {
                const cur = abilityRank(a.id);
                return `<tr>
                    <td class="up-name" title="${abilityDescOf(a.id)}">${a.name}</td>
                    ${ranks.map(r => {
                        const cls = r === cur ? "cur" : r < cur ? "past" : "";
                        return `<td class="${cls}">${rankCellVal(a, r)}</td>`;
                    }).join("")}
                </tr>`;
            }).join("")}
            </tbody>
        </table>
        <p class="upgrade-table-note">${t("loadout.upgradeNote")}</p>`;
    };
    const renderUpgrades = () => {
        upgradeListEl.innerHTML = unlocked.map(a => {
            const r = abilityRank(a.id);
            const pips = Array.from({ length: ABILITY_MAX_RANK }, (_, i) =>
                `<span class="upgrade-pip ${i < r ? "on" : ""}"></span>`).join("");
            const can = abilityCanUpgrade(a.id);
            return `<div class="upgrade-row">
                ${abilityIconHtml(a.icon)}
                <span class="upgrade-name">${a.name}</span>
                <span class="upgrade-pips">${pips}</span>
                <span class="upgrade-pct">${Math.round(abilityPower(a.id) * 100)}%</span>
                <button class="upgrade-buy upgrade-down" data-down="${a.id}" ${r > 0 ? "" : "disabled"}>−</button>
                <button class="upgrade-buy" data-up="${a.id}" ${can ? "" : "disabled"}>+</button>
            </div>`;
        }).join("");
        upgradeApEl.textContent = `AP ${abilityApLeft()}/${ABILITY_AP_PER_CLASS}`;
        upgradeListEl.querySelectorAll(".upgrade-buy[data-up]").forEach(btn => {
            btn.onclick = () => { if (abilityUpgrade(btn.dataset.up)) renderUpgrades(); };
        });
        upgradeListEl.querySelectorAll(".upgrade-buy[data-down]").forEach(btn => {
            btn.onclick = () => { if (abilityDowngrade(btn.dataset.down)) renderUpgrades(); };
        });
        renderUpgradeTable();
    };
    overlay.querySelector("#upgradeReset").onclick = () => { if (abilityResetAll()) renderUpgrades(); };
    renderUpgrades();

    // Loadout presets: 3 saved slots storing ability ids + equipped item uids
    // (reference type — items are moved, not duplicated). Legacy array format = abilities only.
    player.abilityPresets = player.abilityPresets || [null, null, null];
    while (player.abilityPresets.length < 3) player.abilityPresets.push(null);
    const presetAbilities = (p) => Array.isArray(p) ? p : (p && p.abilities) || [];
    const presetHasData = (p) => presetAbilities(p).length > 0 || (!!p && !Array.isArray(p) && (p.equip || []).length > 0);
    let activePreset = -1;
    const presetBtns = [...overlay.querySelectorAll(".preset-btn")];
    presetBtns.forEach((b, i) => {
        if (presetHasData(player.abilityPresets[i])) b.classList.add("filled");
        b.onclick = () => {
            const p = player.abilityPresets[i];
            if (!presetHasData(p)) { sfxDeny.play(); return; }
            const valid = new Set(unlocked.map(a => a.id));
            const ids = presetAbilities(p).filter(id => valid.has(id));
            boxes.forEach(bx => { bx.checked = ids.includes(bx.value); });
            sync();
            if (!Array.isArray(p) && p.equip && p.equip.length) {
                applyEquipPreset(p.equip);
            }
            activePreset = i;
            presetBtns.forEach((x, j) => x.classList.toggle("on", j === i));
            sfxConfirm.play();
        };
    });
    overlay.querySelector("#presetSave").onclick = () => {
        let target = activePreset;
        if (target < 0) {
            target = player.abilityPresets.findIndex(p => !presetHasData(p));
            if (target < 0) target = 0;
        }
        const equipUids = player.equipped.map(it => it.uid || (it.uid = genItemUid()));
        player.abilityPresets[target] = {
            abilities: boxes.filter(b => b.checked).map(b => b.value),
            equip: equipUids,
        };
        activePreset = target;
        presetBtns.forEach((x, j) => {
            x.classList.toggle("on", j === target);
            x.classList.toggle("filled", presetHasData(player.abilityPresets[j]));
        });
        saveData();
        sfxConfirm.play();
    };

    overlay.querySelector("#loadoutCancel").onclick = () => closeOverlay();
    overlay.querySelector("#loadoutSave").onclick = () => {
        const sel = boxes.filter(b => b.checked).map(b => b.value);
        if (sel.length > MAX_ABILITY_SLOTS) { sfxDeny.play(); return; }
        player.abilityLoadout = sel;
        saveData();
        closeOverlay();
        sfxConfirm.play();
        renderAbilityBar();
    };
    overlay.onclick = (e) => { if (e.target === overlay) closeOverlay(); };
};

const updateAbilityBar = () => {
    const bar = document.querySelector("#ability-bar");
    if (!bar) return;
    bar.querySelectorAll(".ability-btn[data-ab]").forEach(btn => {
        const id = btn.dataset.ab;
        const ch = abilityCharges(id);
        const ready = abilityReady(id);
        btn.classList.toggle("on-cd", !ready);
        btn.classList.remove("used");
        // Charge count badge (e.g. "x2")
        let cnt = btn.querySelector(".charges");
        if (!cnt) {
            cnt = document.createElement("span");
            cnt.className = "charges";
            btn.appendChild(cnt);
        }
        cnt.textContent = `x${Math.floor(ch)}`;
        cnt.style.opacity = ch >= 1 ? "1" : "0.55";
        // Overlay: recovery lock always; charge-regen countdown only when stock is empty
        const waitLeft = Math.max(abilityRecLeft(id), ch >= 1 ? 0 : abilityCdLeft(id));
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

// Called when a level-up unlocks new abilities
const checkAbilityUnlocks = (prevIds) => {
    for (const a of unlockedAbilities()) {
        if (!prevIds.includes(a.id)) {
            addDungeonLog(tParams("dgn.log.abilityNew", { name: a.name, desc: abilityDescOf(a.id) }));
        }
    }
};

// Enemy modifier display labels (ENEMY_MODS defined in enemy.js)
const enemyModLabel = (cls = "") => {
    if (!enemy || !enemy.mods || !enemy.mods.length) return "";
    const labels = enemy.mods.map(m => (typeof ENEMY_MODS !== "undefined" && ENEMY_MODS[m]) ? ENEMY_MODS[m].label : m);
    return ` <span class="enemy-mods${cls}">[${labels.join(" · ")}]</span>`;
};
