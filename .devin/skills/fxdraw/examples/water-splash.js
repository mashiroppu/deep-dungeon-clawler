/* ============================================================
 * examples/water-splash.js — Organic エンジンの実装例（水しぶき）
 * ------------------------------------------------------------
 * 着水衝撃: 水柱が突き上がり、冠水しぶきが開き、大きな水滴が弧を描いて落ちる。
 * 使い方: node examples/water-splash.js
 * 出力:   examples/water-splash.png（240x240 x 15f、5x3グリッド）
 *
 * 設計メモ（design-critic の指摘から学んだこと）:
 *   - 水滴は「等サイズの点」だと星屑に見える。液体の塊=大きさにばらつきのある
 *     粒+尾で表現し、サイズは星屑の3〜5倍必要
 *   - 着水直後は「水柱」と「冠水しぶき（クラウン）」が水の質量感の正体
 *   - 波紋は主役にしすぎない。完璧な同心円はプロシージャル感の正体
 *   - 水は青白いハイライトを強く効かせないと screen 合成で消える
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const FS = 240, COLS = 5, ROWS = 3, FRAMES = 15;
const { pulse, smooth, ramp, clamp01 } = FXD;

// 水滴: 上向きドーム状に放出。サイズは大きく・ばらつきを強く（質量感の正体）
const DROPLETS = FXD.makeParticles(26, 20261208, {
    ang: (rng) => -Math.PI / 2 + (rng() - 0.5) * 2.0,
    speed: (rng) => 120 + rng() * 200,
    size: (rng) => 2.6 + rng() * 3.2,
    col: (rng) => [[0.7, 0.9, 1.0], [0.85, 0.97, 1.0], [0.5, 0.75, 1.0]][Math.floor(rng() * 3)],
    int: (rng) => 0.9 + rng() * 0.9,
    delay: (rng) => rng() * 0.04,
});

// 冠水しぶき（クラウン）: 着水点から斜め上に開く短い筋。決定的に
const CROWN = FXD.makeParticles(12, 4451, {
    ang: (rng) => -Math.PI / 2 + (rng() < 0.5 ? -1 : 1) * (0.35 + rng() * 0.55),
    speed: [1, 1], // 角度だけ使う
    len: (rng) => 14 + rng() * 22,
    tilt: (rng) => rng(), // 高さばらつき用
});

function renderFrame(scene, u) {
    const cx = FS / 2, surfaceY = FS * 0.74;

    // --- 着水フラッシュ（最初の数フレームの白熱） ---
    const hitI = pulse(u, 0.0, 0.05, 0.3);
    if (hitI > 0.01) {
        scene.glow(cx, surfaceY, 46, [0.8, 0.95, 1.0], 2.2 * hitI, 2.0);
        scene.glow(cx, surfaceY, 100, [0.35, 0.6, 1.0], 0.8 * hitI, 2.4);
    }

    // --- 水柱: 着水で突き上がる水の塊。太い縦の筋が伸び→崩れる ---
    // 頂点 u≈0.2 で最大高さ、その後重力で失速し落下に転じる
    const colP = clamp01((u - 0.0) / 0.42);
    if (colP > 0 && colP < 1) {
        const rise = Math.sin(Math.min(1, colP * 1.15) * Math.PI * 0.5); // 急速に立ち上がる
        const colH = 62 * rise * (1 - smooth(ramp(colP, 0.55, 1)) * 0.4);
        const colW = 15 * (1 - colP * 0.45) * pulse(colP, 0.0, 0.12, 0.95);
        if (colH > 3 && colW > 1) {
            // 柱本体: 下ほど太い縦筋（白っぽい水の芯+青い外光）
            scene.uniformStreak(cx, surfaceY, cx, surfaceY - colH, colW, [0.55, 0.8, 1.0], 1.5 * (1 - colP * 0.5));
            scene.uniformStreak(cx, surfaceY, cx, surfaceY - colH * 0.85, colW * 0.5, [0.9, 0.98, 1.0], 1.6 * (1 - colP * 0.5));
            // 柱の先端の飛沫キャップ
            scene.dot(cx, surfaceY - colH, colW * 0.75, [0.85, 0.95, 1.0], 1.8 * (1 - colP * 0.6));
        }
    }

    // --- 冠水しぶき: 着水直後に開く王冠型の水膜 ---
    const crownI = pulse(u, 0.02, 0.09, 0.42);
    if (crownI > 0.01) {
        for (const c of CROWN) {
            const grow = smooth(ramp(u, 0.02, 0.16));
            const len = c.len * grow;
            const x0 = cx + Math.cos(c.ang) * 8, y0 = surfaceY + Math.sin(c.ang) * 2;
            const x1 = cx + Math.cos(c.ang) * (8 + len), y1 = surfaceY + Math.sin(c.ang) * (len * (0.7 + c.tilt * 0.5));
            scene.streak(x0, y0, x1, y1, 2.6, [0.65, 0.87, 1.0], 1.3 * crownI);
        }
    }

    // --- 水滴（放物線+尾。ライブラリが上昇/下降で明暗を付ける） ---
    FXD.splashFrame(scene, cx, surfaceY, DROPLETS, u, {
        startU: 0.03, dur: 0.85, gravity: 300,
        rippleColor: [0.45, 0.75, 1.0], rippleInt: 0.85, // 波紋は脇役に抑える
    });

    // --- 水面の揺らぎ（着水後に長く残る微弱な帯） ---
    const waterI = pulse(u, 0.0, 0.25, 1.0);
    if (waterI > 0.01) {
        scene.glow(cx, surfaceY + 6, 105, [0.2, 0.42, 0.75], 0.42 * waterI, 2.6);
    }
}

const scene = new FXD.GlowScene(FS, { ss: 2 });
const frames = [];
for (let f = 0; f < FRAMES; f++) {
    scene.clear();
    renderFrame(scene, f / (FRAMES - 1));
    frames.push(scene.finalize());
    process.stdout.write(`f${f} `);
}
const sheet = FXD.composeSheet(frames, COLS, ROWS);
fs.writeFileSync(path.join(__dirname, "water-splash.png"), FXD.encodePNG(sheet.width, sheet.height, sheet.rgba));
console.log(`\ndone: examples/water-splash.png ${sheet.width}x${sheet.height}`);
