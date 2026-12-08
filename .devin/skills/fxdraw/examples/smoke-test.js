// fxdraw.js のエッジケーススモークテスト — NaN 汚染・決定性・fail-fast・ループ整合を検証
// 実行: node examples/smoke-test.js   （fxdraw/ ディレクトリから）
"use strict";
const fx = require("../fxdraw.js");

let pass = 0, fail = 0;
function ok(cond, label) {
    if (cond) pass++;
    else { fail++; console.log("FAIL: " + label); }
}
function throws(fn, label) {
    try { fn(); ok(false, label + " — 例外が出なかった"); }
    catch (e) { ok(true, label); }
}

// 1. Noise: 決定性・有限性・period検証
const nz1 = fx.makeNoise2D(42), nz2 = fx.makeNoise2D(42);
ok(nz1.noise(1.5, 2.5) === nz2.noise(1.5, 2.5), "noise determinism");
ok(Number.isFinite(nz1.noise(0, 0)) && Number.isFinite(nz1.fbm(3, 3, 4)) && Number.isFinite(nz1.ridged(1, 1, 3)), "noise finite");
ok(Number.isFinite(nz1.warp(0.5, 0.5, 1, 3)), "warp finite");
throws(() => nz1.noise(1, 1, 4.5), "noise: 非整数 period は fail-fast");
throws(() => nz1.fbm(1, 1, 4, -2), "noise: 負の period は fail-fast");
// period タイル化: 整数座標で1周期ずれると同じ値（格子折り返しの直接検証）
ok(Math.abs(nz1.noise(2.3, 4.1, 8) - nz1.noise(2.3 + 8, 4.1, 8)) < 1e-9, "noise period x tiling");
ok(Math.abs(nz1.noise(2.3, 4.1, 8) - nz1.noise(2.3, 4.1 + 8, 8)) < 1e-9, "noise period y tiling");
ok(Math.abs(nz1.warp(1.2, 3.4, 1.5, 3, 8) - nz1.warp(1.2 + 8, 3.4, 1.5, 3, 8)) < 1e-9, "warp period tiling");

// 2. Organic: 極端な時刻でも NaN が出ない + loop クロスフェードの端点一致
{
    const scene = new fx.GlowScene(60, 60);
    for (const t of [0, 0.001, 0.5, 0.999]) {
        fx.flameFrame(scene, nz1, 30, 50, t, { width: 20, height: 30 });
        fx.smokeFrame(scene, nz1, 30, 50, t, { width: 20, height: 30 });
        fx.flameFrame(scene, nz1, 30, 50, t, { width: 20, height: 30, loop: true });
    }
    ok(scene.buf.every(Number.isFinite), "organic frames no NaN");
    // ループ端点: u=0 と u=0.9999... はほぼ同じ場になる（u→1 でずれ0に収束）
    const s0 = new fx.GlowScene(60, 60), s1 = new fx.GlowScene(60, 60);
    fx.flameFrame(s0, nz1, 30, 50, 0, { width: 20, height: 30, loop: true });
    fx.flameFrame(s1, nz1, 30, 50, 0.9999, { width: 20, height: 30, loop: true });
    let maxDiff = 0;
    for (let i = 0; i < s0.buf.length; i++) maxDiff = Math.max(maxDiff, Math.abs(s0.buf[i] - s1.buf[i]));
    ok(maxDiff < 0.02, "flame loop endpoints converge (diff=" + maxDiff.toFixed(4) + ")");
}
throws(() => fx.flameFrame(new fx.GlowScene(10, 10), nz1, 5, 5, 0, { width: 0, height: 10 }), "flameFrame width=0 fail-fast");
throws(() => fx.smokeFrame(new fx.GlowScene(10, 10), nz1, 5, 5, 0, { width: 10, height: -1 }), "smokeFrame height<0 fail-fast");

// 3. splash: NaN なし
{
    const scene = new fx.GlowScene(60, 60);
    const drops = fx.makeParticles(8, 1, { ang: [-2.5, -0.6], speed: [50, 100], size: [1, 3], col: [[0.5, 0.8, 1]], int: 1, delay: 0 });
    for (const t of [0.05, 0.5, 0.95]) fx.splashFrame(scene, 30, 40, drops, t, {});
    ok(scene.buf.every(Number.isFinite), "splashFrame no NaN");
}

// 4. Arc: 雷・魔法陣
{
    const shape = fx.lightningShape(10, 0, 10, 50, 7);
    ok(shape.main.length >= 2 && shape.main.every(p => p.every(Number.isFinite)), "lightning pts finite");
    // ゼロ長線分でも NaN にならない
    const zero = fx.lightningShape(10, 10, 10, 10, 7);
    ok(zero.main.every(p => p.every(Number.isFinite)), "lightning zero-length no NaN");
    const scene = new fx.GlowScene(60, 60);
    fx.drawLightning(scene, shape, { intensity: 1 });
    fx.drawSigil(scene, 30, 30, 20, 42, 0.5, { phase: 1.2 });
    ok(scene.buf.every(Number.isFinite), "arc draws no NaN");
}

// 5. ring: ryRx>1 でもクリップされず NaN なし / ryRx<=0 は fail-fast
{
    const scene = new fx.GlowScene(80, 80);
    scene.ring(40, 40, 15, 1.5, 2, [1, 1, 1], 1);
    ok(scene.buf.every(Number.isFinite), "ring ryRx>1 no NaN");
    throws(() => scene.ring(40, 40, 15, 0, 2, [1, 1, 1], 1), "ring ryRx=0 fail-fast");
}

// 6. Raster/UI/Texture: NaN なし・クランプ・fail-fast
{
    const ras = new fx.RasterScene(100, 100);
    fx.uiPanel(ras, 5, 5, 90, 40);
    fx.uiButton(ras, 5, 55, 60, 24, { state: "hover" });
    fx.uiGauge(ras, 5, 85, 80, 10, 0.5);
    fx.uiGauge(ras, 5, 85, 80, 10, 1.5); // はみ出さないこと（クランプ）
    fx.uiGauge(ras, 5, 85, 80, 10, -0.5);
    fx.texStone(ras, nz1, 0, 0, 32, 32, { scale: 0.25, period: 8 });
    fx.texMetal(ras, nz1, 0, 0, 32, 32, { scale: 0.25, period: 8 });
    fx.texWood(ras, nz1, 0, 0, 32, 32, { scale: 0.25, period: 8, freq: 1.5 }); // 8*1.5=12 整数整合
    ok(ras.buf.every(Number.isFinite), "ui/texture no NaN");
    throws(() => fx.texWood(ras, nz1, 0, 0, 32, 32, { scale: 0.25, period: 8, freq: 1.6 }), "texWood period*freq 非整数 fail-fast");
    // 木目は整数整合なら通る
    fx.texWood(ras, nz1, 0, 0, 32, 32, { scale: 0.25, period: 8, freq: 1.5 });
    ok(true, "texWood period*freq 整数は受理");
}
// テクスチャのタイル連続性: 広いラスタに2タイル並べて描き、画素が一致する
// （16px * scale0.5 = noise空間で8 = period ちょうど1周期のはず）
{
    const ras = new fx.RasterScene(48, 16);
    fx.texStone(ras, nz1, 0, 0, 16, 16, { scale: 0.5, period: 8 });
    fx.texStone(ras, nz1, 16, 0, 16, 16, { scale: 0.5, period: 8 });
    const S = ras.ss, W = ras.W;
    let maxDiff = 0;
    for (let y = 0; y < 16 * S; y++) for (let x = 0; x < 15 * S; x++) { // 境界1pxは両方のscanが触れるので除外
        const a = (y * W + x) * 4, b = (y * W + x + 16 * S) * 4;
        for (let c = 0; c < 4; c++) maxDiff = Math.max(maxDiff, Math.abs(ras.buf[a + c] - ras.buf[b + c]));
    }
    ok(maxDiff < 1e-4, "texStone tiling continuity (diff=" + maxDiff.toFixed(6) + ")");
}

// 7. Vector: toSVG/stats/グループのstyle共有
{
    const v = fx.createVector(64, 64);
    v.rect(0, 0, 64, 64, { fill: "#000" });
    v.group({}, function () {
        this.style(".hot{fill:#f00}");
        this.circle(32, 32, 20, { cls: "hot" });
    });
    const svg = v.toSVG();
    ok(svg.startsWith("<svg") && svg.includes("</svg>"), "vector toSVG valid-ish");
    ok(svg.includes(".hot{fill:#f00}"), "group 内の style が出力に残る（共有）");
    const st = v.stats();
    ok(st.elements >= 1 && st.svgBytes === svg.length, "vector stats");
}

// 8. 色彩
{
    const h = fx.harmony("#6ea8fe", "triadic");
    ok(h.length === 3 && h.every(c => /^#[0-9a-f]{6}$/.test(c)), "harmony format");
    ok(fx.rampColor([[0, "#000000"], [1, "#ffffff"]], 0.5) !== null, "rampColor mid");
}

// 9. v1 からの fail-fast 継続
throws(() => new fx.GlowScene(0, 10), "GlowScene zero width rejected");
throws(() => new fx.PixelGrid(16, 16).set(20, 0, "a"), "PixelGrid out-of-bounds rejected");
throws(() => fx.composeSheet([]), "composeSheet empty rejected");

console.log("pass: " + pass + ", fail: " + fail);
process.exit(fail ? 1 : 0);
