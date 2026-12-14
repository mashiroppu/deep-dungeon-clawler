// ===== Difficulty Tiers (10 bands of 10 floors, floors 1-100; NG+ scales beyond) =====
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
// Tier index for a floor: floors 1-10 -> 0, 11-20 -> 1, ... 91-100 -> 9
const diffTierOfFloor = (floor) => Math.max(0, Math.min(DIFFICULTY_TIERS.length - 1, Math.floor((floor - 1) / 10)));
// First floor of each difficulty's band (NORMAL=1, HARD=11, ... OMEGA=91)
const diffStartFloor = (tier) => tier * 10 + 1;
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
    let m = Number.isFinite(player.maxDiffTier) ? Math.max(0, Math.min(DIFFICULTY_TIERS.length - 1, Math.floor(player.maxDiffTier))) : 0;
    const legacy = { normal: 0, hard: 1, inferno: 4 };
    m = Math.max(m, legacy[player.difficulty] ?? 0);
    let cleared = (dungeon && dungeon.clearedTiers && typeof dungeon.clearedTiers === "object" && !Array.isArray(dungeon.clearedTiers)) ? dungeon.clearedTiers : {};
    if (!Object.keys(cleared).length) {
        try {
            const _snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
            const savedCleared = (JSON.parse(_snap.dungeonData || "null") || {}).clearedTiers;
            if (savedCleared && typeof savedCleared === "object" && !Array.isArray(savedCleared)) cleared = savedCleared;
        } catch (e) {}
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
const warhorn = () => (dungeon && dungeon.warhorn) || { hp: 0, atk: 0, def: 0 };
// Cumulative-percent model: each pick adds a flat % until the cap (hp 30%/300%, atk+def 20%/200%)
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
    // gold premium is deliberately smaller than the exp one — rank gold
    // multipliers are a user-tuned knob set (elite 1.2 / guardian 1.25 / sboss 1.5)
    enemy.rewards.gold = Math.round(enemy.rewards.gold * (_e.goldReward ?? 1.2));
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
const generateRandomEnemy = (condition) => {
    enemy.elite = false;
    enemy.named = false;
    enemy.stageBoss = false;
    enemy.guardFloor = 0;
    enemy.crystalDrop = false;
    enemy.challengeSkip = 0;
    enemy.mods = [];
    enemy.combatDebuffs = [];
    enemy.isBoss = (condition === "guardian" || condition === "sboss");
    enemy.bossKind = enemy.isBoss ? condition : null;
    delete enemy.dot;
    delete enemy.affixPoison;
    delete enemy.critBleedDot;
    delete enemy.entropyShredded;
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
    // NG+ freeze: past the base cap floor, enemy level, floor multiplier and
    // gear level are pinned to the OMEGA-band value — only the ngPlusFloor
    // stat multiplier (applied near the end of generation) keeps growing.
    const _ng0 = ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 100;
    const statFloor = Math.min(dungeon.progress.floor, _ng0);
    const maxLvl = statFloor * _lvlPerFloor + ((_eg.lvlBase != null ? _eg.lvlBase + 1 : dungeon.settings.enemyBaseLvl) - 1);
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
    // Burst caps run LAST so elite/modifier multipliers are included
    capEnemyBurst();
}

// Enemy burst caps: clamp enemy crit rate/dmg and passive regen so the "big
// hit" layer stays bounded. Runs LAST in generateEnemy so every prior
// multiplier is already applied.
// (The former DEF/ATK hit-band solves were removed — raw stats decide combat,
// so player ATK/HP gear applies literally.)
const capEnemyBurst = () => {
    const e = enemy.stats || {};
    const bal = (typeof BAL !== "undefined" && BAL) || {};
    const tier = diffTierOfFloor(dungeon.progress.floor);
    const crit = bal.enemyCrit || {};
    if (e.critRate != null) e.critRate = Math.min(e.critRate, (crit.rateBase ?? 15) + tier * (crit.ratePerTier ?? 2));
    if (e.critDmg != null) e.critDmg = Math.min(e.critDmg, (crit.dmgBase ?? 150) + tier * (crit.dmgPerTier ?? 7));
    // regenPerSec lives on `enemy`, NOT enemy.stats — regen can otherwise
    // outpace the hit rate on long fights
    const regenCapPct = bal.enemyRegenCapPct ?? 0.02;
    enemy.regenPerSec = Math.min(enemy.regenPerSec || 0, Math.round((e.hpMax || 0) * regenCapPct));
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
    }

    // Stat multiplier for monarchs
    if (condition == "sboss") {
        const _s = enemyRankCfg("sboss");
        enemy.stats.hpMax = enemy.stats.hpMax * (_s.hp ?? 6);
        enemy.stats.atk = enemy.stats.atk * (_s.atk ?? 2);
        enemy.stats.def = enemy.stats.def * (_s.def ?? 2);
        enemy.stats.critRate = enemy.stats.critRate * (_s.critRate ?? 1.1);
        enemy.stats.critDmg = enemy.stats.critDmg * (_s.critDmg ?? 1.3);
    }

    // Apply stat multipliers for every stat
    const _rk = ((typeof BAL !== "undefined" && BAL.enemyRank) || {});
    const _ng0s = ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 100;
    const statFloorS = Math.min(dungeon.progress.floor, _ng0s);
    let floorMultiplier = (statFloorS / (_rk.floorDiv ?? 3));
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

    // Enemy strength is floor-determined only — no player-level catch-up
    // scaling. High-lvl replays are meant to be easy farming, and hidden
    // level pressure made floor stats misleading (e.g. ~120k hp at floor 20).

    // Difficulty mode scaling
    const diff = currentDifficulty();
    enemy.stats.hpMax = Math.round(enemy.stats.hpMax * diff.hp);
    enemy.stats.atk = Math.round(enemy.stats.atk * diff.atk);
    enemy.stats.def = Math.round(enemy.stats.def * diff.def);
    enemy.stats.atkSpd = Math.min(enemyAtkSpdCap(), enemy.stats.atkSpd * diff.atkSpd);
    enemy.stats.critRate = Math.min(80, enemy.stats.critRate + diff.critRate);
    enemy.stats.critDmg = Math.round(enemy.stats.critDmg * diff.critDmg);

    // NG+ strengthening is per-floor now (see ngPlusFloor below) — the old
    // per-cycle stat/reward inflation is retired. ngPlus the counter still
    // drives band labels; rewards stay at OMEGA-band values by design ("only
    // the enemies get stronger").
    const ngReward = 1;

    // Calculate exp and gold that the monster gives
    const expYield = [];

    for (const stat in enemy.stats) {
        let statExp;
        if (["hpMax", "atk", "def"].includes(stat)) {
            // Strip the global stat buff so rewards aren't inflated by it
            const v = enemy.stats[stat] / (ENEMY_STAT_BUFF[stat] || 1);
            statExp = v + v * 0.5;
        } else if (["atkSpd", "critRate", "critDmg"].includes(stat)) {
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
    // Gold is floor-anchored, not exp-derived (the old exp×goldMult scaling
    // inflated quadratically with enemy stats). Base curve per the design:
    // floor x goldFloorBase x (1 + (floor-1) x goldFloorStep) — f1=100,
    // f2=220, f3=360, f6=900, f11=2200. The floor is capped at floorLimit,
    // matching the stat/exp freeze — deep NG+ must not inflate payouts.
    // Rank premiums are small multipliers on top (elite in applyElite,
    // guardian/sboss here); difficulty/warhorn stack as before.
    const _goldCapF = ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 100;
    const goldFloor = Math.max(1, Math.min(((typeof dungeon !== "undefined" && dungeon && dungeon.progress && dungeon.progress.floor) || 1), _goldCapF));
    const _rankGold = condition === "sboss"
        ? (enemyRankCfg("sboss").goldReward ?? 1.5)
        : condition === "guardian" ? (enemyRankCfg("guardian").goldReward ?? 1.25) : 1;
    const goldBase = goldFloor * (_eco.goldFloorBase ?? 100) * (1 + (goldFloor - 1) * (_eco.goldFloorStep ?? 0.1));
    enemy.rewards.gold = Math.round(goldBase * randomizeDecimal(0.9, 1.1) * _rankGold * diff.reward * ngReward * whMult);
    // Drop chance: base 1/dropRoll plus +5% per warhorn pick plus I.FIND gear
    // bonus (capped at 100%)
    const _itemFind = (typeof player !== "undefined" && player && player.equippedStats && player.equippedStats.itemFind) || 0;
    enemy.rewards.drop = Math.random() * 100 < Math.min(100, 100 / diff.dropRoll + warhornTotal() * 5 + _itemFind);

    // Warhorn: chosen enemy stat buffs — applied AFTER rewards so they don't
    // inflate the exp yield computed from enemy.stats above
    const whHp = warhornPct("hp"), whAtk = warhornPct("atk"), whDef = warhornPct("def");
    if (whHp) enemy.stats.hpMax = Math.round(enemy.stats.hpMax * (1 + whHp / 100));
    if (whAtk) enemy.stats.atk = Math.round(enemy.stats.atk * (1 + whAtk / 100));
    if (whDef) enemy.stats.def = Math.round(enemy.stats.def * (1 + whDef / 100));

    // NG+ per-floor strengthening: stat inputs are frozen at the base cap
    // floor, so depth pressure comes solely from this multiplier — LINEAR
    // in floors-past-cap per user tuning (balance.js: ngPlusFloor;
    // floor+n -> 1 + rate*n simple interest, so n=1 -> hp x1.008 exactly).
    // Placed after reward calc so payouts are not inflated, before the
    // automode boost which must remain the final multiplier.
    const _ngf = ((typeof BAL !== "undefined" && BAL.ngPlusFloor) || {});
    const _ngN = Math.max(0, dungeon.progress.floor - ((((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit) ?? 100));
    if (_ngN > 0) {
        enemy.stats.hpMax = Math.round(enemy.stats.hpMax * (1 + (_ngf.hp ?? 0.008) * _ngN));
        enemy.stats.atk = Math.round(enemy.stats.atk * (1 + (_ngf.atk ?? 0.004) * _ngN));
        enemy.stats.def = Math.round(enemy.stats.def * (1 + (_ngf.def ?? 0.004) * _ngN));
    }

    // Auto-explore handicap: while auto is ON every enemy spawns with
    // hp/atk/def raised — manual play must stay the stronger way to run.
    const _autoBoost = ((typeof BAL !== "undefined" && BAL.auto) || {}).enemyBoostPct ?? 25;
    if (_autoBoost && typeof autoExplore !== "undefined" && autoExplore.on) {
        const _m = 1 + _autoBoost / 100;
        enemy.stats.hpMax = Math.round(enemy.stats.hpMax * _m);
        enemy.stats.atk = Math.round(enemy.stats.atk * _m);
        enemy.stats.def = Math.round(enemy.stats.def * _m);
    }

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
            enemy.image.name = 'bm_feral';
            enemy.image.size = '87.5%';
            break;
        case 'Thanatos':
            enemy.image.name = 'thanatos';
            enemy.image.size = '93%';
            break;
        case 'Dark Angel Reaper':
            enemy.image.name = 'da_reaper';
            enemy.image.size = '87.5%';
            break;
        case 'Zalaras, Dragon Emperor':
            enemy.image.name = 'zalaras';
            enemy.image.size = '87.5%';
            break;
    };
}

const enemyLoadStats = () => {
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
    setBarFill(enemyHpElement, enemy.stats.hpPercent);
    setBarFill(enemyHpDamageElement, enemy.stats.hpPercent);
}