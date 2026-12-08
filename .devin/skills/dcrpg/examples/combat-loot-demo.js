// combat-loot-demo.js — 戦闘数学と戦利品分布の数値検証サンプル。
// 実行: node examples/combat-loot-demo.js
// 「帯に収まるか」を数値で確認するワークフローの実例（ゲームのバランス思想に対応）。
"use strict";
const dc = require("../dcrpg.js");

console.log("=== 1. レアリティ分布: テーブル通りに出るか ===");
// deep-dungeon-clawler equipment.js rarityChances の実デフォルト（0.7/0.2/0.04…を%表記に換算）
const chances = { Common: 70, Uncommon: 20, Rare: 4, Epic: 3, Legendary: 2, Heirloom: 1 };
const sim = dc.simulateTable(chances, 10000, 42);
for (const [k, v] of Object.entries(sim.probs)) {
    const expected = chances[k] / 100;
    const actual = v;
    const marker = Math.abs(actual - expected) < expected * 0.5 ? "OK" : "CHECK";
    console.log(`  ${k.padEnd(10)} expected ${(expected * 100).toFixed(1)}%  actual ${(actual * 100).toFixed(1)}%  ${marker}`);
}

console.log("\n=== 2. アフィックス抽選: ゲームの AFFIXES 形式そのまま ===");
const AFFIXES = [
    { key: "atkPct", label: "ATK", min: 4, max: 10, w: 3 },
    { key: "hpPct", label: "HP", min: 5, max: 12, w: 3 },
    { key: "critRate", label: "C.RATE", min: 1, max: 6, w: 2 },
    { key: "penPct", label: "PEN", min: 1, max: 5, w: 1 },
    { key: "hpTradeDmg", label: "TRIAL", min: 8, max: 20, w: 0.35, pair: { key: "hpRegen", label: "REGEN", min: 0.3, max: 2 } },
];
const rng = dc.makeRng(7);
for (let i = 0; i < 3; i++) {
    console.log("  drop" + i + ":", JSON.stringify(dc.rollAffixes(AFFIXES, 3, rng)));
}

console.log("\n=== 3. ダメージ帯の検証: 「敵→P ~15%」に収まるか ===");
// ゲームの帯思想: キャップで潰さずパラメータで成り行きに収める設計の検証器具。
// 敵ATK=200、プレイヤーHP=1000、DEF=80（逓減K=100）の時の1撃分布
const hits = dc.simulateHits(200, { variance: 0.1, critRate: 15, critDmg: 160, def: 80, K: 100 }, 5000, 42);
console.log(`  mean ${hits.mean.toFixed(1)}  p95 ${hits.p95.toFixed(1)}  max ${hits.max.toFixed(1)}  maxToMean ${hits.maxToMean.toFixed(2)}`);
console.log(`  HP=1000に対する割合: mean ${(hits.mean / 10).toFixed(1)}%  max ${(hits.max / 10).toFixed(1)}%`);
console.log(hits.max / 10 <= 15 ? "  → 帯（~15%）内に収まっている" : "  → 帯を超過: パラメータか防御側の見直しが必要");

console.log("\n=== 4. 貫通の突破効果: PEN が帯の突破手段として機能するか ===");
const noPen = dc.expectedHit(200, { def: 80, K: 100 });
const withPen = dc.expectedHit(200, { def: 80, K: 100, pen: 30 });
console.log(`  pen0%: ${noPen.toFixed(1)}  pen30%: ${withPen.toFixed(1)}  (+${((withPen / noPen - 1) * 100).toFixed(0)}%)`);

console.log("\n=== 5. DPS シミュレーション: 殲滅時間の見積もり ===");
const dps = dc.simulateDps(150, { atkSpd: 0.8, variance: 0.1, critRate: 20, critDmg: 180, def: 50, K: 100 }, 30, 11);
console.log(`  30秒で ${dps.hits} 撃、総ダメージ ${dps.total.toFixed(0)}、DPS ${dps.dps.toFixed(1)}、実測crit率 ${(dps.critRateActual * 100).toFixed(1)}%`);
console.log(`  HP1500の敵の殲滅目安: ${(1500 / dps.dps).toFixed(1)} 秒`);

console.log("\n=== 6. 解析的期待値との照合（モンテカルロの健全性） ===");
const analytic = dc.expectedHit(150, { critRate: 20, critDmg: 180, def: 50, K: 100 });
const montecarlo = dc.simulateHits(150, { variance: 0, critRate: 20, critDmg: 180, def: 50, K: 100 }, 10000, 42);
console.log(`  analytic ${analytic.toFixed(2)}  montecarlo ${montecarlo.mean.toFixed(2)}  誤差 ${(Math.abs(montecarlo.mean - analytic) / analytic * 100).toFixed(1)}%`);
