// Rank monarchs by effective combat stats at a given floor/difficulty.
const fs = require("fs");
const path = require("path");

function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: {},
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null,
    };
}
const elements = new Map();
const getEl = (sel) => { if (!elements.has(sel)) elements.set(sel, fakeEl()); return elements.get(sel); };
global.document = {
    querySelector: (s) => getEl(s), querySelectorAll: () => [],
    getElementById: (s) => getEl("#" + s), createElement: () => fakeEl(),
    body: fakeEl(), addEventListener() {},
};
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } };
global.window = global;
global.performance = { now: () => Date.now() };

global.player = {
    name: "T", lvl: 500, cls: "warrior",
    stats: { hp: 1e9, hpMax: 1e9, atk: 1, def: 1, atkSpd: 1, vamp: 0, critRate: 0, critDmg: 50 },
    bonusStats: {}, equippedStats: {}, skills: [], combatBuffs: [],
    abilityLoadout: [], equipped: [], inventory: { equipment: [] }, storage: [],
    exp: { expCurr: 0, expMax: 1, expCurrLvl: 0, expMaxLvl: 1, lvlGained: 0 },
    gold: 0, crystals: 0, difficulty: "omega", maxDiffTier: 9,
};
global.dungeon = {
    progress: { floor: 950, room: 1, floorLimit: 1000, roomLimit: 5 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.1 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 0, runtime: 0 }, backlog: [], action: 0,
    enemyMultipliers: { hp: 1.4, atk: 1, def: 1, atkSpd: 1, vamp: 1, critRate: 1, critDmg: 1 },
};
global.enemyDead = false;
global.playerDead = false;

const files = ["balance.js", "i18n.js", "utility.js", "elements.js", "enemy.js", "combat.js", "classes.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "assets/js", f), "utf8")).join("\n;\n");
src += `\n;globalThis.__test = { generateRandomEnemy, enemy: () => enemy, BOSS_PHASE_TABLE, ENEMY_PHASE_EFFECTS };`;
eval(src);
const T = globalThis.__test;

// Collect one sample of each monarch (loop until all 9 names seen)
// NOTE: enemy is a single reused object — snapshot stats immediately.
const snap = (e) => ({
    name: e.name, type: e.type, isBoss: e.isBoss, bossKind: e.bossKind,
    phaseEffects: [], stats: { ...e.stats }, phaseThresholds: e.phaseThresholds,
});
const seen = {};
for (let i = 0; i < 800 && Object.keys(seen).length < 9; i++) {
    T.generateRandomEnemy("sboss");
    const s = snap(T.enemy());
    if (!seen[s.name]) seen[s.name] = s;
}
// Also guardians for comparison
const guardians = {};
for (let i = 0; i < 1500 && Object.keys(guardians).length < 15; i++) {
    T.generateRandomEnemy("guardian");
    const s = snap(T.enemy());
    if (!guardians[s.name]) guardians[s.name] = s;
}

// Apply each boss's full phase table (simulate reaching final phase)
function applyAllPhases(e) {
    const table = T.BOSS_PHASE_TABLE[e.name];
    if (!table) return;
    for (const tier of table) {
        for (const id of tier) {
            const eff = T.ENEMY_PHASE_EFFECTS[id];
            if (eff && !e.phaseEffects.includes(id)) { e.phaseEffects.push(id); eff.apply(e); }
        }
    }
}

// apply() mutates e.stats — snapshots have the same shape as enemy

function report(list, label) {
    console.log(`\n===== ${label} (floor 950, OMEGA) =====`);
    const rows = Object.values(list).map(e => {
        applyAllPhases(e);
        const dps = e.stats.atk * e.stats.atkSpd * (1 + e.stats.critRate / 100 * e.stats.critDmg / 100);
        const score = e.stats.hpMax * dps;
        return { name: e.name, type: e.type, hp: e.stats.hpMax, atk: e.stats.atk, def: e.stats.def, spd: +e.stats.atkSpd.toFixed(2), cr: +e.stats.critRate.toFixed(1), cd: +e.stats.critDmg.toFixed(0), vamp: e.stats.vamp, score };
    }).sort((a, b) => b.score - a.score);
    for (const r of rows) {
        console.log(`${r.name.padEnd(32)} ${r.type.padEnd(10)} HP=${r.hp} ATK=${r.atk} DEF=${r.def} SPD=${r.spd} CR=${r.cr}% CD=${r.cd}% VAMP=${r.vamp}`);
    }
    console.log("\nTop 3 by HP×DPS score:");
    rows.slice(0, 3).forEach((r, i) => console.log(`  ${i + 1}. ${r.name} (score ${Math.round(r.score / 1e6)}M)`));
}

report(seen, "MONARCHS");
report(guardians, "GUARDIANS");

// ===== BAND CHECK (v1.2.1) =====
// Verifies the MonHun-style hit bands produced by applyDynamicCounters:
//   player -> enemy baseline hit  ~8-13% hpMax  (hitsToKill ~8-13)
//   enemy -> player baseline hit  ~10-21% hpMax (hitsToDie ~5-10)
//   enemy crit (the "big hit")    ~40-65% hpMax
// PEN is shown separately: penetration is the designed breakthrough lever,
// so pen-effective hits legitimately land above the baseline band.
// Builds are calibrated to a "reasonably geared" player per floor so the
// band holds; `weak` marks a deliberately undergeared stress case where the
// low-side flag is EXPECTED (documents the 25% HP floor keeping fights finite).
const BUILDS = {
    early:    { stats: { hp: 1700,  hpMax: 1700,  atk: 500,   def: 200,   atkSpd: 1, critDmg: 50 }, eq: {}, bonus: {} },
    mid:      { stats: { hp: 5e5,   hpMax: 5e5,   atk: 5e4,   def: 2e4,   atkSpd: 1.5, critDmg: 150 }, eq: { atkPct: 30 }, bonus: {} },
    midhi:    { stats: { hp: 2e6,   hpMax: 2e6,   atk: 1e5,   def: 4e4,   atkSpd: 1.5, critDmg: 200 }, eq: { atkPct: 40 }, bonus: {} },
    late:     { stats: { hp: 5e6,   hpMax: 5e6,   atk: 3e5,   def: 1e5,   atkSpd: 2, critDmg: 300 }, eq: { atkPct: 60, normAtkPct: 40 }, bonus: { nAtk: 30 } },
    endgame:  { stats: { hp: 5e7,   hpMax: 5e7,   atk: 1e7,   def: 1e6,   atkSpd: 2.5, critDmg: 400 }, eq: { atkPct: 100, normAtkPct: 60, penPct: 40 }, bonus: { nAtk: 80 } },
    weak:     { stats: { hp: 5e4,   hpMax: 5e4,   atk: 2e3,   def: 1e3,   atkSpd: 1, critDmg: 80 }, eq: {}, bonus: {}, weak: true },
    tank:     { stats: { hp: 5e6,   hpMax: 5e6,   atk: 5e4,   def: 2.5e6, atkSpd: 1.5, critDmg: 100 }, eq: { atkPct: 20 }, bonus: {}, lowDps: true },
};

function bandCheck(floor, buildName) {
    const b = BUILDS[buildName];
    dungeon.progress.floor = floor;
    Object.assign(player.stats, b.stats);
    player.equippedStats = { ...(b.eq || {}) };
    player.bonusStats = { ...(b.bonus || {}) };

    const atkPct = (player.equippedStats.atkPct || 0)
        + Math.min(200, (player.bonusStats.nAtk || 0) + (player.equippedStats.normAtkPct || 0) + (player.equippedStats.secretAtk || 0));
    const penF = 1 - Math.min(90, player.equippedStats.penPct || 0) / 100;
    const pHit = player.stats.atk * (1 + atkPct / 100);

    const rows = [];
    const conds = [undefined, "guardian", "sboss"];
    for (const cond of conds) {
        for (let i = 0; i < 25; i++) {
            T.generateRandomEnemy(cond);
            const e = T.enemy().stats;
            const estHit = pHit * (player.stats.atk / (player.stats.atk + e.def));
            const estHitPen = pHit * (player.stats.atk / (player.stats.atk + e.def * penF));
            const eHit = e.atk * (e.atk / (e.atk + player.stats.def));
            const eCrit = eHit * (1 + e.critDmg / 100);
            rows.push({
                cond: cond || "normal",
                pRatio: estHit / e.hpMax,
                pRatioPen: estHitPen / e.hpMax,
                eRatio: eHit / player.stats.hpMax,
                eCritRatio: eCrit / player.stats.hpMax,
                cr: e.critRate,
            });
        }
    }
    const stats = (k) => {
        const v = rows.map(r => r[k]).sort((a, b) => a - b);
        return { min: v[0], med: v[Math.floor(v.length / 2)], max: v[v.length - 1] };
    };
    const fmt = (s) => `${(s.min * 100).toFixed(1)}-${(s.max * 100).toFixed(1)}% (med ${(s.med * 100).toFixed(1)}%)`;
    const p = stats("pRatio"), pp = stats("pRatioPen"), eh = stats("eRatio"), ec = stats("eCritRatio");
    const flags = [];
    if (p.max > 0.20) flags.push("player-hit too high");
    if (p.min < 0.04) flags.push((b.weak || b.lowDps) ? "player-hit low (expected: undergeared/low-dps)" : "player-hit too low");
    if (eh.max > 0.30) flags.push("enemy-hit too high");
    if (ec.max > 0.80) flags.push("enemy-crit too high");
    console.log(`\n[band] floor ${String(floor).padEnd(4)} build ${buildName.padEnd(8)} (${rows.length} samples)`);
    console.log(`  P->E base hit : ${fmt(p)}   hitsToKill ~${(1 / p.med).toFixed(1)}`);
    console.log(`  P->E w/ PEN   : ${fmt(pp)}   (breakthrough lever)`);
    console.log(`  E->P base hit : ${fmt(eh)}   hitsToDie ~${(1 / eh.med).toFixed(1)}`);
    console.log(`  E->P crit hit : ${fmt(ec)}   critRate med ${stats("cr").med.toFixed(0)}%`);
    if (flags.length) console.log(`  !! OUT OF BAND: ${flags.join(", ")}`);
}

for (const [floor, build] of [[5, "early"], [45, "mid"], [105, "midhi"], [145, "late"], [185, "endgame"], [950, "endgame"], [105, "weak"], [105, "tank"], [950, "tank"]]) {
    bandCheck(floor, build);
}

process.exit(0);
