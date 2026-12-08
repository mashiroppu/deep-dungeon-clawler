/* ============================================================
 * examples/fire-spell.js — Organic エンジンの実装例（炎のバースト）
 * ------------------------------------------------------------
 * ワンショットの炎魔法: 点火→猛炎→消散（煙と残り火）。
 * 使い方: node examples/fire-spell.js
 * 出力:   examples/fire-spell.png（240x240 x 15f、5x3グリッド）
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const FS = 240, COLS = 5, ROWS = 3, FRAMES = 15;
const nz = FXD.makeNoise2D(20261208);
const { pulse, smooth, ramp } = FXD;

// 残り火のエンバー（決定的）
const pick = (arr) => (rng) => arr[Math.floor(rng() * arr.length)];
const EMBERS = FXD.makeParticles(16, 99, {
    ang: [-Math.PI * 0.85, -Math.PI * 0.15], // 上向きドーム状
    r0: [4, 26],
    drift: [26, 60],
    size: [1.0, 2.2],
    col: pick([[1.0, 0.55, 0.15], [1.0, 0.75, 0.25], [0.9, 0.35, 0.1]]),
    ph: [0, Math.PI * 2],
});

function renderFrame(scene, u) {
    const cx = FS / 2, baseY = FS * 0.82;

    // 点火フラッシュ: 最初の1-2フレームだけ根本に白い閃光（「バッ」の着火感）。
    // 窓を負側にずらして f0 から光がある状態にする — 空の先頭フレームは
    // ワンショット演出のテンポを削る（60ms の真っ暗はミス入力に見える）
    const ignI = pulse(u, -0.03, 0.02, 0.16);
    if (ignI > 0.01) {
        scene.glow(cx, baseY, 40, [1.0, 0.85, 0.6], 2.2 * ignI, 2.0);
        scene.shockwave(cx, baseY, 14 + 60 * smooth(ramp(u, -0.03, 0.16)), 3.5, [1.0, 0.6, 0.25], 1.4 * ignI);
    }

    // 点火→ピーク→消散の強度カーブ
    const bodyI = pulse(u, 0.0, 0.28, 0.85);
    if (bodyI > 0.01) {
        // 炎は成長しながら細くなる（ピークで最大、終盤は弱く背が低い）
        // 構図はフレームを埋める: ピーク時に炎の先端が枠の8割に届くスケール
        const grow = smooth(ramp(u, 0.0, 0.25));
        const shrink = 1 - smooth(ramp(u, 0.55, 0.9)) * 0.55;
        // ピークで横に燃え広がる（幅だけピーク後も一瞬張る）
        const spread = 1 + pulse(u, 0.2, 0.38, 0.62) * 0.35;
        // ワンショットなのでノイズ時間は連続で流す（%で折り返すと場が瞬間移動して跳ぶ）
        FXD.flameFrame(scene, nz, cx, baseY, u * 2.2, {
            width: 92 * (0.5 + grow * 0.5) * shrink * spread,
            height: 168 * (0.35 + grow * 0.65) * shrink,
            intensity: 2.6 * bodyI,
            seedShift: 0,
        });
        // 内側の白熱コア（ピーク時にだけ強い）
        const coreI = pulse(u, 0.1, 0.3, 0.6);
        if (coreI > 0.01) {
            FXD.flameFrame(scene, nz, cx, baseY, u * 2.2 + 0.33, {
                width: 46 * shrink, height: 96 * shrink,
                intensity: 2.0 * coreI, seedShift: 500,
                heat: [[0, "#ffffff"], [0.5, "#ffe98a"], [1, "#ff9a2a"]],
            });
        }
        // 地面の照り返し
        scene.glow(cx, baseY + 4, 80 * shrink, [1.0, 0.45, 0.12], 0.55 * bodyI, 2.4);
    }

    // 煙: 炎が弱まる頃から立ち上る。
    // 2層に分け、早い層は残照を帯びた暖色・遅い層は灰 — 単色だと
    // 「炎が消えて急に別の魔法が出た」ように見える（青白い煙は炎と色相が離れすぎ）
    const smokeWarmI = pulse(u, 0.4, 0.66, 0.92);
    if (smokeWarmI > 0.01) {
        FXD.smokeFrame(scene, nz, cx, baseY - 30, u, {
            intensity: 0.7 * smokeWarmI,
            color: [0.62, 0.45, 0.33], // 残火を映した暖かい灰橙
        });
    }
    const smokeAshI = pulse(u, 0.52, 0.78, 1.0);
    if (smokeAshI > 0.01) {
        FXD.smokeFrame(scene, nz, cx, baseY - 46, u * 1.15 + 0.4, {
            intensity: 0.6 * smokeAshI,
            color: [0.48, 0.46, 0.52], // 冷めた灰
            seedShift: 900,
        });
    }

    // 残り火のエンバー
    for (const em of EMBERS) {
        FXD.drawEmber(scene, cx, baseY - 30, em, u, { startU: 0.3, endU: 1.0, int: 1.6 });
    }
}

const scene = new FXD.GlowScene(FS, { ss: 2 });
const frames = [];
for (let f = 0; f < FRAMES; f++) {
    scene.clear();
    renderFrame(scene, f / (FRAMES - 1));
    frames.push(scene.finalize({ exposure: 1.05 }));
    process.stdout.write(`f${f} `);
}
const sheet = FXD.composeSheet(frames, COLS, ROWS);
fs.writeFileSync(path.join(__dirname, "fire-spell.png"), FXD.encodePNG(sheet.width, sheet.height, sheet.rgba));
console.log(`\ndone: examples/fire-spell.png ${sheet.width}x${sheet.height}`);
