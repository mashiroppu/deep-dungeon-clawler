// Blood Altar + Treasure Goblin events — mega patch.
// Handles CRLF/LF by normalizing to \n then restoring the file's dominant style.
const fs = require('fs');

function editFile(path, fn) {
    const orig = fs.readFileSync(path, 'utf8');
    const crlf = (orig.match(/\r\n/g) || []).length > (orig.match(/(?<!\r)\n/g) || []).length;
    let text = orig.replace(/\r\n/g, '\n');
    const result = fn(text);
    if (result === text) throw new Error('no change made in ' + path);
    fs.writeFileSync(path, crlf ? result.replace(/\n/g, '\r\n') : result);
    console.log('patched', path);
}
function must(text, anchor, label) {
    if (!text.includes(anchor)) throw new Error('anchor missing: ' + label);
    return text;
}

// ============ 1. balance.js ============
editFile('assets/js/balance.js', (b) => {
    const wAnchor = 'weights: { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1 },';
    must(b, wAnchor, 'weights');
    b = b.replace(wAnchor, 'weights: { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1, altar: 1 },');
    // altar + goblin knobs after the dungeonEvents block
    const dAnchor = '        killReq: { 3: 30, 4: 50, 5: 20 },\n    },';
    must(b, dAnchor, 'dungeonEvents end');
    b = b.replace(dAnchor, `        killReq: { 3: 30, 4: 50, 5: 20 },
    },

    // ===== 血の祭壇 (altar event) =====
    //   hpCostPct  : 捧げるHP割合(最大HP基準・残りHPは1で下限)
    //   floorScale : フロア毎の強化量上乗せ(%)
    altar: { hpCostPct: 20, floorScale: 0.5, statMin: 8, statMax: 12 },

    // ===== トレジャーゴブリン (treasure goblin event) =====
    //   chance    : 探索tick毎の出現確率(確率0-1表記・0.005=0.5%)
    //   escapeSec : 逃走までの秒数  hpMult/defMult : DPSレース用の耐久倍率
    //   goldMult/expMult : 報酬倍率  superBoost : ドロップのsuper排出%への加算値
    goblin: { chance: 0.005, escapeSec: 8, hpMult: 6, defMult: 2, goldMult: 10, expMult: 5, superBoost: 9 },`);
    return b;
});

// ============ 2. i18n.js ============
editFile('assets/js/i18n.js', (s) => {
    const anchor = '"dgn.c.ignore"';
    const idx = s.indexOf(anchor);
    if (idx < 0) throw new Error('i18n anchor missing');
    // find the end of that line
    const lineEnd = s.indexOf('\n', idx);
    const insertion = `
    "dgn.log.altar": { en: "A blood altar demands sacrifice: lose {c} HP to gain {s} +{v}% (permanent this run).", ja: "血の祭壇が生贄を求めている: HP{c}を捧げると{s} +{v}%(このラン中永続)" },
    "dgn.c.sacrifice": { en: "Sacrifice", ja: "捧げる" },
    "dgn.log.altarGain": { en: "The altar drinks deep. {s} +{v}%!", ja: "祭壇が血を啜る。{s} +{v}%!" },
    "dgn.log.goblinFled": { en: "The Treasure Goblin escaped...", ja: "トレジャーゴブリンは逃げていった…" },
    "cb.goblinTimer": { en: "The goblin is about to flee ({n}s)!", ja: "ゴブリンの逃走まであと{n}秒!" },`;
    s = s.slice(0, lineEnd) + insertion + s.slice(lineEnd);
    return s;
});

// ============ 3. enemy.js — reset goblin flags ============
editFile('assets/js/enemy.js', (e) => {
    const anchor = '    enemy.challengeSkip = 0;\n    enemy.mods = [];';
    must(e, anchor, 'enemy reset');
    e = e.replace(anchor, '    enemy.challengeSkip = 0;\n    enemy.isGoblin = false;\n    enemy.passive = false;\n    enemy.escapeIn = null;\n    enemy.mods = [];');
    return e;
});

// ============ 4. equipment.js — super chance boost consumption ============
editFile('assets/js/equipment.js', (e) => {
    const anchor = `    // superAffixChance is a PERCENT (1 = 1% of all generated gear) — house style
    const _saChance = Number((gearStatsCfg() || {}).superAffixChance);
    if (Math.random() * 100 < (Number.isFinite(_saChance) ? _saChance : 1)) {`;
    must(e, anchor, 'sa roll');
    const repl = `    // superAffixChance is a PERCENT (1 = 1% of all generated gear) — house style
    // globalThis.__saBoostNext: one-shot percent boost (treasure goblin kills) — consumed here
    const _saBase = Number((gearStatsCfg() || {}).superAffixChance);
    const _saBoost = Number(globalThis.__saBoostNext) || 0;
    delete globalThis.__saBoostNext;
    const _saChance = (Number.isFinite(_saBase) ? _saBase : 1) + _saBoost;
    if (Math.random() * 100 < _saChance) {`;
    e = e.replace(anchor, repl);
    return e;
});

// ============ 5. dungeon.js — events ============
editFile('assets/js/dungeon.js', (d) => {
    // cfg accessors next to dungeonEventsCfg
    const cfgAnchor = 'const dungeonEventsCfg = () => ((typeof BAL !== "undefined" && BAL.dungeonEvents) || {});';
    must(d, cfgAnchor, 'cfg accessor');
    d = d.replace(cfgAnchor, cfgAnchor + '\nconst altarCfg = () => ((typeof BAL !== "undefined" && BAL.altar) || {});\nconst goblinCfg = () => ((typeof BAL !== "undefined" && BAL.goblin) || {});');

    // weighted pool default
    const evAnchor = 'const _evDefaults = { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1 };';
    must(d, evAnchor, 'evDefaults');
    d = d.replace(evAnchor, 'const _evDefaults = { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1, altar: 1 };');

    // goblin independent roll beside blacksmith/challenge
    const bsAnchor = '        if (blacksmithReady()) { blacksmithEvent(); return; }';
    must(d, bsAnchor, 'blacksmith roll');
    d = d.replace(bsAnchor, bsAnchor + '\n        // Treasure Goblin: rare independent roll — a fleeing prize, not a fight you pick\n        if (goblinReady()) { goblinEvent(); return; }');

    // altar case in the switch — insert before the "nothing" case if present, else before treasure; safest: before `case "treasure"`
    const swAnchor = 'case "treasure"';
    const swIdx = d.indexOf(swAnchor);
    if (swIdx < 0) throw new Error('switch anchor missing');
    const altarCase = `case "altar":
                if ((dungeon.altarFloor || 0) === dungeon.progress.floor) { nothingEvent(); break; }
                altarEvent();
                break;
            `;
    d = d.slice(0, swIdx) + altarCase + d.slice(swIdx);

    // event implementations — insert before ignoreEvent definition
    const igAnchor = '// Ignore event and proceed exploring';
    must(d, igAnchor, 'ignoreEvent');
    const impl = `// Blood Altar: sacrifice HP (floored at 1) for a run-permanent bonusStats gain.
// One offer per floor — altarFloor records the floor it fired on, whether accepted or not.
const altarEvent = () => {
    dungeon.status.event = true;
    dungeon.altarFloor = dungeon.progress.floor;
    autoChoice = "#al-leave"; // auto: never sacrifice HP silently
    const stats = ["hp", "atk", "def", "atkSpd", "critRate", "critDmg"];
    const buff = stats[Math.floor(Math.random() * stats.length)];
    const a = altarCfg();
    const base = (a.statMin ?? 8) + Math.random() * ((a.statMax ?? 12) - (a.statMin ?? 8));
    const value = Math.round((base + (dungeon.progress.floor || 1) * (a.floorScale ?? 0.5)) * 10) / 10;
    const cost = Math.round(player.stats.hpMax * (a.hpCostPct ?? 20) / 100);
    const labels = { hp: "HP", atk: "ATK", def: "DEF", atkSpd: "ATK.SPD", critRate: "C.RATE", critDmg: "C.DMG" };
    addDungeonLog(tParams("dgn.log.altar", { c: cost, s: labels[buff], v: value }),
        '<div class="decision-panel"><button id="al-go">' + t("dgn.c.sacrifice") + '</button><button id="al-leave">' + t("dgn.c.ignore") + '</button></div>');
    document.querySelector("#al-go").onclick = () => altarSacrifice(buff, value, cost, labels[buff]);
    document.querySelector("#al-leave").onclick = () => ignoreEvent();
};

const altarSacrifice = (buff, value, cost, label) => {
    sfxBuff.play();
    player.stats.hp = Math.max(1, player.stats.hp - cost);
    player.bonusStats[buff] = (player.bonusStats[buff] || 0) + value;
    addDungeonLog(tParams("dgn.log.altarGain", { s: label, v: value }));
    playerLoadStats();
    dungeon.status.event = false;
    autoChoice = null;
    saveData();
};

// Treasure Goblin: a rare passive prize enemy — kill it before it flees.
const goblinReady = () => {
    if (dungeon.progress.room == dungeon.progress.roomLimit) return false; // not in the boss room
    return Math.random() < (goblinCfg().chance ?? 0.005);
};

const goblinEvent = () => {
    const g = goblinCfg();
    generateRandomEnemy("goblin");
    enemy.isGoblin = true;
    enemy.passive = true;
    enemy.escapeIn = Math.max(2, Math.round(g.escapeSec ?? 8));
    enemy.mods = [];
    enemy.combatDebuffs = [];
    enemy.name = "Treasure Goblin";
    enemy.image = { name: "goblin", type: ".png", size: null };
    enemy.stats.hp = Math.round(enemy.stats.hp * (g.hpMult ?? 6));
    enemy.stats.hpMax = enemy.stats.hp;
    enemy.stats.def = Math.round(enemy.stats.def * (g.defMult ?? 2));
    enemy.stats.atk = 0;
    enemy.stats.atkSpd = 0.01;
    enemy.stats.vamp = 0;
    enemy.stats.critRate = 0;
    enemy.rewards.exp = Math.round(enemy.rewards.exp * (g.expMult ?? 5));
    enemy.rewards.gold = Math.round(enemy.rewards.gold * (g.goldMult ?? 10));
    enemy.rewards.drop = true;
    enemy.crystalDrop = true;
    engageBattle();
    addCombatLog(tParams("dgn.log.goblinSpot", { n: enemy.escapeIn }));
};

`;
    d = d.replace(igAnchor, impl + igAnchor);
    return d;
});

// ============ 6. combat.js — passive / countdown / escape / boost ============
editFile('assets/js/combat.js', (c) => {
    // passive check — mirror the petrified early-out, without the log spam
    const petAnchor = `    // Petrified enemies cannot attack — the swing is skipped entirely
    if (isEnemyPetrified()) {`;
    must(c, petAnchor, 'petrify');
    const passiveBlock = `    // Passive enemies (treasure goblin) never attack — but the loop keeps pace
    if (enemy.passive) {
        if (player.inCombat) {
            setTimeout(() => {
                if (player.inCombat) {
                    enemyAttack();
                }
            }, nextAtkDelay(1000 / enemyAtkSpdEff()));
        }
        return;
    }

` + petAnchor;
    c = c.replace(petAnchor, passiveBlock);

    // countdown in combatCounter
    const ccAnchor = `    combatSeconds++;
    combatSecondTick();`;
    must(c, ccAnchor, 'combatCounter');
    c = c.replace(ccAnchor, `    combatSeconds++;
    combatSecondTick();
    // Treasure Goblin escape countdown — integer ticks inherit speed-0 freeze and survive reloads
    if (player.inCombat && !enemyDead && !playerDead && enemy && enemy.escapeIn != null) {
        enemy.escapeIn--;
        if (enemy.escapeIn === 3) addCombatLog(tParams("cb.goblinTimer", { n: 3 }));
        if (enemy.escapeIn <= 0) { goblinEscape(); return; }
    }`);

    // goblinEscape next to fleeCombat
    const fleeAnchor = 'const fleeCombat = () => {';
    must(c, fleeAnchor, 'fleeCombat');
    const escImpl = `// Treasure Goblin got away — combat ends with no rewards, back to exploring.
// Same cleanup path as fleeCombat, minus the player's intentional flee log.
const goblinEscape = () => {
    endCombat();
    addDungeonLog(t("dgn.log.goblinFled"));

    let dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(100%)";
    bgmDungeon.play();

    dungeon.status.event = false;
    combatPanel.style.display = "none";
    enemyDead = false;
    combatBacklog.length = 0;
    saveData();
}

` + fleeAnchor;
    c = c.replace(fleeAnchor, escImpl);

    // super-affix boost on goblin kill — set right before the equipment drop
    const dropAnchor = `        if (enemy.rewards.drop) {
            createEquipmentPrint("combat");
        }`;
    must(c, dropAnchor, 'drop block');
    c = c.replace(dropAnchor, `        if (enemy.isGoblin) globalThis.__saBoostNext = Number((((typeof BAL !== "undefined" && BAL.goblin) || {}).superBoost) ?? 9) || 0;
        if (enemy.rewards.drop) {
            createEquipmentPrint("combat");
        }`);
    return c;
});

console.log('ALL PATCHES APPLIED');
