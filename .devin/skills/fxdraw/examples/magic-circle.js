/* ============================================================
 * examples/magic-circle.js — Arc エンジンの実装例（常駐型魔法陣）
 * ------------------------------------------------------------
 * ループ型: 1シートでちょうど1回転し、シームレスにループ再生できる。
 * バフや召喚陣のような「出しっぱなし」演出向け。
 *
 * 【重要】ループ用シートは u = f/FRAMES で評価する（f/(FRAMES-1) ではない）。
 * ワンショットと違い u=1 のフレームを含めないことで、末尾→先頭の再生が連続になる。
 *
 * 使い方: node examples/magic-circle.js
 * 出力:   examples/magic-circle.png（240x240 x 15f、5x3グリッド）
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const FS = 240, COLS = 5, ROWS = 3, FRAMES = 15;

function renderFrame(scene, u) {
    const cx = FS / 2, cy = FS / 2;
    const spin = u * Math.PI * 2; // ちょうど1回転 → 完全ループ

    // 主魔法陣（深紫）: ゆっくり正回転 + 呼吸する輝度。
    // phase に spin を渡すと刻印の輝度波が円環を巡り、
    // 「回転しているだけ」でなくルーンが順に点灯していく活気が出る
    const breathe = 0.85 + 0.15 * Math.sin(u * Math.PI * 4);
    FXD.drawSigil(scene, cx, cy, 96, 42, spin, {
        color: [0.55, 0.38, 1.0], accent: [0.85, 0.45, 1.0],
        intensity: 1.3 * breathe,
        rings: 2, polygonSides: 6, ticks: 24, glyphs: 8,
        phase: spin * 1.0,
    });

    // 副魔法陣（青・小型・逆回転）: 二重構造は「強い魔法」の視覚言語
    FXD.drawSigil(scene, cx, cy, 54, 777, -spin * 1.5, {
        color: [0.4, 0.7, 1.0], accent: [0.7, 0.5, 1.0],
        intensity: 0.8 * breathe,
        rings: 1, polygonSides: 3, ticks: 12, glyphs: 4,
        phase: -spin * 1.5,
    });

    // 中心のエネルギー集約 — 紫一色だと平板なので、深い赤紫の芯に
    // 明るい紫の光が重なる2層にして属性の深みを出す
    scene.glow(cx, cy, 26, [0.5, 0.12, 0.35], 0.55 * breathe, 2.2);
    scene.glow(cx, cy, 15, [0.75, 0.55, 1.0], 0.6 * breathe, 2.0);
    // 脈動フラッシュ: 呼吸のピークで一瞬だけ強く（定常ループに生命感を足す）
    const throb = Math.pow(0.5 + 0.5 * Math.sin(u * Math.PI * 4), 3);
    scene.glow(cx, cy, 34, [0.6, 0.4, 1.0], 0.35 * throb, 2.4);
}

const scene = new FXD.GlowScene(FS, { ss: 2 });
const frames = [];
for (let f = 0; f < FRAMES; f++) {
    scene.clear();
    renderFrame(scene, f / FRAMES); // ← ループ用: f/(FRAMES-1) ではない
    frames.push(scene.finalize());
    process.stdout.write(`f${f} `);
}
const sheet = FXD.composeSheet(frames, COLS, ROWS);
fs.writeFileSync(path.join(__dirname, "magic-circle.png"), FXD.encodePNG(sheet.width, sheet.height, sheet.rgba));
console.log(`\ndone: examples/magic-circle.png ${sheet.width}x${sheet.height}`);
