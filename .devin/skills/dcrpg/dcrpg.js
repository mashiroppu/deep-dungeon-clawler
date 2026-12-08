// dcrpg.js — ダンジョンクローラー/ローグライク開発のための決定的ライブラリ。
// 依存ゼロ・単一ファイル。Node.js 専用（ブラウザ非対応）。
//
// 領域:
//   RNG       決定的乱数・重み付き抽選（ゲームの戦利品/イベント抽選と同じ方式）
//   DUNGEON   BSP部屋+通路 / セルオートマトン洞窟（接続保証つき）
//   LOOT      レアリティ階層ロール・アフィックス抽選・分布シミュレーション
//   COMBAT    ダメージ分散・クリット・装甲軽減・DPS期待値・帯検証
//   GRID      A*経路探索・BFS範囲・shadowcasting視界
//   OUTPUT    ASCII/PNG出力（生成物の目視検証用）
//
// 設計原則:
//   - 全て seed 決定的。同じ seed で同じ結果（テスト可能・再現可能）
//   - 不正な入力は fail-fast（NaN を静かに蔓延させない）
//   - 数値は全て検証可能な形で返す（分布・接続性・経路長）
//
// PNGエンコーダは fxdraw.js と同一実装を複製（単一ファイル哲学のため意図的）。
"use strict";

const zlib = require("zlib");

// ============================================================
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
// DUNGEON — ダンジョン生成
// グリッド表現: 0=壁, 1=床（部屋）, 2=床（通路）
// ============================================================

function makeGrid(w, h, fill) {
    if (!(w >= 8) || !(h >= 8)) throw new Error("makeGrid: w,h は8以上であること");
    const g = [];
    for (let y = 0; y < h; y++) g.push(new Array(w).fill(fill));
    return g;
}

const inBounds = (g, x, y) => x >= 0 && y >= 0 && x < g[0].length && y < g.length;

// L字通路を掘る。x1,y1 → x2,y2。水平優先か垂直優先かは rng で決める。
function carveCorridor(grid, x1, y1, x2, y2, rng, tile = 2) {
    const hFirst = rng ? rng.chance(0.5) : true;
    const carveH = (xa, xb, y) => {
        for (let x = Math.min(xa, xb); x <= Math.max(xa, xb); x++) {
            if (inBounds(grid, x, y) && grid[y][x] === 0) grid[y][x] = tile;
        }
    };
    const carveV = (ya, yb, x) => {
        for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) {
            if (inBounds(grid, x, y) && grid[y][x] === 0) grid[y][x] = tile;
        }
    };
    if (hFirst) { carveH(x1, x2, y1); carveV(y1, y2, x2); }
    else { carveV(y1, y2, x1); carveH(x1, x2, y2); }
}

// BSP（二分分割）で部屋+通路のダンジョンを生成。
// opts: { w, h, seed, minRoom=4, maxDepth=5, corridorWide=false }
// 戻り値: { grid, rooms: [{x,y,w,h,cx,cy}], seed }
function genBSPDungeon(opts) {
    const { w, h, seed } = opts || {};
    if (!(w >= 16) || !(h >= 16)) throw new Error("genBSPDungeon: w,h は16以上推奨（最低でも部屋+壁が入る大きさ）");
    const rng = makeRng(seed);
    const minRoom = opts.minRoom || 4;
    const maxDepth = opts.maxDepth || 5;
    const grid = makeGrid(w, h, 0);
    const rooms = [];

    // BSP分割: 領域を再帰的に二分し、葉ノードに部屋を作る
    const leaves = [];
    const split = (x, y, rw, rh, depth) => {
        if (depth >= maxDepth || rw < minRoom * 2 + 4 || rh < minRoom * 2 + 4) {
            leaves.push({ x, y, w: rw, h: rh });
            return;
        }
        const horizontal = rw < rh ? true : (rh < rw ? false : rng.chance(0.5));
        if (horizontal) {
            const cut = rng.int(Math.floor(rh * 0.35), Math.floor(rh * 0.65));
            split(x, y, rw, cut, depth + 1);
            split(x, y + cut, rw, rh - cut, depth + 1);
        } else {
            const cut = rng.int(Math.floor(rw * 0.35), Math.floor(rw * 0.65));
            split(x, y, cut, rh, depth + 1);
            split(x + cut, y, rw - cut, rh, depth + 1);
        }
    };
    split(0, 0, w, h, 0);

    // 各葉に部屋を配置（葉より1〜2マス小さく）。葉に収まらない場合は
    // minRoom より小さくても葉内に収める — 無理に minRoom を確保すると
    // 部屋が葉をはみ出し、隣接葉の部屋と重なりうる（レビュー指摘で修正）
    for (const leaf of leaves) {
        const maxRw = leaf.w - 2, maxRh = leaf.h - 2;
        if (maxRw < 2 || maxRh < 2) continue; // 葉が小さすぎる → 部屋なし
        const rw = rng.int(Math.min(minRoom, maxRw), maxRw);
        const rh = rng.int(Math.min(minRoom, maxRh), maxRh);
        const rx = rng.int(leaf.x + 1, leaf.x + leaf.w - rw - 1);
        const ry = rng.int(leaf.y + 1, leaf.y + leaf.h - rh - 1);
        if (rx + rw > w - 1 || ry + rh > h - 1) continue;
        for (let yy = ry; yy < ry + rh; yy++)
            for (let xx = rx; xx < rx + rw; xx++) grid[yy][xx] = 1;
        rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) });
    }

    // 部屋同士を接続: 隣接リストを乱択スパニングツリー状に接続
    // （全接続だと通路だらけになる。部屋数-1 本 + 少数の環で自然に見える）
    if (rooms.length > 1) {
        const connected = new Set([0]);
        const order = rng.shuffle(rooms.map((_, i) => i).slice(1));
        for (const idx of order) {
            // 既接続の部屋の中から最も近いものに繋ぐ
            let best = null, bestD = Infinity;
            for (const ci of connected) {
                const d = Math.abs(rooms[ci].cx - rooms[idx].cx) + Math.abs(rooms[ci].cy - rooms[idx].cy);
                if (d < bestD) { bestD = d; best = ci; }
            }
            carveCorridor(grid, rooms[idx].cx, rooms[idx].cy, rooms[best].cx, rooms[best].cy, rng);
            connected.add(idx);
        }
        // 環を1〜2本追加（行き止まりの少ない探索感のため）
        const loops = Math.min(2, Math.floor(rooms.length / 4));
        for (let i = 0; i < loops; i++) {
            const a = rng.int(0, rooms.length - 1), b = rng.int(0, rooms.length - 1);
            if (a !== b) carveCorridor(grid, rooms[a].cx, rooms[a].cy, rooms[b].cx, rooms[b].cy, rng);
        }
    }
    return { grid, rooms, seed };
}

// セルオートマトンで洞窟を生成。接続保証: 最大連結成分のみ残し、
// 孤立した小領域は通路で接続する。
// opts: { w, h, seed, fillProb=0.45, steps=5, birthLim=4, deathLim=3 }
function genCaveDungeon(opts) {
    const { w, h, seed } = opts || {};
    if (!(w >= 16) || !(h >= 16)) throw new Error("genCaveDungeon: w,h は16以上推奨");
    const rng = makeRng(seed);
    const fillProb = opts.fillProb ?? 0.45;
    const steps = opts.steps ?? 5;
    const birthLim = opts.birthLim ?? 4;
    const deathLim = opts.deathLim ?? 3;
    let grid = makeGrid(w, h, 0);

    // 初期ランダム充填（外周は壁固定）
    for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++)
            grid[y][x] = rng.chance(fillProb) ? 1 : 0;

    const countWalls = (g, x, y) => {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx, ny = y + dy;
            if (!inBounds(g, nx, ny) || g[ny][nx] === 0) n++;
        }
        return n;
    };

    // セルオートマトン反復（出生/生存ルールで形状を平滑化）
    for (let s = 0; s < steps; s++) {
        const next = makeGrid(w, h, 0);
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            const walls = countWalls(grid, x, y);
            if (grid[y][x] === 1) next[y][x] = walls < deathLim ? 0 : 1;
            else next[y][x] = walls > birthLim ? 1 : 0;
        }
        grid = next;
    }

    // 接続保証: 連結成分を列挙し、最大成分以外を埋めるか接続する
    const regions = findRegions(grid);
    if (regions.length > 1) {
        regions.sort((a, b) => b.length - a.length);
        const main = new Set(regions[0].map(p => p.x + "," + p.y));
        // 重要: 先に全ての小領域を埋めてから通路を掘る。逆順だと、掘った通路が
        // たまたま小領域のセルを経由していた場合に、後の埋め戻しで通路が切断される
        // （seed 11 で実際に発生したバグ。通路掘削は 0→1 への変換なので、途中の
        // 既存床セルに依存した経路が埋められると繋がらない）
        const threshold = Math.max(6, w * h * 0.005);
        for (let r = 1; r < regions.length; r++) {
            if (regions[r].length < threshold) {
                for (const p of regions[r]) grid[p.y][p.x] = 0;
            }
        }
        for (let r = 1; r < regions.length; r++) {
            const reg = regions[r];
            if (reg.length >= threshold) {
                // 十分大きい孤立領域は最大成分の最近点へ通路を掘る
                const pa = reg[Math.floor(reg.length / 2)];
                let best = null, bestD = Infinity;
                for (const key of main) {
                    const [mx, my] = key.split(",").map(Number);
                    const d = Math.abs(mx - pa.x) + Math.abs(my - pa.y);
                    if (d < bestD) { bestD = d; best = { x: mx, y: my }; }
                }
                carveCorridor(grid, pa.x, pa.y, best.x, best.y, rng, 1);
            }
        }
    }
    return { grid, seed };
}

// 床（1 or 2）の連結成分を列挙。戻り値: [[{x,y}...], ...]
function findRegions(grid) {
    const h = grid.length, w = grid[0].length;
    const seen = new Set();
    const regions = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if ((grid[y][x] !== 1 && grid[y][x] !== 2) || seen.has(x + "," + y)) continue;
        const region = [];
        const stack = [{ x, y }];
        seen.add(x + "," + y);
        while (stack.length) {
            const p = stack.pop();
            region.push(p);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = p.x + dx, ny = p.y + dy, key = nx + "," + ny;
                if (inBounds(grid, nx, ny) && (grid[ny][nx] === 1 || grid[ny][nx] === 2) && !seen.has(key)) {
                    seen.add(key);
                    stack.push({ x: nx, y: ny });
                }
            }
        }
        regions.push(region);
    }
    return regions;
}

// 生成グリッドの検証: 全床が1つの連結成分か（到達不能な部屋がないか）。
// ゲームに組み込む前の自動テストで使う。
// 注意: 床が1マスも無い退化マップは false（領域数0は「接続済み」ではない）。
function isFullyConnected(grid) {
    return findRegions(grid).length === 1;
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
// GRID — 経路探索・範囲・視界
// ============================================================

// A*経路探索。grid: 0=通行不可, 非0=通行可（コストは一律1）。
// 戻り値: [{x,y}...] 開始→ Goal の経路。見つからなければ null。
function astar(grid, start, goal, opts) {
    if (!inBounds(grid, start.x, start.y) || !inBounds(grid, goal.x, goal.y)) {
        throw new Error("astar: start/goal が範囲外");
    }
    if (grid[start.y][start.x] === 0) throw new Error("astar: start が通行不可マス");
    const o = opts || {};
    const diagonal = !!o.diagonal;
    const dirs = diagonal
        ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
        : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const key = (x, y) => x + "," + y;
    const h = (x, y) => diagonal
        ? Math.max(Math.abs(x - goal.x), Math.abs(y - goal.y))
        : Math.abs(x - goal.x) + Math.abs(y - goal.y);
    // open リストは毎ループ全ソートする簡易実装（O(n² log n) だが、
    // ローグライクの小〜中グリッドでは十分。大きい場合はバイナリヒープに差し替えること）。
    // 同一ノードの重複エントリは closed で捨てる。ヒューリスティックは
    // admissible/consistent なので最初の展開が最適（BFS照合86件で検証済み）。
    // 斜め移動の角抜け: 直交する両隣が「両方」壁の時のみ禁止（片側だけの壁は通れる）
    const open = [{ x: start.x, y: start.y, g: 0, f: h(start.x, start.y) }];
    const gScore = new Map([[key(start.x, start.y), 0]]);
    const cameFrom = new Map();
    const closed = new Set();
    while (open.length) {
        open.sort((a, b) => a.f - b.f);
        const cur = open.shift();
        const ck = key(cur.x, cur.y);
        if (cur.x === goal.x && cur.y === goal.y) {
            const path = [{ x: cur.x, y: cur.y }];
            let k = ck;
            while (cameFrom.has(k)) {
                const prev = cameFrom.get(k);
                path.unshift(prev);
                k = key(prev.x, prev.y);
            }
            return path;
        }
        if (closed.has(ck)) continue;
        closed.add(ck);
        for (const [dx, dy] of dirs) {
            const nx = cur.x + dx, ny = cur.y + dy, nk = key(nx, ny);
            if (!inBounds(grid, nx, ny) || grid[ny][nx] === 0 || closed.has(nk)) continue;
            // 斜め移動の角抜け禁止: 両隣が壁なら斜めに行けない
            if (diagonal && dx !== 0 && dy !== 0) {
                if (grid[cur.y][nx] === 0 && grid[ny][cur.x] === 0) continue;
            }
            const ng = cur.g + (dx !== 0 && dy !== 0 ? 1.414 : 1);
            if (ng < (gScore.get(nk) ?? Infinity)) {
                gScore.set(nk, ng);
                cameFrom.set(nk, { x: cur.x, y: cur.y });
                open.push({ x: nx, y: ny, g: ng, f: ng + h(nx, ny) });
            }
        }
    }
    return null;
}

// BFS で範囲内の全マスを列挙（範囲攻撃・移動可能範囲の表示用）。
// 戻り値: [{x,y,dist}...]（dist昇順ではない。必要ならソートすること）
function bfsRange(grid, start, range) {
    if (!inBounds(grid, start.x, start.y)) throw new Error("bfsRange: start が範囲外");
    const out = [];
    const seen = new Set([start.x + "," + start.y]);
    const queue = [{ x: start.x, y: start.y, dist: 0 }];
    while (queue.length) {
        const cur = queue.shift();
        if (cur.dist > 0) out.push(cur);
        if (cur.dist >= range) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cur.x + dx, ny = cur.y + dy, key = nx + "," + ny;
            if (inBounds(grid, nx, ny) && grid[ny][nx] !== 0 && !seen.has(key)) {
                seen.add(key);
                queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
            }
        }
    }
    return out;
}

// 視界（FOV）— レイキャスト方式。grid: 0=不透明（壁）, 非0=透明。
// 戻り値: Set("x,y") — 見えるマス（自分のマス+床に隣接する壁面を含む）。
//
// 実装メモ: 古典的な再帰shadowcastingは斜め漏れ・非対称のバグを起こしやすく、
// 実際に初版は参照実装との照合で60テスト3490セル不一致だったため差し替えた。
// こちらは「中心からの稠密ステップで中間セルに壁がないか」を全マスに検査する
// 正しさ優先の実装。計算量は O(radius³) なので radius≦20 程度まで実用的。
// 対称性（AからBが見える⇔BからAが見える）は厳密には保たない点に注意。
function shadowcastFOV(grid, ox, oy, radius) {
    if (!inBounds(grid, ox, oy)) throw new Error("shadowcastFOV: 原点が範囲外");
    if (!(radius >= 1)) throw new Error("shadowcastFOV: radius は正であること");
    if (!Number.isInteger(radius) || !Number.isInteger(ox) || !Number.isInteger(oy)) {
        throw new Error("shadowcastFOV: radius/座標は整数であること（非整数だと存在しないセルキーを返す）");
    }
    const visible = new Set([ox + "," + oy]);
    const x0 = Math.max(0, ox - radius), x1 = Math.min(grid[0].length - 1, ox + radius);
    const y0 = Math.max(0, oy - radius), y1 = Math.min(grid.length - 1, oy + radius);
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            if (x === ox && y === oy) continue;
            if ((x - ox) * (x - ox) + (y - oy) * (y - oy) > radius * radius) continue;
            // 中心→目標まで稠密にステップ（1マス移動あたり2サンプル）し、
            // 端点以外の中間セルに壁があれば遮蔽とみなす
            const steps = Math.max(Math.abs(x - ox), Math.abs(y - oy)) * 2;
            let blocked = false;
            for (let i = 1; i < steps; i++) {
                const t = i / steps;
                const sx = Math.round(ox + (x - ox) * t), sy = Math.round(oy + (y - oy) * t);
                if ((sx !== ox || sy !== oy) && (sx !== x || sy !== y) && grid[sy][sx] === 0) {
                    blocked = true;
                    break;
                }
            }
            if (!blocked) visible.add(x + "," + y);
        }
    }
    return visible;
}

// Bresenham 視線判定。両端点を除く中間セルに壁がなければ true。
// 端点を検査しないのは対称性のため（A→B と B→A で同じ結果）。
// 「壁そのものが見えるか」の判定には使えない — それは shadowcastFOV の役割。
function lineOfSight(grid, x1, y1, x2, y2) {
    if (!inBounds(grid, x1, y1) || !inBounds(grid, x2, y2)) {
        throw new Error("lineOfSight: 座標が範囲外");
    }
    let dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    const sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1;
    let err = dx - dy, x = x1, y = y1;
    while (!(x === x2 && y === y2)) {
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x += sx; }
        if (e2 < dx) { err += dx; y += sy; }
        if ((x !== x2 || y !== y2) && grid[y][x] === 0) return false;
    }
    return true;
}

// ============================================================
// OUTPUT — 検証用出力
// ============================================================

// グリッドをASCII文字列化。glyphs = { 0:"#", 1:".", 2:",", ... }。
// 生成物をターミナルで即確認するための最速手段。
function gridToASCII(grid, glyphs, overlay) {
    const g = Object.assign({ 0: "#", 1: ".", 2: "+" }, glyphs || {});
    const ov = new Map();
    if (overlay) for (const o of overlay) ov.set(o.x + "," + o.y, o.ch);
    const lines = [];
    for (let y = 0; y < grid.length; y++) {
        let line = "";
        for (let x = 0; x < grid[0].length; x++) {
            line += ov.get(x + "," + y) || g[grid[y][x]] || "?";
        }
        lines.push(line);
    }
    return lines.join("\n");
}

// ---- 自前PNGエンコーダ（fxdraw.js と同一実装の意図的複製） ----
function encodePNG(width, height, pixelFn) {
    if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) {
        throw new Error("encodePNG: width/height は正の整数であること");
    }
    const crcTable = [];
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
    }
    const crc32 = (buf) => {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    };
    const chunk = (type, data) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(td));
        return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; ihdr[9] = 6;
    const raw = Buffer.alloc(height * (1 + width * 4));
    for (let y = 0; y < height; y++) {
        const rowStart = y * (1 + width * 4);
        raw[rowStart] = 0;
        for (let x = 0; x < width; x++) {
            const [r, g, b, a] = pixelFn(x, y);
            const o = rowStart + 1 + x * 4;
            raw[o] = Math.max(0, Math.min(255, Math.round(r)));
            raw[o + 1] = Math.max(0, Math.min(255, Math.round(g)));
            raw[o + 2] = Math.max(0, Math.min(255, Math.round(b)));
            raw[o + 3] = Math.max(0, Math.min(255, Math.round(a)));
        }
    }
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        chunk("IHDR", ihdr),
        chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

// グリッドをPNG化。colors = { 0:[r,g,b], 1:[r,g,b], ... }、scale で拡大。
// overlay: [{x,y,color:[r,g,b]}] — 経路や起点の可視化用。
function renderGridPNG(grid, opts) {
    const o = opts || {};
    const scale = o.scale || 8;
    const colors = Object.assign({ 0: [30, 25, 35], 1: [120, 110, 100], 2: [90, 85, 80] }, o.colors || {});
    const w = grid[0].length, h = grid.length;
    const ov = new Map();
    if (o.overlay) for (const e of o.overlay) ov.set(e.x + "," + e.y, e.color);
    return encodePNG(w * scale, h * scale, (px, py) => {
        const gx = Math.floor(px / scale), gy = Math.floor(py / scale);
        const oc = ov.get(gx + "," + gy);
        const c = oc || colors[grid[gy][gx]] || [255, 0, 255];
        return [c[0], c[1], c[2], 255];
    });
}

// ============================================================
module.exports = {
    // RNG
    mulberry32, makeRng,
    // DUNGEON
    genBSPDungeon, genCaveDungeon, findRegions, isFullyConnected, carveCorridor, makeGrid,
    // LOOT
    rollRarity, rollAffixes, simulateTable,
    // COMBAT
    dmgRoll, mitigate, rollHit, expectedHit, simulateHits, simulateDps,
    // GRID
    astar, bfsRange, shadowcastFOV, lineOfSight,
    // OUTPUT
    gridToASCII, renderGridPNG, encodePNG,
};
