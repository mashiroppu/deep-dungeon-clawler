// Patch equipment.js: 6 new special affixes + super affix system (generation side)
const fs = require("fs");
let s = fs.readFileSync("assets/js/equipment.js", "utf8");
const CRLF = s.includes("\r\n");
const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);
const rep = (a, b) => {
    a = nl(a); b = nl(b);
    if (!s.includes(a)) throw new Error("NOT FOUND: " + JSON.stringify(a.slice(0, 80)));
    s = s.split(a).join(b);
};

// ---- 1. AFFIXES entries (signature zone, before the hidden secretAtk entry) ----
rep(`    // Hidden: +2% normal attack, never displayed anywhere
    { key: "secretAtk",   label: "",          min: 2,  max: 2,  w: 1, hidden: true },
];`,
`    // Poison: attacks have a 33% chance to apply a poison DoT — X% of the
    // enemy's max HP per second for 5s (own slot, refreshes on re-proc).
    { key: "poison",      label: "POISON",    min: 1,  max: 3,  w: 0.35 },
    // Moody: every 3s a coin flip — damage +X% or -(X/3)% for 3s; on the
    // downswing damage taken also drops X/5%. The negative bands scale off
    // the single rolled value (5-15 = range/3, 3-9 = range/5).
    { key: "moody",       label: "MOODY",     min: 15, max: 45, w: 0.35 },
    // Charge Brake (Weapon only): attacks build charge — the attack after
    // the 6th charge is empowered by +X%.
    { key: "chargeBrake", label: "CHARGE",    min: 25, max: 75, w: 0.35, types: ["Weapon"] },
    // Start Dash: player and supporter attack speed +X% for the first 15s of combat.
    { key: "startDash",   label: "DASH",      min: 15, max: 45, w: 0.35 },
    // Decoy: every X seconds gain a decoy charge that nullifies one enemy hit.
    // Lower rolls are stronger — capped at max even on Heirlooms (mult would hurt).
    { key: "decoy",       label: "DECOY",     min: 2,  max: 6,  w: 0.35 },
    // Muscle Head: damage dealt and max HP +X%, but damage taken +(pair)%.
    { key: "muscleHead",  label: "MUSCLE",    min: 15, max: 45, w: 0.35, pair: { key: "muscleHeadTaken", label: "FRAGILE", min: 10, max: 30 } },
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
];
const SUPER_AFFIX_KEYS = new Set(SUPER_AFFIXES.map(a => a.key));
const SUPER_AFFIX_LABEL = Object.fromEntries(SUPER_AFFIXES.map(a => [a.key, a.label]));`);

// ---- 2. types restriction + decoy heirloom cap in rollAffixes ----
rep("        const pool = AFFIXES.filter(a => !usedAffix.has(a.key) && !(hasSpecial && SPECIAL_AFFIX_KEYS.has(a.key)));",
    "        const pool = AFFIXES.filter(a => !usedAffix.has(a.key) && !(hasSpecial && SPECIAL_AFFIX_KEYS.has(a.key)) && (!a.types || a.types.includes(equipment.type)));");
rep(`        // ECHO follows the recorded design cap (max 30%) even on Heirlooms
        if (pick.key === "echo") val = Math.min(pick.max, val);`,
`        // ECHO follows the recorded design cap (max 30%) even on Heirlooms
        if (pick.key === "echo") val = Math.min(pick.max, val);
        // DECOY: longer intervals are strictly worse — Heirloom mult must not inflate them
        if (pick.key === "decoy") val = Math.min(pick.max, val);`);

// ---- 3. super affix generation in createEquipment (after rollAffixes) ----
rep(`    // Affixes (Rare and above)
    rollAffixes(equipment);
    equipmentValue += equipment.affixes.reduce((sum, a) => sum + a.value + (a.pairValue || 0), 0) * (_vm.affix ?? 25);`,
`    // Affixes (Rare and above)
    rollAffixes(equipment);
    // Super affix: ultra-rare independent roll that does NOT consume a normal
    // affix slot. Any rarity can roll one; one per item at most.
    const _saChance = Number((gearStatsCfg() || {}).superAffixChance);
    if (Math.random() < (Number.isFinite(_saChance) ? _saChance : 0.005)) {
        const _sa = SUPER_AFFIXES[Math.floor(Math.random() * SUPER_AFFIXES.length)];
        equipment.affixes.push({ key: _sa.key, value: 1, super: true });
        equipment.stats.push({ [_sa.key]: 1 });
    }
    equipmentValue += equipment.affixes.reduce((sum, a) => sum + a.value + (a.pairValue || 0), 0) * (_vm.affix ?? 25);`);

// ---- 4. SPECIAL registration ----
rep('const SPECIAL_AFFIX_KEYS = new Set(["burst", "fullHpDmg", "lowHpDmg", "attackInvuln", "hpTradeDmg", "bloodOath", "opener", "siphon", "flourish", "hunterMark", "critHeal", "thornViper", "vampThorns", "healSurge", "warded75", "fury75", "rapidRegen", "vengeance", "bleeder", "hateGain", "hateDmg", "echo", "resonate"]);',
    'const SPECIAL_AFFIX_KEYS = new Set(["burst", "fullHpDmg", "lowHpDmg", "attackInvuln", "hpTradeDmg", "bloodOath", "opener", "siphon", "flourish", "hunterMark", "critHeal", "thornViper", "vampThorns", "healSurge", "warded75", "fury75", "rapidRegen", "vengeance", "bleeder", "hateGain", "hateDmg", "echo", "resonate", "poison", "moody", "chargeBrake", "startDash", "decoy", "muscleHead"]);');

// ---- 5. labels ----
rep('slow: "SLOW", echo: "ECHO", resonate: "RSON", guard: "GUARD", critGuard: "C.GRD", itemFind: "I.FIND" };',
    'slow: "SLOW", echo: "ECHO", resonate: "RSON", guard: "GUARD", critGuard: "C.GRD", itemFind: "I.FIND", poison: "POISON", moody: "MOODY", chargeBrake: "CHARGE", startDash: "DASH", decoy: "DECOY", muscleHead: "MUSCLE", muscleHeadTaken: "FRAGILE", saHealShare: "LIFELINK", saAbUse: "OVERSTOCK", saDmgUp: "SLAY", saDmgDown: "BULWARK", saSupRevenge: "REVENGE", saSplitHit: "BARRAGE", saSlowPower: "CANNON", saHpGuard: "FORTITUDE", saCleave: "CLEAVER", saHateFix: "MAGNET", saQuickFlee: "ESCAPE", saCritFull: "DEADEYE", saGemDrop: "FORTUNE", saGemPower: "GREED", saGemKill: "EXECUTOR", saSpdOver: "OVERDRIVE", saSanctuary: "HALO" };');

// ---- 6. PCT_STATS ----
rep('const PCT_STATS = new Set(["atkSpd", "vamp", "critRate", "critDmg", "hpPct", "atkPct", "defPct", "penPct", "thorns", "dodge", "acc", "goldFind", "expFind", "cdr", "abRegen", "abDmg", "fullHpDmg", "lowHpDmg", "hpTradeDmg", "hpRegen", "trialRegen", "bloodOath", "normAtkPct", "secretAtk", "opener", "siphon", "flourish", "hunterMark", "critHeal", "thornViper", "vampThorns", "healSurge", "warded75", "fury75", "rapidRegen", "vengeance", "bleeder", "hateGain", "hateDmg", "slow", "echo", "resonate", "guard", "critGuard", "itemFind"]);',
    'const PCT_STATS = new Set(["atkSpd", "vamp", "critRate", "critDmg", "hpPct", "atkPct", "defPct", "penPct", "thorns", "dodge", "acc", "goldFind", "expFind", "cdr", "abRegen", "abDmg", "fullHpDmg", "lowHpDmg", "hpTradeDmg", "hpRegen", "trialRegen", "bloodOath", "normAtkPct", "secretAtk", "opener", "siphon", "flourish", "hunterMark", "critHeal", "thornViper", "vampThorns", "healSurge", "warded75", "fury75", "rapidRegen", "vengeance", "bleeder", "hateGain", "hateDmg", "slow", "echo", "resonate", "guard", "critGuard", "itemFind", "poison", "moody", "chargeBrake", "startDash", "muscleHead", "muscleHeadTaken"]);');

// ---- 7. super display: label-only gold styling in formatStatLine ----
rep(`        const rx = /\\.0+$|(\\.[0-9]*[1-9])0+$/;
        const txt = PCT_STATS.has(key) ? val.toFixed(2).replace(rx, "$1") + "%" : String(val);
        return boosted ? \`<span class="gold-stat">\${label}+\${txt}</span>\` : \`\${label}+\${txt}\`;`,
`        if (SUPER_AFFIX_KEYS.has(key)) return \`<span class="super-stat">\${label}</span>\`;
        const rx = /\\.0+$|(\\.[0-9]*[1-9])0+$/;
        const txt = PCT_STATS.has(key) ? val.toFixed(2).replace(rx, "$1") + "%" : String(val);
        return boosted ? \`<span class="gold-stat">\${label}+\${txt}</span>\` : \`\${label}+\${txt}\`;`);

fs.writeFileSync("assets/js/equipment.js", s);
console.log("equipment.js patched");
