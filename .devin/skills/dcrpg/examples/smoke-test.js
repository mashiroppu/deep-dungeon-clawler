// smoke-test.js — dcrpg.js のエッジケース・不変条件の検証。
// 実行: node examples/smoke-test.js
// 「通るはず」ではなく実際に壊れうる箇所を狙う（fxdraw の smoke test と同じ哲学）。
"use strict";
const dc = require("../dcrpg.js");

let pass = 0, fail = 0;
const ok = (cond, name) => {
    if (cond) { pass++; }
    else { fail++; console.error("FAIL:", name); }
};
const throws = (fn, name) => {
    try { fn(); fail++; console.error("FAIL (例外が出なかった):", name); }
    catch (e) { pass++; }
};

// ---- RNG ----
{
    const r1 = dc.makeRng(42), r2 = dc.makeRng(42), r3 = dc.makeRng(43);
    ok(r1.next() === r2.next(), "rng: 同じseedで同じ値");
    ok(r1.next() !== r3.next() || dc.makeRng(42).next() !== dc.makeRng(43).next(), "rng: 異seedで異なる列");
    const r = dc.makeRng(1);
    let inRange = true;
    for (let i = 0; i < 1000; i++) {
        const v = r.int(3, 7);
        if (v < 3 || v > 7 || !Number.isInteger(v)) inRange = false;
    }
    ok(inRange, "rng.int: 範囲と整数性");
    throws(() => dc.makeRng(NaN), "rng: NaN seed で fail-fast");
    throws(() => r.pick([]), "rng.pick: 空配列で fail-fast");
    throws(() => r.weighted([{ w: 0 }]), "rng.weighted: 非正の重みで fail-fast");
    // weighted の分布: w=9:1 なら約9:1に
    const rw = dc.makeRng(99);
    let a = 0, b = 0;
    for (let i = 0; i < 2000; i++) rw.weighted([{ w: 9, id: "a" }, { w: 1, id: "b" }]).id === "a" ? a++ : b++;
    ok(a / b > 5 && a / b < 15, "rng.weighted: 9:1重みの分布 (実測 " + (a / b).toFixed(1) + ")");
    // shuffle は全要素を保持
    const sh = dc.makeRng(5).shuffle([1, 2, 3, 4, 5]);
    ok(sh.length === 5 && sh.slice().sort().join() === "1,2,3,4,5", "rng.shuffle: 要素保存");
}

// ---- DUNGEON ----
{
    // 複数seedで接続保証（これが最重要不変条件）
    let allConnected = true, bspFail = 0, caveFail = 0;
    for (let s = 0; s < 30; s++) {
        if (!dc.isFullyConnected(dc.genBSPDungeon({ w: 40, h: 24, seed: s }).grid)) { allConnected = false; bspFail++; }
        if (!dc.isFullyConnected(dc.genCaveDungeon({ w: 40, h: 24, seed: s }).grid)) { allConnected = false; caveFail++; }
    }
    ok(allConnected, `dungeon: 30seed全接続 (bspFail=${bspFail} caveFail=${caveFail})`);
    // 決定性
    const d1 = dc.genBSPDungeon({ w: 32, h: 20, seed: 77 });
    const d2 = dc.genBSPDungeon({ w: 32, h: 20, seed: 77 });
    ok(dc.gridToASCII(d1.grid) === dc.gridToASCII(d2.grid), "dungeon: 同seedで同一マップ");
    // 部屋が実際に存在する
    ok(d1.rooms.length >= 2, "dungeon: BSP部屋数 >= 2 (実測 " + d1.rooms.length + ")");
    // 床が最低限ある（全部壁生成は論外）
    let floor = 0;
    const cv = dc.genCaveDungeon({ w: 32, h: 20, seed: 3 }).grid;
    for (const row of cv) for (const t of row) if (t !== 0) floor++;
    ok(floor > 32 * 20 * 0.2, "dungeon: 洞窟の床面積 > 20% (実測 " + (floor / 640 * 100).toFixed(0) + "%)");
    throws(() => dc.genBSPDungeon({ w: 4, h: 4, seed: 1 }), "dungeon: 小さすぎるサイズで fail-fast");
}

// ---- LOOT ----
{
    const chances = { Common: 55, Uncommon: 25, Rare: 12, Epic: 6, Legendary: 2 };
    // 分布が概ねテーブル通りか（Legendary 2% → 1万回で 1.2〜3% に収まるはず）
    const sim = dc.simulateTable(chances, 10000, 42);
    ok(sim.probs.Legendary > 0.012 && sim.probs.Legendary < 0.03,
        "loot: Legendary実測 " + (sim.probs.Legendary * 100).toFixed(1) + "% ∈ [1.2%, 3%]");
    ok(sim.probs.Common > 0.50 && sim.probs.Common < 0.60,
        "loot: Common実測 " + (sim.probs.Common * 100).toFixed(1) + "% ∈ [50%, 60%]");
    throws(() => dc.rollRarity({}, dc.makeRng(1)), "loot: 空テーブルで fail-fast");
    throws(() => dc.rollRarity({ a: -1 }, dc.makeRng(1)), "loot: 負の確率で fail-fast");
    // アフィックス: 重複なし・値域内・pair展開
    const defs = [
        { key: "atkPct", label: "ATK", min: 4, max: 10, w: 3 },
        { key: "hpPct", label: "HP", min: 5, max: 12, w: 3 },
        { key: "hpTradeDmg", label: "TRIAL", min: 8, max: 20, w: 0.35, pair: { key: "hpRegen", label: "REGEN", min: 0.3, max: 2 } },
    ];
    const rng = dc.makeRng(11);
    let dupFree = true, inRangeAll = true, sawPair = false;
    for (let t = 0; t < 200; t++) {
        const out = dc.rollAffixes(defs, 2, rng);
        const keys = out.map(a => a.key);
        if (new Set(keys).size !== keys.length) dupFree = false;
        for (const a of out) {
            const def = defs.find(d => d.key === a.key);
            if (a.value < def.min - 1e-9 || a.value > def.max + 1e-9) inRangeAll = false;
            if (a.pair) sawPair = true;
        }
    }
    ok(dupFree, "loot: アフィックス重複なし");
    ok(inRangeAll, "loot: アフィックス値が min〜max 内");
    ok(sawPair, "loot: pair アフィックスが展開される");
    throws(() => dc.rollAffixes([], 1, rng), "loot: 空定義で fail-fast");
}

// ---- COMBAT ----
{
    // 分散: ±10% なら全サンプルが帯内
    const rng = dc.makeRng(8);
    let inBand = true;
    for (let i = 0; i < 1000; i++) {
        const v = dc.dmgRoll(100, 0.1, rng);
        if (v < 90 - 1e-9 || v > 110 + 1e-9) inBand = false;
    }
    ok(inBand, "combat: dmgRoll が ±10% 帯内");
    throws(() => dc.dmgRoll(-5, 0.1, rng), "combat: 負baseで fail-fast");
    // 逓減軽減: def=K でちょうど半減
    const half = dc.mitigate(100, 100, { model: "diminishing", K: 100 });
    ok(Math.abs(half - 50) < 1e-9, "combat: def=K でダメージ半減 (実測 " + half + ")");
    // 貫通100%で軽減ゼロ
    ok(Math.abs(dc.mitigate(100, 999, { pen: 100 }) - 100) < 1e-9, "combat: pen100%で軽減なし");
    // def=0 で素通し
    ok(Math.abs(dc.mitigate(77, 0, {}) - 77) < 1e-9, "combat: def0で素通し");
    // クリット期待値: 解析値と実測の一致
    const exp = dc.expectedHit(100, { critRate: 20, critDmg: 200 });
    ok(Math.abs(exp - 120) < 1e-9, "combat: 期待値解析 (crit20%/200% → 120、実測 " + exp + ")");
    const sim = dc.simulateHits(100, { critRate: 20, critDmg: 200, variance: 0 }, 5000, 42);
    ok(Math.abs(sim.mean - 120) < 3, "combat: 実測mean≈解析値 (実測 " + sim.mean.toFixed(1) + ")");
    // DPS: 攻撃速度に比例
    const dps1 = dc.simulateDps(100, { atkSpd: 1.0, variance: 0 }, 100, 5);
    const dps2 = dc.simulateDps(100, { atkSpd: 0.5, variance: 0 }, 100, 5);
    ok(Math.abs(dps2.dps / dps1.dps - 2) < 0.01, "combat: atkSpd半分でDPS2倍");
    throws(() => dc.mitigate(100, -1, {}), "combat: 負defで fail-fast");
    throws(() => dc.simulateHits(100, {}, 10, 1), "combat: 少なすぎるサンプルで fail-fast");
    // reviewer指摘の追加検証
    throws(() => dc.dmgRoll(100, 1.5, dc.makeRng(1)), "combat: variance>1 で fail-fast");
    throws(() => dc.simulateHits(100, {}, 100.5, 1), "combat: 非整数nで fail-fast");
    throws(() => dc.simulateHits(100, {}, Infinity, 1), "combat: Infinity n で fail-fast");
    throws(() => dc.simulateTable({ a: 1 }, 100.5, 1), "loot: 非整数nで fail-fast");
    // critRate>100 で解析と実測が一致（クランプ一貫性）
    const overCrit = dc.simulateHits(100, { variance: 0, critRate: 150, critDmg: 200 }, 1000, 9);
    ok(Math.abs(overCrit.mean - 200) < 1e-9, "combat: critRate150→常時crit (mean " + overCrit.mean + ")");
    ok(Math.abs(dc.expectedHit(100, { critRate: 150, critDmg: 200 }) - 200) < 1e-9, "combat: 解析値も100クランプ");
    // atk=0 で maxToMean が NaN にならない
    const zeroAtk = dc.simulateHits(0, { variance: 0 }, 100, 3);
    ok(Number.isFinite(zeroAtk.maxToMean), "combat: atk=0でmaxToMean有限");
    // DPS端点規約: 0.3秒/0.1秒撃 = 3撃（浮動小数点で欠落しない）
    const dpsEdge = dc.simulateDps(100, { atkSpd: 0.1, variance: 0 }, 0.3, 1);
    ok(dpsEdge.hits === 3, "combat: 0.3s/0.1s=3撃 (実測 " + dpsEdge.hits + ")");
}

// ---- GRID ----
{
    // 直線マップでのA*: 最短経路長が正確
    const g = dc.makeGrid(10, 10, 0);
    for (let y = 1; y < 9; y++) for (let x = 1; x < 9; x++) g[y][x] = 1;
    const path = dc.astar(g, { x: 1, y: 1 }, { x: 8, y: 8 });
    ok(path && path.length - 1 === 14, "grid: A*最短=14 (実測 " + (path ? path.length - 1 : "null") + ")");
    // 壁で完全に遮断 → null
    for (let y = 0; y < 10; y++) g[y][5] = 0;
    ok(dc.astar(g, { x: 1, y: 1 }, { x: 8, y: 8 }) === null, "grid: 遮断時にnull");
    // スタートが壁 → fail-fast
    throws(() => dc.astar(g, { x: 5, y: 1 }, { x: 8, y: 8 }), "grid: 壁スタートで fail-fast");
    // BFS: 範囲1で最大4マス
    const g2 = dc.makeGrid(9, 9, 0);
    for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) g2[y][x] = 1;
    ok(dc.bfsRange(g2, { x: 4, y: 4 }, 1).length === 4, "grid: bfs範囲1=4マス");
    // FOV: 開けた場所では自分+周囲が見える、壁の向こうは見えない
    const g3 = dc.makeGrid(12, 12, 0);
    for (let y = 1; y < 11; y++) for (let x = 1; x < 11; x++) g3[y][x] = 1;
    for (let y = 1; y < 11; y++) g3[y][6] = 0; // 中央の壁
    g3[5][6] = 1; // 1マスだけ開口
    const fov = dc.shadowcastFOV(g3, 3, 5, 6);
    ok(fov.has("3,5"), "grid: FOV自分が見える");
    ok(fov.has("5,5"), "grid: FOV開口部まで見える");
    ok(!fov.has("8,8") || fov.has("6,5"), "grid: FOV壁の死角は開口経由のみ");
    // LOS
    ok(dc.lineOfSight(g3, 3, 5, 5, 5) === true, "grid: LOS通る");
    throws(() => dc.lineOfSight(g3, -1, 5, 5, 5), "grid: LOS範囲外で fail-fast");
    throws(() => dc.shadowcastFOV(g3, 3, 5, 2.5), "grid: FOV非整数radiusで fail-fast");
    ok(dc.lineOfSight(g3, 3, 8, 8, 8) === false, "grid: LOS壁で遮断");
}

// ---- OUTPUT ----
{
    throws(() => dc.encodePNG(0, 10, () => [0, 0, 0, 255]), "output: 不正PNG寸法で fail-fast");
    const png = dc.renderGridPNG(dc.makeGrid(8, 8, 1), { scale: 2 });
    ok(png[0] === 0x89 && png[1] === 0x50, "output: PNGシグネチャ");
}

console.log(`\nsmoke: pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
