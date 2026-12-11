const fs = require("fs");

// 1. combat.js: lifelink uses RAW amount + extracted helper
let s = fs.readFileSync("assets/js/combat.js", "utf8").replace(/\r\n/g, "\n");
const oldBlock = [
  '    // LIFELINK (super): player healing also reaches the supporter — same share',
  "    // of the player's max HP applied to the supporter's max HP.",
  '    if (healed > 0 && ((player.equippedStats && player.equippedStats.saHealShare) > 0) && typeof supporterAlive === "function" && supporterAlive()) {',
  '        const _sup = supporterCurrent();',
  '        const share = Math.round(_sup.stats.hpMax * (healed / player.stats.hpMax));',
  '        if (share > 0 && _sup.stats.hp < _sup.stats.hpMax) {',
  '            _sup.stats.hp = Math.min(_sup.stats.hpMax, _sup.stats.hp + share);',
  '            if (typeof supporterLoadStats === "function") supporterLoadStats();',
  '        }',
  '    }',
  '};'
].join("\n");
const newBlock = [
  '    lifelinkShare(amount);',
  '};',
  '',
  '// LIFELINK (super): ANY player healing also reaches the supporter — the raw',
  '// incoming amount (before the player\'s own hpMax cap) decides the share, so',
  '// overhealing at full HP still flows. Same share of max HP applied both sides.',
  'const lifelinkShare = (rawAmount) => {',
  '    if (!(rawAmount > 0)) return;',
  '    if (!((player.equippedStats && player.equippedStats.saHealShare) > 0)) return;',
  '    if (typeof supporterAlive !== "function" || !supporterAlive()) return;',
  '    if (!player.stats.hpMax) return;',
  '    const _sup = supporterCurrent();',
  '    if (!_sup || !_sup.stats) return;',
  '    const share = Math.round(_sup.stats.hpMax * (rawAmount / player.stats.hpMax));',
  '    if (share > 0 && _sup.stats.hp < _sup.stats.hpMax) {',
  '        _sup.stats.hp = Math.min(_sup.stats.hpMax, _sup.stats.hp + share);',
  '        if (typeof supporterLoadStats === "function") supporterLoadStats();',
  '    }',
  '};'
].join("\n");
if (!s.includes(oldBlock)) { console.error("FAIL: lifelink block not found"); process.exit(1); }
s = s.replace(oldBlock, newBlock);
fs.writeFileSync("assets/js/combat.js", s.replace(/\n/g, "\r\n"));
console.log("combat.js patched");

// 2. player.js: level-up heal propagates to lifelink (exact hp behavior kept)
let s2 = fs.readFileSync("assets/js/player.js", "utf8").replace(/\r\n/g, "\n");
const oldLv = [
  '    player.stats.hp += Math.round((player.stats.hpMax * (_lu.healPct ?? 20)) / 100);',
  '    playerLoadStats();'
].join("\n");
const newLv = [
  '    const _lvHeal = Math.round((player.stats.hpMax * (_lu.healPct ?? 20)) / 100);',
  '    player.stats.hp += _lvHeal;',
  '    if (typeof lifelinkShare === "function") lifelinkShare(_lvHeal);',
  '    playerLoadStats();'
].join("\n");
if (!s2.includes(oldLv)) { console.error("FAIL: levelup heal not found"); process.exit(1); }
s2 = s2.replace(oldLv, newLv);
fs.writeFileSync("assets/js/player.js", s2.replace(/\n/g, "\r\n"));
console.log("player.js patched");

// 3. setup.sql: relax count/size limits in the cheat-override section only (line 1412+)
const lines = fs.readFileSync("supabase/setup.sql", "utf8").split("\n");
const startIdx = lines.findIndex(l => l.includes("cheat-friendly overrides"));
if (startIdx < 0) { console.error("FAIL: override section not found"); process.exit(1); }
const reps = [
  ["jsonb_array_length(v_stats) < 1 or jsonb_array_length(v_stats) > 12", "jsonb_array_length(v_stats) < 1 or jsonb_array_length(v_stats) > 64"],
  ["jsonb_array_length(p_item -> 'affixes') > 16", "jsonb_array_length(p_item -> 'affixes') > 64"],
  ["jsonb_array_length(p_item -> 'tags') > 3", "jsonb_array_length(p_item -> 'tags') > 10"],
  ["length(v_entry #>> '{}') > 64", "length(v_entry #>> '{}') > 256"],
  ["length(p_item ->> v_key) > 60", "length(p_item ->> v_key) > 500"],
  ["jsonb_array_length(v_inv) > 300", "jsonb_array_length(v_inv) > 2000"],
  ["jsonb_array_length(v_inv) > 24", "jsonb_array_length(v_inv) > 64"],
  ["jsonb_array_length(v_inv) > 200", "jsonb_array_length(v_inv) > 1000"],
  ["jsonb_array_length(v_d -> 'backlog') > 500", "jsonb_array_length(v_d -> 'backlog') > 2000"],
  ["length(v_item #>> '{}') > 8000", "length(v_item #>> '{}') > 16000"],
  ["v_key = 'playerData'  and v_len > 450000", "v_key = 'playerData'  and v_len > 3000000"],
  ["v_key = 'dungeonData' and v_len > 150000", "v_key = 'dungeonData' and v_len > 3000000"],
  ["v_key = 'enemyData'   and v_len > 30000", "v_key = 'enemyData'   and v_len > 1000000"],
];
let applied = 0;
for (let i = startIdx; i < lines.length; i++) {
  for (const [from, to] of reps) {
    if (lines[i].includes(from)) { lines[i] = lines[i].replace(from, to); applied++; break; }
  }
}
// update the header comment to document the full relaxation
for (let i = startIdx; i < lines.length; i++) {
  if (lines[i].includes("-- are REMOVED below by redefining")) {
    lines[i] = lines[i].replace("-- are REMOVED below", "-- plus count/size caps raised to effectively unlimited are applied below");
    break;
  }
}
fs.writeFileSync("supabase/setup.sql", lines.join("\n"));
console.log("setup.sql relaxed, replacements applied:", applied, "(expect 13)");
