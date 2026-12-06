// ===== Difficulty Tiers (10 bands of 20 floors, floors 1-200; NG+ scales beyond) =====
// Columns: enemy HP / ATK.SPD / ATK / DEF bonuses vs NORMAL. Each band = one tier.
const DIFFICULTY_TIERS = [
    { key: "normal",     label: "NORMAL",     hp: 1.00, atkSpd: 1.00, atk: 1.00, def: 1.00, reward: 1.00, dropRoll: 3, critRate: 0,  critDmg: 1.00 },
    { key: "hard",       label: "HARD",       hp: 1.15, atkSpd: 1.10, atk: 1.05, def: 1.10, reward: 1.15, dropRoll: 3, critRate: 2,  critDmg: 1.05 },
    { key: "terror",     label: "TERROR",     hp: 1.25, atkSpd: 1.15, atk: 1.10, def: 1.15, reward: 1.30, dropRoll: 3, critRate: 4,  critDmg: 1.10 },
    { key: "abyss",      label: "ABYSS",      hp: 1.40, atkSpd: 1.20, atk: 1.25, def: 1.20, reward: 1.45, dropRoll: 3, critRate: 6,  critDmg: 1.15 },
    { key: "inferno",    label: "INFERNO",    hp: 1.50, atkSpd: 1.25, atk: 1.30, def: 1.25, reward: 1.60, dropRoll: 2, critRate: 8,  critDmg: 1.20 },
    { key: "eclipse",    label: "ECLIPSE",    hp: 1.60, atkSpd: 1.30, atk: 1.40, def: 1.30, reward: 1.75, dropRoll: 2, critRate: 10, critDmg: 1.25 },
    { key: "oblivion",   label: "OBLIVION",   hp: 1.80, atkSpd: 1.30, atk: 1.50, def: 1.35, reward: 1.90, dropRoll: 2, critRate: 12, critDmg: 1.30 },
    { key: "genesis",    label: "GENESIS",    hp: 2.00, atkSpd: 1.50, atk: 1.60, def: 1.40, reward: 2.05, dropRoll: 2, critRate: 14, critDmg: 1.35 },
    { key: "apocalypse", label: "APOCALYPSE", hp: 2.30, atkSpd: 1.60, atk: 1.80, def: 1.45, reward: 2.20, dropRoll: 2, critRate: 16, critDmg: 1.40 },
    { key: "omega",      label: "OMEGA",      hp: 2.60, atkSpd: 1.75, atk: 2.00, def: 1.50, reward: 2.40, dropRoll: 2, critRate: 20, critDmg: 1.50 },
];
// balance.js overrides: BAL.diffTiers.<tierKey> merges over the default row
const _BAL_DT = (typeof BAL !== "undefined" && BAL.diffTiers) || {};
for (const _d of DIFFICULTY_TIERS) {
    const _o = _BAL_DT[_d.key];
    if (_o) Object.assign(_d, _o);
}
const DIFFICULTY_MODES = Object.fromEntries(DIFFICULTY_TIERS.map(d => [d.key, d]));
// Tier index for a floor: floors 1-20 -> 0, 21-40 -> 1, ... 181-200 -> 9
const diffTierOfFloor = (floor) => Math.max(0, Math.min(DIFFICULTY_TIERS.length - 1, Math.floor((floor - 1) / 20)));
// First floor of each difficulty's band (NORMAL=1, HARD=21, ... OMEGA=181)
const diffStartFloor = (tier) => tier * 20 + 1;
// Tier label with NG+ suffix (NG+1 -> "OMEGA+", NG+2 -> "OMEGA+2", ...)
const diffTierLabel = (tier) => {
    const d = DIFFICULTY_TIERS[tier];
    if (!d) return "";
    const ng = (player && player.ngPlus) || 0;
    return d.label + (ng === 1 ? "+" : ng > 1 ? "+" + ng : "");
};
const diffKeyToTier = (key) => {
    const i = DIFFICULTY_TIERS.findIndex(d => d.key === key);
    return i >= 0 ? i : 0;
};
// Highest unlocked tier (sequential unlock). Derives from clearedTiers for
// saves from before maxDiffTier existed — dungeon may be unloaded on the
// title screen, so fall back to localStorage.
const maxDiffTier = () => {
    // Max of all unlock signals so older saves never lose progress:
    // explicit maxDiffTier, legacy difficulty keys, and clearedTiers bosses
    let m = typeof player.maxDiffTier === "number" ? player.maxDiffTier : 0;
    const legacy = { normal: 0, hard: 1, inferno: 4 };
    m = Math.max(m, legacy[player.difficulty] ?? 0);
    let cleared = (dungeon && dungeon.clearedTiers) || {};
    if (!Object.keys(cleared).length) {
        try { cleared = (JSON.parse(localStorage.getItem("dungeonData") || "null") || {}).clearedTiers || {}; } catch (e) {}
    }
    for (let i = DIFFICULTY_TIERS.length - 2; i >= 0; i--) {
        if (cleared[i]) { m = Math.max(m, Math.min(i + 1, DIFFICULTY_TIERS.length - 1)); break; }
    }
    return m;
};
const playerDiffTier = () => diffKeyToTier(player.difficulty);
const currentDifficulty = () => DIFFICULTY_TIERS[diffTierOfFloor(dungeon.progress.floor)] || DIFFICULTY_TIERS[0];
// Starting curse stage per difficulty tier: tiers 0-2 -> 0, 3-5 -> 1, 6-8 -> 2, 9 -> 3
const bandCurseStage = (tier) => tier >= 9 ? 3 : tier >= 6 ? 2 : tier >= 3 ? 1 : 0;
// enemyScaling baseline for a band: stage 0 = 1.0 (no curse), each stage +0.1
const bandCurseScaling = (tier) => 1 + 0.1 * bandCurseStage(tier);

// ===== Warhorn (敵強化): player-chosen enemy buffs traded for better loot =====
// Each pick advances one stat one stage (max 5 picks per stat). Every pick also
// adds +5% to all rewards (exp/gold/drop chance/gear quality).
const _BAL_WH = (typeof BAL !== "undefined" && BAL.warhorn) || {};
const WARHORN_MAX_PICKS = _BAL_WH.maxPicks ?? 5;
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
};
const warhornTotal = () => warhornPicks("hp") + warhornPicks("atk") + warhornPicks("def");
const warhornRewardMult = () => 1 + warhornTotal() * (_BAL_WH.rewardPerPick ?? 0.05);

// Enemy
let enemy = {
    name: null,
    type: null,
    lvl: null,
    stats: {
        hp: null,
        hpMax: null,
        atk: 0,
        def: 0,
        atkSpd: 0,
        vamp: 0,
        critRate: 0,
        critDmg: 0
    },
    image: {
        name: null,
        type: null,
        size: null
    },
    rewards: {
        exp: null,
        gold: null,
        drop: null
    }
};

const _BAL_MODS = (typeof BAL !== "undefined" && BAL.enemyMods) || {};
const ENEMY_MODS = {
    burning:      { label: "Burn",       desc: "Deals +3% of your max HP as bonus damage per hit." },
    frenzy:       { label: "Frenzy",      atkSpd: _BAL_MODS.frenzyAtkSpd ?? 1.35 },
    vampiric:     { label: "Vamp",       vamp: _BAL_MODS.vampiricVamp ?? 8 },
    regenerating: { label: "Regen",      regen: _BAL_MODS.regeneratingRegen ?? 0.01 },
    armored:      { label: "Armor",      def: _BAL_MODS.armoredDef ?? 1.6 },
    volatile:     { label: "Volt",       desc: "Explodes on death, dealing 8% of your max HP." },
};

// Enemy attack-speed ceiling (balance.js: misc.enemyAtkSpdCap)
const enemyAtkSpdCap = () => (((typeof BAL !== "undefined" && BAL.misc) || {}).enemyAtkSpdCap ?? 2.5);

// Enemy rank multipliers (balance.js: enemyRank.<rank>) — {} when balance.js
// is missing so each `??` falls back to the in-file default.
const enemyRankCfg = (rank) => ((typeof BAL !== "undefined" && BAL.enemyRank && BAL.enemyRank[rank]) || {});

const applyElite = () => {
    const _e = enemyRankCfg("elite");
    enemy.elite = true;
    enemy.named = true;
    enemy.name = "Elite " + enemy.name;
    enemy.stats.hpMax = Math.round(enemy.stats.hpMax * (_e.hp ?? 1.6));
    enemy.stats.atk = Math.round(enemy.stats.atk * (_e.atk ?? 1.4));
    enemy.stats.def = Math.round(enemy.stats.def * (_e.def ?? 1.4));
    enemy.stats.atkSpd = Math.min(enemyAtkSpdCap(), enemy.stats.atkSpd * (_e.atkSpd ?? 1.15));
    enemy.rewards.exp = Math.round(enemy.rewards.exp * (_e.reward ?? 2.2));
    enemy.rewards.gold = Math.round(enemy.rewards.gold * (_e.reward ?? 2.2));
    enemy.rewards.drop = true;
    enemy.stats.hp = enemy.stats.hpMax;
};

const applyEnemyModifiers = (condition) => {
    enemy.mods = [];
    enemy.combatDebuffs = [];
    const rollCount = condition === "chest" || condition === "door"
        ? 1 // Mimics get a single modifier — 2 was causing absurd combos (e.g. volatile mimic)
        : condition
        ? 2
        : (enemy.elite ? (Math.random() < 0.5 ? 2 : 1) : (Math.random() < 0.1 ? 1 : 0));
    const pool = Object.keys(ENEMY_MODS);
    for (let i = 0; i < rollCount; i++) {
        const key = pool[Math.floor(Math.random() * pool.length)];
        if (enemy.mods.includes(key)) continue;
        enemy.mods.push(key);
        const m = ENEMY_MODS[key];
        if (m.atkSpd) enemy.stats.atkSpd = Math.min(enemyAtkSpdCap(), enemy.stats.atkSpd * m.atkSpd);
        if (m.vamp) enemy.stats.vamp += m.vamp;
        if (m.def) enemy.stats.def = Math.round(enemy.stats.def * m.def);
        if (m.regen) enemy.regenPerSec = Math.max(1, Math.round(enemy.stats.hpMax * m.regen));
    }
};

// ===== Boss Phase System =====
// Bosses (guardians / monarchs) fight in HP phases. Crossing a threshold grants
// the boss a fixed set of phase effects and briefly staggers it.
const _BAL_BP = (typeof BAL !== "undefined" && BAL.bossPhases) || {};
const BOSS_PHASE_THRESHOLDS = {
    guardian: _BAL_BP.guardian || [0.66, 0.33],
    sboss:    _BAL_BP.sboss || [0.75, 0.5, 0.25],
};
const BOSS_PHASE_STAGGER = { guardian: (_BAL_BP.staggerMs || {}).guardian ?? 800, sboss: (_BAL_BP.staggerMs || {}).sboss ?? 1000 };

// Phase effect pool (~20 kinds). apply() mutates the enemy; checks in combat.js
// read the resulting fields (dr, dodge, thornsPct, noCrit, statusResist, ...).
const _BAL_EPH = () => ((typeof BAL !== "undefined" && BAL.enemyPhase) || {});
const ENEMY_PHASE_EFFECTS = {
    atk_surge:  { name: "ATK Surge",      apply: e => { e.stats.atk = Math.round(e.stats.atk * (_BAL_EPH().atkSurge ?? 1.25)); } },
    iron_hide:  { name: "Iron Hide",      apply: e => { e.stats.def = Math.round(e.stats.def * (_BAL_EPH().ironHide ?? 1.35)); } },
    swift:      { name: "Swiftness",      apply: e => { e.stats.atkSpd = Math.min(enemyAtkSpdCap(), e.stats.atkSpd * (_BAL_EPH().swift ?? 1.2)); } },
    keen:       { name: "Keen Sight",     apply: e => { e.stats.critRate = Math.min((_BAL_EPH().keenCap ?? 80), e.stats.critRate + (_BAL_EPH().keen ?? 15)); } },
    heavy_crit: { name: "Heavy Crits",    apply: e => { e.stats.critDmg = Math.round(e.stats.critDmg * (_BAL_EPH().heavyCrit ?? 1.4)); } },
    leech:      { name: "Leeching",       apply: e => { e.stats.vamp += (_BAL_EPH().leech ?? 6); } },
    bulwark:    { name: "Bulwark",        apply: e => { const add = Math.round(e.stats.hpMax * (_BAL_EPH().bulwark ?? 0.25)); e.stats.hpMax += add; e.stats.hp = Math.min(e.stats.hpMax, e.stats.hp + add); } },
    regen:      { name: "Regeneration",   apply: e => { e.regenPerSec = Math.max(e.regenPerSec || 0, Math.round(e.stats.hpMax * (_BAL_EPH().regenPct ?? 0.015))); } },
    enrage:     { name: "Enrage",         apply: e => { e.enragePhase = true; } },
    stone_skin: { name: "Stone Skin",     apply: e => { e.dr = (e.dr || 0) + (_BAL_EPH().stoneSkin ?? 12); } },
    reflect:    { name: "Retaliation",    apply: e => { e.thornsPct = (e.thornsPct || 0) + (_BAL_EPH().reflect ?? 8); } },
    dodge:      { name: "Phantom Step",   apply: e => { e.dodge = (e.dodge || 0) + (_BAL_EPH().phantom ?? 12); } },
    no_crit:    { name: "Nullify",        apply: e => { e.noCrit = true; } },
    heavy_five: { name: "Heavy Blows",    apply: e => { e.heavyEvery = (_BAL_EPH().heavyEvery ?? 5); } },
    double:     { name: "Twin Strikes",   apply: e => { e.doubleStrike = (_BAL_EPH().double ?? 0.15); } },
    momentum:   { name: "Momentum",       apply: e => { e.momentumRamp = true; } },
    empowered:  { name: "Empowerment",    apply: e => { e.empoweredNext = true; } },
    desperado:  { name: "Desperado",      apply: e => { e.desperado = true; } },
    ward:       { name: "Null Ward",      apply: e => { e.statusResist = true; } },
    second_wind:{ name: "Second Wind",    apply: e => { e.bossSecondWind = true; } },
};

// Fixed phase-effect table per boss. Index = phase transition (P1->P2 is [0]).
// Guardians get 2 entries, monarchs get 3.
const BOSS_PHASE_TABLE = {
    // ===== Guardians =====
    'Zaart, Dominator Goblin': [["atk_surge"], ["enrage"]],
    'Banshee, Skeleton Lord':      [["keen"], ["double"]],
    'Molten Spider':               [["leech"], ["heavy_five"]],
    'Cerberus Ptolemaios':         [["atk_surge"], ["double"]],
    'Hellhound Inferni':           [["swift"], ["enrage"]],
    'Berthelot, Undead King':  [["iron_hide"], ["reflect"]],
    'Slime King':                  [["bulwark"], ["regen"]],
    'Zodiac Cancer':               [["stone_skin"], ["ward"]],
    'Alfadriel, Light Titan':  [["keen"], ["empowered"]],
    'Tiamat, Dragon Knight':   [["atk_surge"], ["desperado"]],
    'Nameless King':        [["iron_hide"], ["second_wind"]],
    'Zodiac Aries':                [["swift"], ["dodge"]],
    'Llyrrad, Ant Queen':       [["momentum"], ["double"]],
    'Clockwork Spider':            [["dodge"], ["heavy_five"]],
    'Aragorn, Lethal Wolf':    [["leech"], ["enrage"]],
    // ===== Monarchs =====
    'Naizicher, Spider Dragon': [["swift"], ["momentum"], ["double"]],
    'Ulliot, Deathlord':        [["iron_hide"], ["regen"], ["reflect", "stone_skin"]],
    'Ifrit':                        [["atk_surge"], ["enrage"], ["heavy_five"]],
    'Shiva':                        [["keen"], ["dodge"], ["stone_skin"]],
    'Behemoth':                     [["bulwark"], ["iron_hide"], ["second_wind"]],
    'Blood Magic Feral':     [["leech"], ["desperado"], ["enrage"]],
    'Thanatos':                     [["no_crit"], ["reflect"], ["empowered"]],
    'Dark Angel Reaper':        [["swift"], ["dodge"], ["double"]],
    'Zalaras, Dragon Emperor':  [["atk_surge"], ["heavy_crit"], ["enrage", "heavy_five"]],
};
const BOSS_PHASE_DEFAULTS = {
    guardian: [["atk_surge"], ["enrage"]],
    sboss:    [["atk_surge"], ["swift"], ["enrage"]],
};

const gainEnemyPhaseEffect = (id) => {
    const eff = ENEMY_PHASE_EFFECTS[id];
    if (!eff || enemy.phaseEffects.includes(id)) return;
    enemy.phaseEffects.push(id);
    eff.apply(enemy);
    addCombatLog(tParams("cb.bossGain", { name: enemy.name, effect: eff.name }));
};

const checkEnemyPhase = () => {
    if (!enemy || !enemy.isBoss || enemyDead || enemy.stats.hp <= 0) return;
    let crossed = 0;
    for (const t of enemy.phaseThresholds) {
        if (enemy.stats.hp <= enemy.stats.hpMax * t) crossed++;
    }
    const newPhase = 1 + crossed;
    if (newPhase <= enemy.phase) return;
    enemy.phase = newPhase;
    enemy.staggerUntil = combatNow() + BOSS_PHASE_STAGGER[enemy.bossKind];
    const table = BOSS_PHASE_TABLE[enemy.name] || BOSS_PHASE_DEFAULTS[enemy.bossKind] || BOSS_PHASE_DEFAULTS.guardian;
    const effects = table[newPhase - 2] || [];
    addCombatLog(tParams("cb.bossPhase", { name: enemy.name, p: newPhase }));
    const sprite = document.querySelector("#enemy-sprite");
    if (sprite) {
        sprite.classList.remove("phase-flash");
        void sprite.offsetWidth;
        sprite.classList.add("phase-flash");
        setTimeout(() => sprite.classList.remove("phase-flash"), 900);
    }
    for (const id of effects) gainEnemyPhaseEffect(id);
};

const generateRandomEnemy = (condition) => {
    enemy.elite = false;
    enemy.named = false;
    enemy.stageBoss = false;
    enemy.guardFloor = 0;
    enemy.crystalDrop = false;
    enemy.challengeSkip = 0;
    enemy.mods = [];
    enemy.combatDebuffs = [];
    // Boss phase state
    enemy.isBoss = (condition === "guardian" || condition === "sboss");
    enemy.bossKind = enemy.isBoss ? condition : null;
    enemy.phase = 1;
    enemy.phaseEffects = [];
    enemy.phaseThresholds = enemy.isBoss ? BOSS_PHASE_THRESHOLDS[condition] : null;
    enemy.staggerUntil = 0;
    enemy.attackCount = 0;
    enemy.empoweredNext = false;
    enemy.momentumRamp = false;
    enemy.momentumSpd = 0;
    enemy.dr = 0;
    enemy.dodge = 0;
    enemy.bossAccBonus = 0;
    enemy.thornsPct = 0;
    enemy.noCrit = false;
    enemy.statusResist = false;
    enemy.bossSecondWind = false;
    enemy.bossSecondWindUsed = false;
    enemy.enragePhase = false;
    enemy.desperado = false;
    enemy.heavyEvery = 0;
    enemy.doubleStrike = 0;
    delete enemy.dot;
    delete enemy.regenPerSec;
    // List of possible enemy names
    const enemyNames = [
        // Goblin
        'Goblin', 'Goblin Rogue', 'Goblin Mage', 'Goblin Archer',
        // Wolf
        'Wolf', 'Black Wolf', 'Winter Wolf',
        // Slime
        'Slime', 'Angel Slime', 'Knight Slime', 'Crusader Slime',
        // Orc
        'Orc Swordsmaster', 'Orc Axe', 'Orc Archer', 'Orc Mage',
        // Spider
        'Spider', 'Red Spider', 'Green Spider',
        // Skeleton
        'Skeleton Archer', 'Skeleton Swordsmaster', 'Skeleton Knight', 'Skeleton Mage', 'Skeleton Pirate', 'Skeleton Samurai', 'Skeleton Warrior',
        // Bosses
        'Zaart, Dominator Goblin', 'Banshee, Skeleton Lord', 'Molten Spider', 'Cerberus Ptolemaios', 'Hellhound Inferni', 'Berthelot, Undead King', 'Slime King', 'Zodiac Cancer', 'Alfadriel, Light Titan', 'Tiamat, Dragon Knight', 'Nameless King', 'Zodiac Aries', 'Llyrrad, Ant Queen', 'Clockwork Spider', 'Aragorn, Lethal Wolf',
        // Monarch
        'Naizicher, Spider Dragon', 'Ulliot, Deathlord', 'Ifrit', 'Shiva', 'Behemoth', 'Blood Magic Feral', 'Thanatos', 'Dark Angel Reaper', 'Zalaras, Dragon Emperor'
    ];
    const enemyTypes = ['Offensive', 'Defensive', 'Balanced', 'Quick', 'Lethal'];
    let selectedEnemies = null;

    // Generate enemy type
    enemy.type = enemyTypes[Math.floor(Math.random() * enemyTypes.length)];

    // Calculate enemy level (balance.js: enemyGrowth overrides the settings formula)
    const _eg = ((typeof BAL !== "undefined" && BAL.enemyGrowth) || {});
    const _lvlPerFloor = _eg.lvlPerFloor ?? (dungeon.settings.enemyLvlGap || 5);
    const maxLvl = dungeon.progress.floor * _lvlPerFloor + ((_eg.lvlBase != null ? _eg.lvlBase + 1 : dungeon.settings.enemyBaseLvl) - 1);
    const minLvl = maxLvl - ((_eg.lvlSpread != null ? _eg.lvlSpread + 1 : dungeon.settings.enemyLvlGap) - 1);
    if (condition == "guardian") {
        enemy.lvl = minLvl;
    } else if (condition == "sboss") {
        enemy.lvl = maxLvl;
    } else {
        enemy.lvl = randomizeNum(minLvl, maxLvl);
    }

    // Generate proper enemy info
    switch (enemy.type) {
        case "Offensive":
            // Select name and apply stats for Offensive enemies
            if (condition == "guardian") {
                selectedEnemies = enemyNames.filter(name => [
                    'Zaart, Dominator Goblin', 'Banshee, Skeleton Lord', 'Molten Spider', 'Berthelot, Undead King'
                ].includes(name));
            } else if (condition == "sboss") {
                selectedEnemies = enemyNames.filter(name => [
                    'Behemoth', 'Zalaras, Dragon Emperor'
                ].includes(name));
            } else {
                selectedEnemies = enemyNames.filter(name => [
                    'Goblin Mage', 'Goblin Archer',
                    'Wolf', 'Black Wolf', 'Winter Wolf',
                    'Knight Slime',
                    'Orc Swordsmaster', 'Orc Axe', 'Orc Archer', 'Orc Mage',
                    'Red Spider',
                    'Skeleton Archer', 'Skeleton Swordsmaster', 'Skeleton Mage', 'Skeleton Pirate', 'Skeleton Samurai',
                ].includes(name));
            }
            enemy.name = selectedEnemies[Math.floor(Math.random() * selectedEnemies.length)];
            setEnemyStats(enemy.type, condition);
            break;
        case "Defensive":
            // Select name and apply stats for Defensive enemies
            if (condition == "guardian") {
                selectedEnemies = enemyNames.filter(name => [
                    'Slime King', 'Zodiac Cancer', 'Alfadriel, Light Titan'
                ].includes(name));
            } else if (condition == "sboss") {
                selectedEnemies = enemyNames.filter(name => [
                    'Ulliot, Deathlord',
                ].includes(name));
            } else {
                selectedEnemies = enemyNames.filter(name => [
                    'Angel Slime', 'Knight Slime', 'Crusader Slime',
                    'Green Spider',
                    'Skeleton Knight', 'Skeleton Warrior'
                ].includes(name));
            }
            enemy.name = selectedEnemies[Math.floor(Math.random() * selectedEnemies.length)];
            setEnemyStats(enemy.type, condition);
            break;
        case "Balanced":
            // Select name and apply stats for Balanced enemies
            if (condition == "guardian") {
                selectedEnemies = enemyNames.filter(name => [
                    'Tiamat, Dragon Knight', 'Nameless King', 'Zodiac Aries'
                ].includes(name));
            } else if (condition == "sboss") {
                selectedEnemies = enemyNames.filter(name => [
                    'Ifrit', 'Shiva', 'Thanatos'
                ].includes(name));
            } else {
                selectedEnemies = enemyNames.filter(name => [
                    'Goblin',
                    'Slime', 'Angel Slime', 'Knight Slime',
                    'Orc Swordsmaster', 'Orc Axe', 'Orc Archer', 'Orc Mage',
                    'Spider',
                    'Skeleton Knight', 'Skeleton Warrior'
                ].includes(name));
            }
            enemy.name = selectedEnemies[Math.floor(Math.random() * selectedEnemies.length)];
            setEnemyStats(enemy.type, condition);
            break;
        case "Quick":
            // Select name and apply stats for Quick enemies
            if (condition == "guardian") {
                selectedEnemies = enemyNames.filter(name => [
                    'Llyrrad, Ant Queen', 'Clockwork Spider'
                ].includes(name));
            } else if (condition == "sboss") {
                selectedEnemies = enemyNames.filter(name => [
                    'Dark Angel Reaper', 'Naizicher, Spider Dragon'
                ].includes(name));
            } else {
                selectedEnemies = enemyNames.filter(name => [
                    'Goblin', 'Goblin Rogue', 'Goblin Archer',
                    'Wolf', 'Black Wolf', 'Winter Wolf',
                    'Orc Swordsmaster',
                    'Spider', 'Red Spider', 'Green Spider',
                    'Skeleton Swordsmaster', 'Skeleton Pirate', 'Skeleton Samurai'
                ].includes(name));
            }
            enemy.name = selectedEnemies[Math.floor(Math.random() * selectedEnemies.length)];
            setEnemyStats(enemy.type, condition);
            break;
        case "Lethal":
            // Select name and apply stats for Lethal enemies
            if (condition == "guardian") {
                selectedEnemies = enemyNames.filter(name => [
                    'Aragorn, Lethal Wolf', 'Cerberus Ptolemaios', 'Hellhound Inferni'
                ].includes(name));
            } else if (condition == "sboss") {
                selectedEnemies = enemyNames.filter(name => [
                    'Blood Magic Feral'
                ].includes(name));
            } else {
                selectedEnemies = enemyNames.filter(name => [
                    'Goblin Rogue',
                    'Wolf', 'Black Wolf', 'Winter Wolf',
                    'Orc Swordsmaster', 'Orc Axe',
                    'Red Spider',
                    'Skeleton Swordsmaster', 'Skeleton Samurai'
                ].includes(name));
            }
            enemy.name = selectedEnemies[Math.floor(Math.random() * selectedEnemies.length)];
            setEnemyStats(enemy.type, condition);
            break;
    }
    if (condition == "chest") {
        enemy.name = "Mimic";
    } else if (condition == "door") {
        enemy.name = "Door Mimic";
    }
    if (condition == "guardian" || condition == "sboss") {
        enemy.named = true;
    }
    setEnemyImg();
    const _spawn = ((typeof BAL !== "undefined" && BAL.spawn) || {});
    if (!condition && Math.random() < (_spawn.elite ?? 0.12)) {
        applyElite();
    }
    // Rare crystal bearer: always drops bonus crystals on kill
    if (!condition && Math.random() < (_spawn.crystal ?? 0.04)) {
        enemy.crystalDrop = true;
        enemy.name = "Crystal " + enemy.name;
    }
    applyEnemyModifiers(condition);
    // Dynamic counters run LAST so elite/modifier multipliers are included
    applyDynamicCounters();
}

// Dynamic counters: solves enemy DEF/ATK so combat lands in the designed
// "MonHun-style" hit bands instead of binary one-shot/being-one-shot.
// Runs LAST in generateEnemy so every prior multiplier is already applied.
//
// Bands (share of the DEFENDER's max HP per hit):
//   player -> enemy : baseline realistic hit ~8% (+0.5%/tier) — crits, timed
//                     buffs, PEN and DEF-debuffs are the ~30% burst layer and
//                     are deliberately NOT baked into the DEF solve.
//   enemy -> player : baseline hit ~20% (+0.5%/tier, ÷√atkSpd normalised) vs
//                     a REFERENCE DEF (~5% of hpMax), so real DEF stays a live
//                     stat — tanks land below the band, squishy builds above.
//   enemy crits     : clamped to ~15-33% rate / ~150-213% dmg so a crit is the
//                     designed "big hit" (~38-61% max HP at reference DEF,
//                     higher on light builds), not every-hit death.
const applyDynamicCounters = () => {
    const p = (player && player.stats) || {};
    const e = enemy.stats || {};
    const eq = (player && player.equippedStats) || {};
    const bs = (player && player.bonusStats) || {};
    const bal = (typeof BAL !== "undefined" && BAL) || {};

    const tier = diffTierOfFloor(dungeon.progress.floor);
    // ---- Crit/regen clamps apply even when solves are skipped ----
    const crit = bal.enemyCrit || {};
    if (e.critRate != null) e.critRate = Math.min(e.critRate, (crit.rateBase ?? 15) + tier * (crit.ratePerTier ?? 2));
    if (e.critDmg != null) e.critDmg = Math.min(e.critDmg, (crit.dmgBase ?? 150) + tier * (crit.dmgPerTier ?? 7));
    // Dodge/accuracy tier clamps — dodge stays dodgeable (20-47%), accuracy
    // stays beatable (15-42%), both inside the 75% effective-dodge ceiling.
    const daCfg = bal.enemyDodgeAcc || {};
    const dCap = daCfg.dodgeCap || [20, 3], aCap = daCfg.accCap || [15, 3];
    e.dodge = Math.min(Math.max(0, e.dodge || 0), (dCap[0] ?? 20) + tier * (dCap[1] ?? 3));
    // Boss accuracy bonus rides on top of the cap so bosses pierce dodge-stacking
    const bossAcc = enemy.bossAccBonus || 0;
    e.acc = Math.min(Math.max(0, (e.acc || 0) - bossAcc), (aCap[0] ?? 15) + tier * (aCap[1] ?? 3)) + bossAcc;
    // regenPerSec lives on `enemy`, NOT enemy.stats — regen can otherwise
    // outpace the banded hit rate on long fights
    const regenCapPct = bal.enemyRegenCapPct ?? 0.02;
    enemy.regenPerSec = Math.min(enemy.regenPerSec || 0, Math.round((e.hpMax || 0) * regenCapPct));
    if (!e.hpMax || !e.atk || !p.atk || !p.hpMax) return;
    const P_TARGET = ((bal.playerHit || {}).base ?? 0.08) + tier * ((bal.playerHit || {}).perTier ?? 0.005);   // ~8% .. ~12.5%
    const E_TARGET = ((bal.enemyHit || {}).base ?? 0.20) + tier * ((bal.enemyHit || {}).perTier ?? 0.005);   // ~20% .. ~24.5%

    // ---- DEF side: keep the player's baseline hit inside the band ----
    // Baseline estimate = permanent damage modifiers only (equipment ATK% +
    // normal-attack%). Solve def from dmg = atk * (1+pct) * atk/(atk+def).
    const atkPct = (eq.atkPct || 0)
        + Math.min(200, (bs.nAtk || 0) + (eq.normAtkPct || 0) + (eq.secretAtk || 0));
    const pHit = p.atk * (1 + atkPct / 100);
    const pRatio = (pHit * (p.atk / (p.atk + (e.def || 0)))) / e.hpMax;
    const needDef = Math.round((p.atk * pHit) / (P_TARGET * e.hpMax) - p.atk);
    if (pRatio > P_TARGET * 1.3 && needDef > e.def) e.def = needDef;
    else if (pRatio < P_TARGET * 0.5 && needDef < e.def) e.def = Math.max(0, needDef);

    // ---- HP side: DEF=0 saturates the formula (hit can't exceed pHit), so
    // when the enemy's HP is so inflated that even a clean hit lands <4%,
    // shrink hpMax — bounded at 25% of generated value so a gross stat
    // mismatch shortens the fight but never hands out a free kill.
    // Kill rewards scale down with the HP cut.
    if (pHit / e.hpMax < P_TARGET * 0.5) {
        const solved = Math.round(pHit / P_TARGET);
        const newMax = Math.max(Math.round(e.hpMax * 0.25), solved);
        if (newMax < e.hpMax) {
            const ratio = newMax / e.hpMax;
            e.hpMax = newMax;
            e.hp = newMax;
            if (enemy.rewards) {
                enemy.rewards.exp = Math.round(enemy.rewards.exp * ratio);
                enemy.rewards.gold = Math.round(enemy.rewards.gold * ratio);
            }
        }
    }
    // Re-clamp regen against the (possibly shrunk) final hpMax
    enemy.regenPerSec = Math.min(enemy.regenPerSec || 0, Math.round((e.hpMax || 0) * regenCapPct));

    // ---- ATK side: solve vs a REFERENCE defense, not the player's real DEF.
    // Stacking DEF then genuinely reduces incoming hits (tanks drop below the
    // band, glass builds sit above it) instead of the solver neutralising it.
    // defRef = 5% of hpMax approximates a typical build's DEF; a naked build
    // (~0 DEF) tops out around ~20-25% per hit (never a one-shot), while a
    // heavy tank (~0.5×hpMax DEF) drops to ~5-8%.
    const defRef = p.hpMax * (bal.defRefPct ?? 0.05);
    // atkSpd normalisation: solve the per-hit target ÷ √atkSpd so slow
    // enemies hit hard and fast enemies chip — real DPS stays within ~2x
    // instead of the ~7x spread the raw atkSpd range (0.35-2.5/s) would give.
    const spdF = 1 / Math.sqrt(Math.max(0.5, Math.min(2, e.atkSpd || 1)));
    const eTarget = E_TARGET * spdF;
    const eRatio = (e.atk * (e.atk / (e.atk + defRef))) / p.hpMax;
    if (eRatio > eTarget * 1.3 || eRatio < eTarget * 0.65) {
        const dmgNeed = p.hpMax * eTarget;
        const atkNeed = (dmgNeed + Math.sqrt(dmgNeed * dmgNeed + 4 * dmgNeed * defRef)) / 2;
        e.atk = Math.max(1, Math.round(atkNeed));
    }

};

// Set a randomly generated stat for the enemy
const setEnemyStats = (type, condition) => {
    if (type == "Offensive") {
        enemy.stats = {
            hp: 0,
            hpMax: randomizeNum(300, 370),
            atk: randomizeNum(70, 100),
            def: randomizeNum(20, 50),
            atkSpd: randomizeDecimal(0.2, 0.4),
            vamp: 0,
            critRate: randomizeDecimal(1, 4),
            critDmg: randomizeDecimal(6.5, 7.5)
        };
    } else if (type == "Defensive") {
        enemy.stats = {
            hp: 0,
            hpMax: randomizeNum(400, 500),
            atk: randomizeNum(40, 70),
            def: randomizeNum(40, 70),
            atkSpd: randomizeDecimal(0.1, 0.3),
            vamp: 0,
            critRate: 0,
            critDmg: 0
        };
    } else if (type == "Balanced") {
        enemy.stats = {
            hp: 0,
            hpMax: randomizeNum(320, 420),
            atk: randomizeNum(50, 80),
            def: randomizeNum(30, 60),
            atkSpd: randomizeDecimal(0.15, 0.35),
            vamp: 0,
            critRate: randomizeDecimal(0.5, 1.5),
            critDmg: randomizeDecimal(1, 3)
        };
    } else if (type == "Quick") {
        enemy.stats = {
            hp: 0,
            hpMax: randomizeNum(300, 370),
            atk: randomizeNum(50, 80),
            def: randomizeNum(30, 60),
            atkSpd: randomizeDecimal(0.35, 0.45),
            vamp: 0,
            critRate: randomizeDecimal(1, 4),
            critDmg: randomizeDecimal(3, 6)
        };
    } else if (type == "Lethal") {
        enemy.stats = {
            hp: 0,
            hpMax: randomizeNum(300, 370),
            atk: randomizeNum(70, 100),
            def: randomizeNum(20, 50),
            atkSpd: randomizeDecimal(0.15, 0.35),
            vamp: 0,
            critRate: randomizeDecimal(4, 8),
            critDmg: randomizeDecimal(6, 9)
        };
    }

    // Dodge/accuracy by archetype: Quick-types evade, Lethal-types pierce
    // evasion. Bounded by the tier clamps in applyDynamicCounters.
    const _daCfg = ((typeof BAL !== "undefined" && BAL.enemyDodgeAcc) || {});
    const dodgeAcc = _daCfg[type] || [0, 0];
    const daSpread = _daCfg.spread ?? 4;
    enemy.stats.dodge = randomizeDecimal(dodgeAcc[0] || 0, (dodgeAcc[0] || 0) + daSpread);
    enemy.stats.acc = randomizeDecimal(dodgeAcc[1] || 0, (dodgeAcc[1] || 0) + daSpread);

    // Global enemy stat buff: bulkier/meaner across the board.
    // Reward calc below divides ENEMY_STAT_BUFF back out so kill payouts
    // stay at the pre-buff economy.
    const ENEMY_STAT_BUFF = ((typeof BAL !== "undefined" && BAL.enemyStatBuff) || {});
    for (const k of ["hpMax", "atk", "def"]) {
        enemy.stats[k] = Math.round(enemy.stats[k] * (ENEMY_STAT_BUFF[k] ?? { hpMax: 1.7, atk: 1.25, def: 2.0 }[k]));
    }

    if (dungeon.enemyMultipliers == undefined) {
        dungeon.enemyMultipliers = {
            hp: 1.4,
            atk: 1,
            def: 1,
            atkSpd: 1,
            vamp: 1,
            critRate: 1,
            critDmg: 1
        }
    }
    // One-time migration: global enemy HP buff (+40%) for saves created before it
    if (!dungeon.enemyHpBuffed && dungeon.enemyMultipliers.hp === 1) {
        dungeon.enemyMultipliers.hp = 1.4;
        dungeon.enemyHpBuffed = true;
    }

    // Apply stat scaling for enemies each level (balance.js: enemyGrowth)
    const _eg = ((typeof BAL !== "undefined" && BAL.enemyGrowth) || {});
    const _sd = (_eg.scalingDiv) || {};
    for (const stat in enemy.stats) {
        if (["hpMax", "atk", "def"].includes(stat)) {
            enemy.stats[stat] += Math.round(enemy.stats[stat] * ((dungeon.settings.enemyScaling - 1) * enemy.lvl));
        } else if (["atkSpd"].includes(stat)) {
            enemy.stats[stat] = _eg.atkSpdBase ?? 0.4;
            enemy.stats[stat] += enemy.stats[stat] * (((dungeon.settings.enemyScaling - 1) / (_sd.atkSpd ?? 4)) * enemy.lvl);
        } else if (["critRate"].includes(stat)) {
            enemy.stats[stat] += enemy.stats[stat] * (((dungeon.settings.enemyScaling - 1) / (_sd.critRate ?? 4)) * enemy.lvl);
        } else if (["critDmg"].includes(stat)) {
            enemy.stats[stat] = _eg.critDmgBase ?? 50;
            enemy.stats[stat] += enemy.stats[stat] * (((dungeon.settings.enemyScaling - 1) / (_sd.critDmg ?? 4)) * enemy.lvl);
        }
    }

    // Stat multiplier for floor guardians
    if (condition == "guardian") {
        const _g = enemyRankCfg("guardian");
        enemy.stats.hpMax = enemy.stats.hpMax * (_g.hp ?? 1.5);
        enemy.stats.atk = enemy.stats.atk * (_g.atk ?? 1.3);
        enemy.stats.def = enemy.stats.def * (_g.def ?? 1.3);
        enemy.stats.critRate = enemy.stats.critRate * (_g.critRate ?? 1.1);
        enemy.stats.critDmg = enemy.stats.critDmg * (_g.critDmg ?? 1.2);
        // Bosses see through dodge-stacking so evasion builds can't facetank them
        const _bAcc = ((typeof BAL !== "undefined" && BAL.enemyDodgeAcc && BAL.enemyDodgeAcc.bossAccBonus) || {});
        enemy.stats.acc = (enemy.stats.acc || 0) + (_bAcc.guardian ?? 8);
        enemy.bossAccBonus = (_bAcc.guardian ?? 8);
    }

    // Stat multiplier for monarchs
    if (condition == "sboss") {
        const _s = enemyRankCfg("sboss");
        enemy.stats.hpMax = enemy.stats.hpMax * (_s.hp ?? 6);
        enemy.stats.atk = enemy.stats.atk * (_s.atk ?? 2);
        enemy.stats.def = enemy.stats.def * (_s.def ?? 2);
        enemy.stats.critRate = enemy.stats.critRate * (_s.critRate ?? 1.1);
        enemy.stats.critDmg = enemy.stats.critDmg * (_s.critDmg ?? 1.3);
        const _bAcc2 = ((typeof BAL !== "undefined" && BAL.enemyDodgeAcc && BAL.enemyDodgeAcc.bossAccBonus) || {});
        enemy.stats.acc = (enemy.stats.acc || 0) + (_bAcc2.sboss ?? 12);
        enemy.bossAccBonus = (_bAcc2.sboss ?? 12);
    }

    // Apply stat multipliers for every stat
    const _rk = ((typeof BAL !== "undefined" && BAL.enemyRank) || {});
    let floorMultiplier = (dungeon.progress.floor / (_rk.floorDiv ?? 3));
    if (floorMultiplier < 1) {
        floorMultiplier = 1;
    }
    enemy.stats.hpMax = Math.round((enemy.stats.hpMax * floorMultiplier) * dungeon.enemyMultipliers.hp);
    enemy.stats.atk = Math.round(enemy.stats.atk * dungeon.enemyMultipliers.atk);
    enemy.stats.def = Math.round(enemy.stats.def * dungeon.enemyMultipliers.def);
    enemy.stats.atkSpd = enemy.stats.atkSpd * dungeon.enemyMultipliers.atkSpd;
    enemy.stats.vamp = enemy.stats.vamp * dungeon.enemyMultipliers.vamp;
    enemy.stats.critRate = enemy.stats.critRate * dungeon.enemyMultipliers.critRate;
    enemy.stats.critDmg = enemy.stats.critDmg * dungeon.enemyMultipliers.critDmg;

    // Scale with player level so monsters keep pace with gear/level growth
    const lvlGap = (player && player.lvl ? player.lvl : 1) - enemy.lvl;
    if (lvlGap > 0) {
        const _lg = _rk.lvlGap || {};
        const pressure = Math.min((_lg.cap ?? 3), 1 + lvlGap * (_lg.perLvl ?? 0.07));
        enemy.stats.hpMax = Math.round(enemy.stats.hpMax * pressure);
        enemy.stats.atk = Math.round(enemy.stats.atk * pressure);
        enemy.stats.def = Math.round(enemy.stats.def * pressure);
        enemy.stats.critRate = Math.min((_lg.critRateCap ?? 50), enemy.stats.critRate + lvlGap);
        enemy.stats.critDmg = Math.min((_lg.critDmgCap ?? 300), enemy.stats.critDmg + lvlGap * (_lg.critDmgPerLvl ?? 2));
    }

    // Difficulty mode scaling
    const diff = currentDifficulty();
    enemy.stats.hpMax = Math.round(enemy.stats.hpMax * diff.hp);
    enemy.stats.atk = Math.round(enemy.stats.atk * diff.atk);
    enemy.stats.def = Math.round(enemy.stats.def * diff.def);
    enemy.stats.atkSpd = Math.min(enemyAtkSpdCap(), enemy.stats.atkSpd * diff.atkSpd);
    enemy.stats.critRate = Math.min(80, enemy.stats.critRate + diff.critRate);
    enemy.stats.critDmg = Math.round(enemy.stats.critDmg * diff.critDmg);

    // NG+ cycle scaling: each cleared OMEGA run strengthens enemies (+30% stats, +15% rewards per cycle)
    const ngPlus = (player && player.ngPlus) || 0;
    const _ng = _rk.ngPlus || {};
    if (ngPlus > 0) {
        const ngStat = 1 + (_ng.stat ?? 0.3) * ngPlus;
        enemy.stats.hpMax = Math.round(enemy.stats.hpMax * ngStat);
        enemy.stats.atk = Math.round(enemy.stats.atk * ngStat);
        enemy.stats.def = Math.round(enemy.stats.def * ngStat);
    }
    const ngReward = 1 + (_ng.reward ?? 0.15) * ngPlus;

    // Calculate exp and gold that the monster gives
    const expYield = [];

    for (const stat in enemy.stats) {
        let statExp;
        if (["hpMax", "atk", "def"].includes(stat)) {
            // Strip the global stat buff so rewards aren't inflated by it
            const v = enemy.stats[stat] / (ENEMY_STAT_BUFF[stat] || 1);
            statExp = v + v * 0.5;
        } else if (["atkSpd", "critRate", "critDmg", "dodge", "acc"].includes(stat)) {
            statExp = enemy.stats[stat] + enemy.stats[stat] * 2;
        } else if (["vamp", "hp"].includes(stat)) {
            statExp = enemy.stats[stat] + enemy.stats[stat] * 1;
        }
        expYield.push(statExp);
    }

    const _eco = ((typeof BAL !== "undefined" && BAL.economy) || {});
    let expCalculation = (expYield.reduce((acc, cur) => acc + cur, 0)) / (_eco.expDiv ?? 20);
    const whMult = warhornRewardMult();
    enemy.rewards.exp = Math.round((expCalculation + expCalculation * (enemy.lvl * (_eco.lvlBonus ?? 0.1))) * diff.reward * ngReward * whMult);
    const _expCap = _eco.expCap ?? 1000000;
    if (enemy.rewards.exp > _expCap) {
        enemy.rewards.exp = _expCap * randomizeDecimal(0.9, 1.1);
    }
    enemy.rewards.gold = Math.round((enemy.rewards.exp * randomizeDecimal(0.9, 1.1)) * (_eco.goldMult ?? 1.5) * diff.reward * ngReward * whMult);
    // Drop chance: base 1/dropRoll plus +5% per warhorn pick (capped at 100%)
    enemy.rewards.drop = Math.random() * 100 < Math.min(100, 100 / diff.dropRoll + warhornTotal() * 5);

    // Warhorn: chosen enemy stat buffs — applied AFTER rewards so they don't
    // inflate the exp yield computed from enemy.stats above
    const whHp = warhornPct("hp"), whAtk = warhornPct("atk"), whDef = warhornPct("def");
    if (whHp) enemy.stats.hpMax = Math.round(enemy.stats.hpMax * (1 + whHp / 100));
    if (whAtk) enemy.stats.atk = Math.round(enemy.stats.atk * (1 + whAtk / 100));
    if (whDef) enemy.stats.def = Math.round(enemy.stats.def * (1 + whDef / 100));

    enemy.stats.hp = enemy.stats.hpMax;
    enemy.stats.hpPercent = 100;

    // Caps attack speed (balance.js: misc.enemyAtkSpdCap)
    if (enemy.stats.atkSpd > enemyAtkSpdCap()) {
        enemy.stats.atkSpd = enemyAtkSpdCap();
    }
}

const setEnemyImg = () => {
    // Apply monster image
    enemy.image.type = '.png';
    switch (enemy.name) {
        // Goblins
        case 'Goblin':
            enemy.image.name = 'goblin';
            enemy.image.size = '50%';
            break;
        case 'Goblin Rogue':
            enemy.image.name = 'goblin_rogue';
            enemy.image.size = '50%';
            break;
        case 'Goblin Archer':
            enemy.image.name = 'goblin_archer';
            enemy.image.size = '50%';
            break;
        case 'Goblin Mage':
            enemy.image.name = 'goblin_mage';
            enemy.image.size = '50%';
            break;

        // Wolf
        case 'Wolf':
            enemy.image.name = 'wolf';
            enemy.image.size = '50%';
            break;
        case 'Black Wolf':
            enemy.image.name = 'wolf_black';
            enemy.image.size = '50%';
            break;
        case 'Winter Wolf':
            enemy.image.name = 'wolf_winter';
            enemy.image.size = '50%';
            break;

        // Slime
        case 'Slime':
            enemy.image.name = 'slime';
            enemy.image.size = '50%';
            break;
        case 'Angel Slime':
            enemy.image.name = 'slime_angel';
            enemy.image.size = '50%';
            break;
        case 'Knight Slime':
            enemy.image.name = 'slime_knight';
            enemy.image.size = '50%';
            break;
        case 'Crusader Slime':
            enemy.image.name = 'slime_crusader';
            enemy.image.size = '50%';
            break;

        // Orc
        case 'Orc Swordsmaster':
            enemy.image.name = 'orc_swordsmaster';
            enemy.image.size = '50%';
            break;
        case 'Orc Axe':
            enemy.image.name = 'orc_axe';
            enemy.image.size = '50%';
            break;
        case 'Orc Archer':
            enemy.image.name = 'orc_archer';
            enemy.image.size = '50%';
            break;
        case 'Orc Mage':
            enemy.image.name = 'orc_mage';
            enemy.image.size = '50%';
            break;

        // Spider
        case 'Spider':
            enemy.image.name = 'spider';
            enemy.image.size = '50%';
            break;
        case 'Red Spider':
            enemy.image.name = 'spider_red';
            enemy.image.size = '50%';
            break;
        case 'Green Spider':
            enemy.image.name = 'spider_green';
            enemy.image.size = '50%';
            break;

        // Skeleton
        case 'Skeleton Archer':
            enemy.image.name = 'skeleton_archer';
            enemy.image.size = '50%';
            break;
        case 'Skeleton Swordsmaster':
            enemy.image.name = 'skeleton_swordsmaster';
            enemy.image.size = '50%';
            break;
        case 'Skeleton Knight':
            enemy.image.name = 'skeleton_knight';
            enemy.image.size = '50%';
            break;
        case 'Skeleton Mage':
            if (randomizeNum(1, 2) == 1) {
                enemy.image.name = 'skeleton_mage1';
            } else {
                enemy.image.name = 'skeleton_mage2';
            }
            enemy.image.size = '50%';
            break;
        case 'Skeleton Pirate':
            enemy.image.name = 'skeleton_pirate';
            enemy.image.size = '50%';
            break;
        case 'Skeleton Samurai':
            enemy.image.name = 'skeleton_samurai';
            enemy.image.size = '50%';
            break;
        case 'Skeleton Warrior':
            enemy.image.name = 'skeleton_warrior';
            enemy.image.size = '50%';
            break;

        // Mimic
        case 'Mimic':
            enemy.image.name = 'mimic';
            enemy.image.size = '50%';
            break;
        case 'Door Mimic':
            enemy.image.name = 'mimic_door';
            enemy.image.size = '50%';
            break;

        // Bosses
        case 'Zaart, Dominator Goblin':
            enemy.image.name = 'goblin_boss';
            enemy.image.size = '87.5%';
            break;
        case 'Banshee, Skeleton Lord':
            enemy.image.name = 'skeleton_boss';
            enemy.image.size = '50%';
            break;
        case 'Molten Spider':
            enemy.image.name = 'spider_fire';
            enemy.image.size = '50%';
            break;
        case 'Cerberus Ptolemaios':
            enemy.image.name = 'cerberus_ptolemaios';
            enemy.image.size = '50%';
            break;
        case 'Hellhound Inferni':
            enemy.image.name = 'hellhound';
            enemy.image.size = '50%';
            break;
        case 'Berthelot, Undead King':
            enemy.image.name = 'berthelot';
            enemy.image.size = '50%';
            break;
        case 'Slime King':
            enemy.image.name = 'slime_boss';
            enemy.image.size = '50%';
            break;
        case 'Zodiac Cancer':
            enemy.image.name = 'zodiac_cancer';
            enemy.image.size = '50%';
            break;
        case 'Alfadriel, Light Titan':
            enemy.image.name = 'alfadriel';
            enemy.image.size = '50%';
            break;
        case 'Tiamat, Dragon Knight':
            enemy.image.name = 'tiamat';
            enemy.image.size = '50%';
            break;
        case 'Nameless King':
            enemy.image.name = 'fallen_king';
            enemy.image.size = '50%';
            break;
        case 'Zodiac Aries':
            enemy.image.name = 'zodiac_aries';
            enemy.image.size = '50%';
            break;
        case 'Clockwork Spider':
            enemy.image.name = 'spider_boss';
            enemy.image.size = '50%';
            break;
        case 'Llyrrad, Ant Queen':
            enemy.image.name = 'ant_queen';
            enemy.image.size = '50%';
            break;
        case 'Aragorn, Lethal Wolf':
            enemy.image.name = 'wolf_boss';
            enemy.image.size = '50%';
            break;

        // Special Boss
        case 'Naizicher, Spider Dragon':
            enemy.image.name = 'spider_dragon';
            enemy.image.size = '87.5%';
            break;
        case 'Ulliot, Deathlord':
            enemy.image.name = 'skeleton_dragon';
            enemy.image.size = '87.5%';
            break;
        case 'Ifrit':
            enemy.image.name = 'firelord';
            enemy.image.size = '87.5%';
            break;
        case 'Shiva':
            enemy.image.name = 'icemaiden';
            enemy.image.size = '87.5%';
            break;
        case 'Behemoth':
            enemy.image.name = 'behemoth';
            enemy.image.size = '87.5%';
            break;
        case 'Blood Magic Feral':
            enemy.image.name = 'bm-feral';
            enemy.image.size = '87.5%';
            break;
        case 'Thanatos':
            enemy.image.name = 'thanatos';
            enemy.image.size = '93%';
            break;
        case 'Dark Angel Reaper':
            enemy.image.name = 'da-reaper';
            enemy.image.size = '87.5%';
            break;
        case 'Zalaras, Dragon Emperor':
            enemy.image.name = 'zalaras';
            enemy.image.size = '87.5%';
            break;
    };
}

const enemyLoadStats = () => {
    checkEnemyPhase();
    // Shows proper percentage for respective stats
    let rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    if (enemy.stats.hp > enemy.stats.hpMax) {
        enemy.stats.hp = enemy.stats.hpMax;
    }
    enemy.stats.hpPercent = ((enemy.stats.hp / enemy.stats.hpMax) * 100).toFixed(2).replace(rx, "$1");

    const enemyHpElement = document.querySelector('#enemy-hp-battle');
    const enemyHpTextElement = document.querySelector('#enemy-hp-text');
    const enemyHpDamageElement = document.querySelector('#enemy-hp-dmg');
    enemyHpTextElement.innerHTML = `&nbsp${nFormatter(enemy.stats.hp)}/${nFormatter(enemy.stats.hpMax)} (${enemy.stats.hpPercent}%)`;
    enemyHpElement.style.width = `${enemy.stats.hpPercent}%`;
    enemyHpDamageElement.style.width = `${enemy.stats.hpPercent}%`;
}