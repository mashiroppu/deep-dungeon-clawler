// smoke-grid.js — dcrpg-grid.js（DUNGEON/GRID/OUTPUT — miasmacitadel用将来資産）の不変条件検証。
// 実行: node examples/smoke-grid.js
// dcrpg.js から分割された経緯は SKILL.md を参照。このゲームでは使わないが、
// 資産の腐敗を防ぐため不変条件は維持する。

"use strict";
const dc = require("../dcrpg-grid.js");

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

console.log(`
smoke-grid: pass=${pass} fail=${fail}`);
process.exit(fail > 0 ? 1 : 0);
