/* ============================================================
 * examples/gravity-nova.js — FXDraw を使った重力魔法FXの実装例
 * ------------------------------------------------------------
 * gravity-fx/gen_gravity_fx.js（素の実装）を FXDraw に移植したもの。
 * 出力が同等品質であることが、ライブラリ抽象化の検証になる。
 *
 * 使い方: node examples/gravity-nova.js
 * 出力:   examples/gravity-nova.png（240x240 x 15f、5x3グリッド）
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

// ---- パレット（float色） ----
const COL = {
    deepViolet: [0.36, 0.08, 0.64],
    violet:     [0.58, 0.22, 0.88],
    magenta:    [0.86, 0.35, 0.85],
    lavender:   [0.78, 0.52, 1.00],
    palePink:   [1.00, 0.62, 0.90],
    hotWhite:   [1.00, 0.94, 1.00],
};

const FS = 240, COLS = 5, ROWS = 3, FRAMES = 15;
// 構図スケール: フレームを大きく使う（初版の「中央に小さく固まる」失敗の教訓）
const R = (v) => v * 1.22;
const SZ = (v) => v * 1.1;
const { ramp, smooth, pulse, clamp01 } = FXD;

// ---- 粒子の事前生成（決定的。makeParticles は [min,max] / fn(rng) / 値 の混在指定可） ----
const pick = (arr) => (rng) => arr[Math.floor(rng() * arr.length)];
const INFLOW = FXD.makeParticles(40, 20261208, {
    r0: [70, 90],                        // ばらつきを絞り「星野」化を防ぐ
    th0: [0, Math.PI * 2],
    spin: (rng) => (4.5 + rng() * 4.5) * (rng() < 0.85 ? 1 : -1) * 0.9,
    act: [0.02, 0.24],
    size: [1.6, 4.2],
    col: pick([COL.lavender, COL.magenta, COL.violet, COL.palePink]),
    int: [0.5, 1.1],
    wob: [0, Math.PI * 2],
});
const SPARKS = FXD.makeParticles(28, 42, {
    ang: [0, Math.PI * 2],
    speed: [95, 225],
    len: [4, 13],
    width: 3.2,
    col: pick([COL.hotWhite, COL.palePink, COL.lavender, COL.magenta]),
    int: [0.55, 1.2],
    delay: [0, 0.035],
});
const EMBERS = FXD.makeParticles(14, 777, {
    ang: [0, Math.PI * 2],
    r0: [12, 42],
    drift: [18, 50],
    size: (rng) => (1.2 + rng() * 2.0) * 1.9,
    col: pick([COL.violet, COL.lavender, COL.magenta]),
    ph: [0, Math.PI * 2],
});

// ---- フレーム描画 ----
function renderFrame(scene, u) {
    const cx = FS / 2, cy = FS / 2;

    // 1. 環境ヘイズ
    const hazeI = 0.10 + 0.05 * pulse(u, 0.1, 0.55, 0.9) + 0.02 * Math.sin(u * 40);
    scene.glow(cx, cy, R(118), COL.deepViolet, Math.max(0, hazeI), 2.4);

    // 2. 中空コアオーブ
    const orbAppear = smooth(ramp(u, 0.0, 0.08));
    const orbGrow = 12 + 36 * smooth(ramp(u, 0.02, 0.48));
    const orbCrush = 1 - 0.30 * smooth(ramp(u, 0.52, 0.66));
    const tension = smooth(ramp(u, 0.45, 0.66));
    const wobble = 1 + tension * 0.07 * Math.sin(u * 95);
    const orbDie = 1 - smooth(ramp(u, 0.66, 0.72));
    const orbI = 0.85 * orbAppear * orbDie * (1 + 0.5 * smooth(ramp(u, 0.48, 0.66)));
    scene.hollowOrb(cx, cy, R(orbGrow * orbCrush * wobble), COL.violet, orbI, 0.20);
    // 特異点
    const singI = 0.9 * orbAppear * orbDie * (0.55 + 0.45 * smooth(ramp(u, 0.3, 0.66)));
    const singCol = tension > 0.5 ? COL.hotWhite : COL.lavender;
    scene.glow(cx, cy, SZ((6 + 5 * smooth(ramp(u, 0.2, 0.6)) + 3 * tension)), singCol, singI * (1 + tension * 0.6), 1.7);

    // 3. 降着リング
    // 傾斜角(tilt)はほぼ固定 — コロコロ変えると円盤が tumble して見える。
    // 回転は明暗ビームの位相(spinPhase)で表現し、収束の説得力は
    // 「面が徐々に立っていく」（ryRx が小さくなる=よりエッジオンに）変化で出す
    const ringOn = smooth(ramp(u, 0.12, 0.24));
    const ringRx = (96 - 62 * smooth(ramp(u, 0.15, 0.66))) * wobble;
    const ringI = 0.85 * ringOn * (1 - smooth(ramp(u, 0.66, 0.71))) * (0.7 + 1.3 * smooth(ramp(u, 0.3, 0.66)));
    const tilt = 0.42;
    const edgeOn = 0.46 - 0.1 * smooth(ramp(u, 0.2, 0.66)); // 0.46→0.36 へ一方向に倒れる
    const spinPhase = u * (26 + 30 * tension);
    scene.ring(cx, cy, R(ringRx), edgeOn, SZ(3.4), COL.magenta, ringI, tilt, spinPhase, 0.6);
    scene.ring(cx, cy, R(ringRx) * 0.72, edgeOn, SZ(2.2), COL.lavender, ringI * 0.5, tilt, spinPhase * 1.35 + 2.1, 0.5);

    // 4. 螺旋流入粒子
    for (const p of INFLOW) {
        FXD.drawSpiralInflow(scene, cx, cy, p, u, { endU: 0.68, heat: COL.hotWhite, scaleR: 1.22 });
    }

    // 5. ピークのキラキラ
    const sparkI = pulse(u, 0.5, 0.63, 0.72);
    if (sparkI > 0) {
        scene.sparkle(cx - R(26), cy - R(20), SZ(5), COL.hotWhite, 0.7 * sparkI);
        scene.sparkle(cx + R(30), cy + R(12), SZ(4), COL.hotWhite, 0.55 * sparkI);
        scene.sparkle(cx + R(2), cy - R(34), SZ(3.5), COL.palePink, 0.5 * sparkI);
    }

    // 6. 爆発フラッシュ
    const flashI = pulse(u, 0.66, 0.70, 0.92);
    if (flashI > 0) {
        const flashR = R(34 + 62 * smooth(ramp(u, 0.66, 0.78)));
        scene.glow(cx, cy, flashR, COL.hotWhite, 2.6 * flashI, 1.8);
        scene.glow(cx, cy, flashR * 1.45, COL.magenta, 1.2 * flashI, 2.2);
    }

    // 7. 衝撃波
    const shockI = pulse(u, 0.68, 0.72, 0.90);
    if (shockI > 0) {
        const shR = R(26 + 78 * smooth(ramp(u, 0.68, 0.90)));
        scene.shockwave(cx, cy, shR, SZ(13 - 6 * smooth(ramp(u, 0.7, 0.90))), COL.lavender, 2.4 * shockI);
        scene.shockwave(cx, cy, shR * 0.8, SZ(6), COL.magenta, 1.0 * shockI);
    }

    // 8. 爆発火花
    for (const sp of SPARKS) {
        FXD.drawBurstSpark(scene, cx, cy, sp, u, { startU: 0.68, dur: 0.26, distScale: 1.15, headColor: COL.hotWhite });
    }

    // 9. 残光
    for (const em of EMBERS) {
        FXD.drawEmber(scene, cx, cy, em, u, { startU: 0.72, endU: 1.0, int: 1.9, distScale: 1.15 });
    }
    const residI = pulse(u, 0.7, 0.78, 1.0);
    if (residI > 0) scene.glow(cx, cy, R(70), COL.violet, 0.28 * residI, 2.6);
    const lateRingI = pulse(u, 0.74, 0.8, 0.99);
    if (lateRingI > 0) {
        scene.ring(cx, cy, R(45 + 55 * smooth(ramp(u, 0.74, 0.99))), 0.92, SZ(6), COL.violet, 0.7 * lateRingI, 0, u * 18, 0.75);
    }
}

// ---- main ----
const scene = new FXD.GlowScene(FS, { ss: 2 });
const frames = [];
for (let f = 0; f < FRAMES; f++) {
    scene.clear();
    renderFrame(scene, f / (FRAMES - 1));
    frames.push(scene.finalize());
    process.stdout.write(`f${f} `);
}
const sheet = FXD.composeSheet(frames, COLS, ROWS);
fs.writeFileSync(path.join(__dirname, "gravity-nova.png"), FXD.encodePNG(sheet.width, sheet.height, sheet.rgba));
console.log(`\ndone: examples/gravity-nova.png ${sheet.width}x${sheet.height}`);
