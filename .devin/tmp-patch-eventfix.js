// Reviewer fixes: save-compat validation, goblin regen leak, sfx ordering, altar saveData, duplicate export
const fs = require('fs');

function editFile(path, fn) {
    const orig = fs.readFileSync(path, 'utf8');
    const crlf = (orig.match(/\r\n/g) || []).length > (orig.match(/(?<!\r)\n/g) || []).length;
    let text = orig.replace(/\r\n/g, '\n');
    const result = fn(text);
    if (result === text) throw new Error('no change in ' + path);
    fs.writeFileSync(path, crlf ? result.replace(/\n/g, '\r\n') : result);
    console.log('patched', path);
}

// 1. altarFloor validation in initialDungeonLoad — add near other numOr normalization.
//    Anchor: find the numOr block by a distinctive existing line.
editFile('assets/js/dungeon.js', (d) => {
    // locate initialDungeonLoad numOr cluster — use progress normalization anchor
    const anchor = /dungeon\.progress\.roomKills\s*=\s*[^\n]+/;
    const m = d.match(anchor);
    if (!m) throw new Error('roomKills normalization anchor missing');
    d = d.replace(anchor, m[0] + '\n    dungeon.altarFloor = Math.max(0, Math.floor(numOr(dungeon.altarFloor, 0)));');

    // 2. goblin regen leak — delete regenPerSec right after mods clear
    const gAnchor = '    enemy.mods = [];\n    enemy.combatDebuffs = [];\n    enemy.name = "Treasure Goblin";';
    if (!d.includes(gAnchor)) throw new Error('goblin mods anchor missing');
    d = d.replace(gAnchor, '    enemy.mods = [];\n    enemy.combatDebuffs = [];\n    delete enemy.regenPerSec; // rolled mods apply effects before mods[] is cleared — regenerating would silently self-heal\n    enemy.name = "Treasure Goblin";');

    // 3. saveData in altarEvent — after altarFloor assignment block, before panel render.
    const aAnchor = '    dungeon.altarFloor = dungeon.progress.floor;\n    autoChoice = "#al-leave"; // auto: never sacrifice HP silently';
    if (!d.includes(aAnchor)) throw new Error('altar anchor missing');
    d = d.replace(aAnchor, '    dungeon.altarFloor = dungeon.progress.floor;\n    saveData(); // persist the once-per-floor flag immediately — a reload must not re-offer\n    autoChoice = "#al-leave"; // auto: never sacrifice HP silently');
    return d;
});

// 4. sfxAttack ordering — move passive check before the attack sfx in enemyAttack
editFile('assets/js/combat.js', (c) => {
    const sfxAnchor = `    if (player.inCombat) {
        sfxAttack.play();
    }

    // Passive enemies (treasure goblin) never attack — but the loop keeps pace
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
`;
    if (!c.includes(sfxAnchor)) throw new Error('sfx/passive anchor missing');
    const fixed = `    // Passive enemies (treasure goblin) never attack — but the loop keeps pace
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

    if (player.inCombat) {
        sfxAttack.play();
    }
`;
    c = c.replace(sfxAnchor, fixed);
    return c;
});

// 5. duplicate rollAffixes export in test harness
editFile('test_affixes.js', (t) => {
    const dup = 'goblinEvent, goblinEscape, rollAffixes, createEquipment,';
    if (!t.includes(dup)) { console.log('dedupe anchor not present — skipping'); return t; }
    t = t.replace(dup, 'goblinEvent, goblinEscape, createEquipment,');
    return t;
});

console.log('ALL FIXES APPLIED');
