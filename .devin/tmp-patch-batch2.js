// Batch patch: durability affix + ally FX routing + balance adjustments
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

// ============ equipment.js — durability registration + balance band adjustments ============
patch("assets/js/equipment.js", (rep) => {
    // 1. durability row in AFFIXES (before the hidden secretAtk row)
    rep(`    // Hidden: +2% normal attack, never displayed anywhere
    { key: "secretAtk",   label: "",          min: 2,  max: 2,  w: 1, hidden: true },`,
`    // Durability: damage taken -X%, but the protection wears 2 points per hit
    // received until it reaches 0. Combat-scoped — re-rolls fresh each fight.
    { key: "durability",  label: "DURA",      min: 20, max: 60, w: 0.35 },
    // Hidden: +2% normal attack, never displayed anywhere
    { key: "secretAtk",   label: "",          min: 2,  max: 2,  w: 1, hidden: true },`);
    // 2. balance bands: decoy 2-6 -> 4-8 / chargeBrake 25-75 -> 100-200 / poison 1-3 -> 0.5-1.5
    rep(`    { key: "poison",      label: "POISON",    min: 1,  max: 3,  w: 0.35 },`,
`    { key: "poison",      label: "POISON",    min: 0.5, max: 1.5, w: 0.35 },`);
    rep(`    { key: "chargeBrake", label: "CHARGE",    min: 25, max: 75, w: 0.35, types: ["Weapon"] },`,
`    { key: "chargeBrake", label: "CHARGE",    min: 100, max: 200, w: 0.35, types: ["Weapon"] },`);
    rep(`    { key: "decoy",       label: "DECOY",     min: 2,  max: 6,  w: 0.35 },`,
`    { key: "decoy",       label: "DECOY",     min: 4,  max: 8,  w: 0.35 },`);
    // 3. SPECIAL set + labels + pct stats
    rep(`"echo", "resonate", "poison", "moody", "chargeBrake", "startDash", "decoy", "muscleHead"]);`,
`"echo", "resonate", "poison", "moody", "chargeBrake", "startDash", "decoy", "muscleHead", "durability"]);`);
    rep(`muscleHead: "MUSCLE", muscleHeadTaken: "FRAGILE",`,
`muscleHead: "MUSCLE", muscleHeadTaken: "FRAGILE", durability: "DURA",`);
    rep(`"poison", "moody", "chargeBrake", "startDash", "muscleHead", "muscleHeadTaken"]);`,
`"poison", "moody", "chargeBrake", "startDash", "muscleHead", "muscleHeadTaken", "durability"]);`);
    // decoy heirloom comment mentions 6s — band is now 4-8; the cap logic itself is generic (pick.max)
});

// ============ combat.js — durability mitigation + combat reset ============
patch("assets/js/combat.js", (rep) => {
    // mitigation chain: after the DECOY nullify, before shield absorb — a hit the
    // decoy takes zeroes the damage first, so the durability gate (damage > 0)
    // never spends protection on nullified hits. Shielded hits still wear it.
    rep(`        spawnProcPop("decoy", "player");
        addCombatLog(tParams("cb.proc.decoyBlock", { name: player.name }));
    }

    // Shield absorb`,
`        spawnProcPop("decoy", "player");
        addCombatLog(tParams("cb.proc.decoyBlock", { name: player.name }));
    }
    // DURABILITY (affix): damage taken -X%, wearing 2 points per hit received
    // until the protection is gone (dodged and decoyed hits never wear it).
    const _durCur = player.durabilityCur || 0;
    if (!sup && damage > 0 && _durCur > 0) {
        damage = Math.round(damage * (1 - Math.min(100, _durCur) / 100));
        player.durabilityCur = Math.max(0, _durCur - (((typeof BAL !== "undefined" && BAL.procFx) || {}).durabilityDecay ?? 2));
        if (player.durabilityCur <= 0) {
            spawnProcPop("worn", "player");
            addCombatLog(tParams("cb.proc.durabilityWorn", { name: player.name }));
        }
    }

    // Shield absorb`);
    // startCombat reset — durabilityCur re-rolls from the equipped value each fight
    rep(`    player.decoyReady = false;
    delete player.hot;`,
`    player.decoyReady = false;
    player.durabilityCur = (player.equippedStats && player.equippedStats.durability) || 0;
    delete player.hot;`);
});

// ============ main.js — durabilityCur is transient combat state ============
patch("assets/js/main.js", (rep) => {
    rep(`"chargeBrakeStacks", "chargeBrakeEmpowered", "decoyReady"];`,
`"chargeBrakeStacks", "chargeBrakeEmpowered", "decoyReady", "durabilityCur"];`);
});

// ============ balance.js — knobs for the values touched ============
patch("assets/js/balance.js", (rep) => {
    rep(`    procFx: { burstFrag: 10, thornAtkDiv: 10, poisonChance: 33 },`,
`    procFx: { burstFrag: 10, thornAtkDiv: 10, poisonChance: 33, durabilityDecay: 2, moodyDownDiv: 4, moodyTakenDiv: 5 },`);
});

// ============ classes.js — moody buff (downswing divisor 3 -> 4 via balance knob) + ally FX routing ============
patch("assets/js/classes.js", (rep) => {
    rep(`        } else {
            pushPlayerBuff("atkMult", 1 - (_moodyPct / 3) / 100, 3);
            pushPlayerBuff("damageTakenMult", 1 - (_moodyPct / 5) / 100, 3);
            spawnProcPop("moodyDown", "player");
            addCombatLog(tParams("cb.proc.moodyDown", { pct: Math.round(_moodyPct / 3) }));
        }`,
`        } else {
            const _mCfg = ((typeof BAL !== "undefined" && BAL.procFx) || {});
            const _dDiv = _mCfg.moodyDownDiv ?? 4;
            pushPlayerBuff("atkMult", 1 - (_moodyPct / _dDiv) / 100, 3);
            pushPlayerBuff("damageTakenMult", 1 - (_moodyPct / (_mCfg.moodyTakenDiv ?? 5)) / 100, 3);
            spawnProcPop("moodyDown", "player");
            addCombatLog(tParams("cb.proc.moodyDown", { pct: Math.round(_moodyPct / _dDiv) }));
        }`);
    // ally FX routing: support-only abilities (no dmg in fx list) render on the player panel
    rep(`const playAbilityFx = (id) => {
    const fxDef = ABILITY_FX[id];
    if (!fxDef) return;
    const wrap = document.querySelector("#enemy-sprite-wrap") || document.querySelector("#enemyPanel");
    if (!wrap) return;
    const fx = document.createElement("div");
    fx.className = "ability-fx";`,
`// Support-only abilities (no damage component) project onto the PLAYER panel —
// buffs and heals belong on the caster, not the enemy. Anything carrying a
// damage effect stays on the enemy even if it also heals/buffs (it is an attack).
const abilityFxIsSupport = (id) => {
    const a = ABILITIES[id];
    if (!a || !Array.isArray(a.fx) || !a.fx.length) return false;
    return !a.fx.some(f => f.t === "dmg");
};
const playAbilityFx = (id) => {
    const fxDef = ABILITY_FX[id];
    if (!fxDef) return;
    const _support = abilityFxIsSupport(id);
    const wrap = _support
        ? (document.querySelector("#playerPanel") || document.querySelector("#enemy-sprite-wrap") || document.querySelector("#enemyPanel"))
        : (document.querySelector("#enemy-sprite-wrap") || document.querySelector("#enemyPanel"));
    if (!wrap) return;
    const fx = document.createElement("div");
    fx.className = "ability-fx" + (_support ? " ability-fx-ally" : "");`);
});

// ============ i18n.js — durability strings ============
patch("assets/js/i18n.js", (rep) => {
    rep(`    "proc.revenge":         { en: "REVENGE!", ja: "リベンジ！" },`,
`    "proc.revenge":         { en: "REVENGE!", ja: "リベンジ！" },
    "proc.worn":            { en: "WORN OUT", ja: "磨耗した" },
    "cb.proc.durabilityWorn": { en: "{name}'s durability protection wears out!", ja: "{name}の耐久加護が磨り減った！" },`);
});

// ============ style.css — ally FX positioning + worn pop color ============
patch("assets/css/style.css", (rep) => {
    rep(`.proc-revenge   { color: #ff6e6e; }`,
`.proc-revenge   { color: #ff6e6e; }
.proc-worn      { color: #b8a88a; }

/* Ally ability FX: support effects project onto the player panel — centered
   and modest so the HP/exp bars stay readable (inset 0 keeps the effect
   inside the panel, sheet size derives from the panel height). */
.battle-info-panel { position: relative; }
.ability-fx-ally {
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
}`);
});

console.log("ALL PATCHED");
