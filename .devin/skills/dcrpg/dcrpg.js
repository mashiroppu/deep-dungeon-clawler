// dcrpg.js — ダンジョンクローラーRPG開発のための決定的ライブラリ。
// 依存ゼロ・単一ファイル。Node.js 専用（ブラウザ非対応）。
//
// 領域（このゲーム特化の3部門）:
//   RNG       決定的乱数・重み付き抽選（ゲームの戦利品/イベント抽選と同じ方式）
//   LOOT      レアリティ階層ロール・アフィックス抽選・分布シミュレーション
//   COMBAT    ダメージ分散・クリット・装甲軽減・DPS期待値・帯検証
//
// 【重要】このゲームの実機構検証はライブラリよりミラーハーネスが正:
//   sim/simharness.js が実コードをそのまま回す（再実装ズレの教訓 — SKILL.md 参照）。
//   このライブラリはゲーム非依存の汎用計算・プロトタイピング・分布検証用。
//
// グリッド系（BSPダンジョン生成・A*・FOV）は dcrpg-grid.js に分離。
// このゲームにはグリッドマップが存在しないため、次作 miasmacitadel 用の
// 将来資産として独立管理している。
//
// 設計原則:
//   - 全て seed 決定的。同じ seed で同じ結果（テスト可能・再現可能）
//   - 不正な入力は fail-fast（NaN を静かに蔓延させない）
//   - 数値は全て検証可能な形で返す

"use strict";

const zlib = require("zlib");

// RNG — 決定的乱数
// ============================================================

// mulberry32: 32bit seed → [0,1) の一様乱数生成器。
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// seed から RNG オブジェクトを作る。全APIの入口。
function makeRng(seed) {
    if (!Number.isFinite(seed)) throw new Error("makeRng: seed は有限数であること");
    const next = mulberry32(seed);
    return {
        next,                                    // [0,1)
        range: (min, max) => min + next() * (max - min),
        int: (min, max) => Math.floor(min + next() * (max - min + 1)), // 両端含む
        chance: (p) => next() < p,
        pick: (arr) => {
            if (!Array.isArray(arr) || arr.length === 0) throw new Error("rng.pick: 空配列");
            return arr[Math.floor(next() * arr.length)];
        },
        shuffle: (arr) => {
            const a = arr.slice();
            for (let i = a.length - 1; i > 0; i--) {
                const j = Math.floor(next() * (i + 1));
                [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
        },
        // 重み付き抽選: entries = [{w: 重み, ...}], 選ばれた entry を返す。
        // ゲームのイベント抽選 {blessing:1, enemy:2, nothing:4} と同じ発想。
        weighted: (entries) => {
            if (!Array.isArray(entries) || entries.length === 0) throw new Error("rng.weighted: 空配列");
            let total = 0;
            for (const e of entries) {
                if (!(e.w > 0)) throw new Error("rng.weighted: 重みは正であること");
                total += e.w;
            }
            let roll = next() * total;
            for (const e of entries) {
                roll -= e.w;
                if (roll < 0) return e;
            }
            return entries[entries.length - 1]; // 浮動小数点の端数対策
        },
    };
}
// ============================================================
// LOOT — 戦利品・レアリティ・アフィックス
// deep-dungeon-clawler の実装（equipment.js）を一般化したもの。
// ============================================================

// レアリティ階層ロール。chances = { Common: 55, Uncommon: 25, ... } の
// 累積抽選。重みは合計値で正規化される（比率だけが意味を持つ）。
// 注意: ゲームの実装は合計1未満だと「何も出ない」を経て Common にfallbackする
// 異常系挙動があるが、こちらは常に正規化する一般化モデル。正常系では一致。
// 戻り値: 選ばれたキー。
function rollRarity(chances, rng) {
    const entries = Object.entries(chances);
    if (!entries.length) throw new Error("rollRarity: 空のテーブル");
    let total = 0;
    for (const [, v] of entries) {
        if (!(v >= 0)) throw new Error("rollRarity: 確率は非負であること");
        total += v;
    }
    if (!(total > 0)) throw new Error("rollRarity: 合計が0");
    let roll = rng.next() * total;
    for (const [key, v] of entries) {
        roll -= v;
        if (roll < 0) return key;
    }
    return entries[entries.length - 1][0];
}

// アフィックス抽選。defs = [{key,label,min,max,w,pair?,hidden?}]（ゲームの
// AFFIXES と同形）。count 個を重複なしで選び、各値を min〜max でロール。
// pair 指定がある場合、ペア側も同時ロールして返す。
// 戻り値: [{key,label,value,pair?}] — value は小数2桁に丸め。
function rollAffixes(defs, count, rng, opts) {
    if (!Array.isArray(defs) || !defs.length) throw new Error("rollAffixes: 空の定義");
    if (!(count >= 0)) throw new Error("rollAffixes: count は非負であること");
    const pool = defs.filter(d => !d.hidden || !(opts && opts.excludeHidden));
    const n = Math.min(count, pool.length);
    const chosen = [];
    const available = pool.slice();
    for (let i = 0; i < n; i++) {
        const entry = rng.weighted(available);
        available.splice(available.indexOf(entry), 1); // 重複なし
        const round2 = (v) => Math.round(v * 100) / 100;
        const affix = {
            key: entry.key, label: entry.label,
            value: round2(rng.range(entry.min, entry.max)),
        };
        if (entry.pair) {
            affix.pair = {
                key: entry.pair.key, label: entry.pair.label,
                value: round2(rng.range(entry.pair.min, entry.pair.max)),
            };
        }
        chosen.push(affix);
    }
    return chosen;
}

// 分布シミュレーション: テーブル抽選を n 回実行し、各キーの出現回数と
// 実測確率を返す。バランス検証（「Legendary は本当に1%か」）に使う。
// 戻り値: { counts, probs, n, seed }
function simulateTable(chances, n, seed) {
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 100) {
        throw new Error("simulateTable: n は100以上の整数でないと統計的に意味をなさない");
    }
    const rng = makeRng(seed);
    const counts = {};
    for (const key of Object.keys(chances)) counts[key] = 0;
    for (let i = 0; i < n; i++) counts[rollRarity(chances, rng)]++;
    const probs = {};
    for (const key of Object.keys(counts)) probs[key] = counts[key] / n;
    return { counts, probs, n, seed };
}

// ============================================================
// COMBAT — 戦闘数学
// ゲームの「帯」思想: キャップで潰すのではなく生成時パラメータで
// 成り行きに収める。この関数群は「収まっているか」の検証器具。
// ============================================================

// ±variance% の分散ロール。variance=0.1 なら 0.9x〜1.1x。
function dmgRoll(base, variance, rng) {
    if (!(base >= 0)) throw new Error("dmgRoll: base は非負であること");
    if (!(variance >= 0)) throw new Error("dmgRoll: variance は非負であること");
    if (variance > 1) throw new Error("dmgRoll: variance > 1 はダメージが負になりうるので禁止");
    return base * (1 - variance + rng.next() * variance * 2);
}

// 装甲軽減。2モデル:
//   "linear":      reduction = def/(def+K) 的な逓減を避けた単純割合（def%軽減、capあり）
//   "diminishing": reduction = def / (def + K) — 積み上げほど効率が落ちる標準型
// pen（貫通%）は def を割引いてから適用。戻り値: 実ダメージ。
function mitigate(raw, def, opts) {
    if (!(raw >= 0)) throw new Error("mitigate: raw は非負であること");
    if (!(def >= 0)) throw new Error("mitigate: def は非負であること");
    const o = opts || {};
    const pen = Math.min(Math.max(o.pen || 0, 0), 100);
    const effDef = def * (1 - pen / 100);
    const model = o.model || "diminishing";
    let reduction;
    if (model === "linear") {
        const cap = o.cap ?? 75; // % 上限
        reduction = Math.min(effDef, cap) / 100;
    } else if (model === "diminishing") {
        const K = o.K ?? 100;
        reduction = effDef / (effDef + K);
    } else {
        throw new Error("mitigate: unknown model " + model);
    }
    return raw * (1 - reduction);
}

// 1撃のダメージを総合ロール: 分散→クリット判定→軽減。
// critRate は 100 でクランプ（100超は常時クリット。expectedHit と一貫）。
// 戻り値: { dmg, crit, raw }
function rollHit(atk, opts, rng) {
    const o = opts || {};
    const variance = o.variance ?? 0.1;
    let dmg = dmgRoll(atk, variance, rng);
    let crit = false;
    const critP = Math.min(o.critRate || 0, 100) / 100;
    if (critP > 0 && rng.chance(critP)) {
        crit = true;
        dmg *= (o.critDmg ?? 150) / 100;
    }
    const raw = dmg;
    if (o.def > 0) dmg = mitigate(dmg, o.def, o);
    return { dmg, crit, raw };
}

// 解析的期待値（乱数なし・瞬時）: 1撃の期待ダメージ。
// crit は乗算、分散は対称なので期待値に影響しない、軽減は確定値。
// critRate は rollHit と同じく 100 でクランプ（外挿しない）。
function expectedHit(atk, opts) {
    const o = opts || {};
    let e = atk;
    const critR = Math.min(o.critRate || 0, 100);
    if (critR > 0) {
        const cm = (o.critDmg ?? 150) / 100;
        e = atk * (1 + (critR / 100) * (cm - 1));
    }
    if (o.def > 0) e = mitigate(e, o.def, o);
    return e;
}

// モンテカルロ・シミュレーション: n 回の攻撃を振り、分布の要約を返す。
// 「帯に収まるか」の検証: max/mean 比・percentile を見る。
// 戻り値: { mean, min, max, p50, p95, p99, maxToMean, samples? }
function simulateHits(atk, opts, n, seed) {
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 100) {
        throw new Error("simulateHits: n は100以上の整数であること");
    }
    const rng = makeRng(seed);
    const samples = [];
    for (let i = 0; i < n; i++) samples.push(rollHit(atk, opts, rng).dmg);
    samples.sort((a, b) => a - b);
    // percentile は floor(p*(n-1)) — p0=最小、p1=最大に正確に対応する方式
    const pct = (p) => samples[Math.floor(p * (n - 1))];
    const mean = samples.reduce((a, b) => a + b, 0) / n;
    return {
        mean, min: samples[0], max: samples[n - 1],
        p50: pct(0.5), p95: pct(0.95), p99: pct(0.99),
        maxToMean: mean > 0 ? samples[n - 1] / mean : 0, // atk=0 では 0/0=NaN になるのを防ぐ
    };
}

// DPS シミュレーション: 攻撃速度 atkSpd（秒/撃）で durationSec 間戦った
// 総ダメージとDPS分布。命中率100%前提（このゲームの味方攻撃は常時命中）。
//
// 端点規約: 攻撃は t=atkSpd, 2*atkSpd, ... に発生し、t <= durationSec を含む
// （durationSec ちょうどの攻撃はカウントする）。浮動小数点対策として
// 時間加算ループ+epsilon で数える — 0.3/0.1 が 2.999… になる罠で1撃欠落する
// バグがあったため除算 floor 方式は使わない。
//
// 注意: atkSpd の単位は「秒/撃」。ゲームの player.stats.atkSpd は「撃/秒」
// （combat.js で 1000/atkSpd ms 間隔）なので、ゲーム値を渡す時は逆数に変換すること。
function simulateDps(atk, opts, durationSec, seed) {
    const o = opts || {};
    const atkSpd = o.atkSpd ?? 1.0;
    if (!(atkSpd > 0)) throw new Error("simulateDps: atkSpd は正であること");
    if (!(durationSec > 0)) throw new Error("simulateDps: durationSec は正であること");
    const rng = makeRng(seed);
    const EPS = 1e-9;
    let hits = 0;
    for (let t = atkSpd; t <= durationSec + EPS; t += atkSpd) hits++;
    let total = 0, crits = 0;
    for (let i = 0; i < hits; i++) {
        const r = rollHit(atk, o, rng);
        total += r.dmg;
        if (r.crit) crits++;
    }
    return { total, dps: total / durationSec, hits, crits, critRateActual: hits ? crits / hits : 0 };
}

// ============================================================
module.exports = {
    // RNG
    mulberry32, makeRng,
    // LOOT
    rollRarity, rollAffixes, simulateTable,
    // COMBAT
    dmgRoll, mitigate, rollHit, expectedHit, simulateHits, simulateDps,
};
