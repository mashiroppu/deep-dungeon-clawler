const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));

// ---- M1: grace window after auto-equip so a hpMax-shrinking swap can't
// consume the rescue arm ----
let d = rd("assets/js/dungeon.js");
const eqOld = `            if (_ap.equipIn <= 0) {
                _ap.equipIn = pilotCfg().equipSec ?? 60;
                if (typeof equipBest === "function") equipBest(true);
            }`;
if (!d.includes(eqOld)) { console.error("FAIL equip anchor"); process.exit(1); }
d = d.replace(eqOld, `            if (_ap.equipIn <= 0) {
                _ap.equipIn = pilotCfg().equipSec ?? 60;
                if (typeof equipBest === "function") {
                    equipBest(true);
                    // Grace: playerLoadStats clamps hp into a possibly smaller
                    // hpMax — that drop is a gear swap, not a deadly hit, so
                    // the rescue must ignore the threshold briefly
                    _ap.noRescueUntil = Date.now() + 2000;
                }
            }`);
const rcOld = `    if (combatSpeed() <= 0) return;
    const hpMax = Math.max(1, player.stats.hpMax || 1);`;
if (!d.includes(rcOld)) { console.error("FAIL rescue anchor"); process.exit(1); }
d = d.replace(rcOld, `    if (combatSpeed() <= 0) return;
    if (ap.noRescueUntil && Date.now() < ap.noRescueUntil) return;
    const hpMax = Math.max(1, player.stats.hpMax || 1);`);
wr("assets/js/dungeon.js", d);
console.log("dungeon.js M1 ok");

// ---- m7: .dset-armed CSS ----
let css = rd("assets/css/style.css");
if (!css.includes(".dset-armed")) {
    css += "\n/* auto-pilot armed state — matches the modal hint tone */\n.dset-armed { color: #7ec8e3; font-weight: bold; letter-spacing: 0.05em; }\n";
}
wr("assets/css/style.css", css);
console.log("style.css m7 ok");

// ---- tests: rename duplicate labels, drop dead code, pin exact bar order ----
let t = rd("test_auto.js");
t = t.replace('console.log("Test 11: autoCast rotates left-to-right, no immediate repeat");',
    'console.log("Test 12: autoCast rotates left-to-right in exact bar order");');
t = t.replace('console.log("Test 12: auto-pilot purchase gates and rescue");',
    'console.log("Test 13: auto-pilot purchase gates and rescue");');
// drop dead code lines
t = t.replace(/    const firedOf = \(snap\) => .*\n/, "");
t = t.replace(/        const f = abil\.filter\(.*\n.*\n/, "");
// strengthen: exact bar order on the first rotation pass
const seqOld = `    ok(seq.length >= 2, "rotation produced a cast sequence", seq.join(">"));
    let noRepeat = true;
    for (let k = 1; k < seq.length; k++) if (seq[k] === seq[k - 1]) noRepeat = false;
    ok(noRepeat, "no consecutive repeat while others ready: " + seq.join(">"));
    if (abil.length >= 2 && seq.length >= 2) {
        ok(seq[0] !== seq[1], "second cast differs from first (round-robin)");
    }`;
if (!t.includes(seqOld)) { console.error("FAIL seq anchor"); process.exit(1); }
t = t.replace(seqOld, `    ok(seq.length >= 2, "rotation produced a cast sequence");
    // Pin exact bar order — random selection could never repeat either (the
    // rec lockout blocks it), so only the ordered sequence proves rotation
    let inOrder = true;
    for (let k = 0; k < seq.length; k++) if (seq[k] !== abil[k]) inOrder = false;
    ok(inOrder, "casts follow exact bar order: " + seq.join(">") + " vs " + abil.join(">"));
    let noRepeat = true;
    for (let k = 1; k < seq.length; k++) if (seq[k] === seq[k - 1]) noRepeat = false;
    ok(noRepeat, "no consecutive repeat while others ready");`);
wr("test_auto.js", t);
console.log("test_auto.js ok");
