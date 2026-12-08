/* ============================================================
 * examples/lightning-strike.js — Arc エンジンの実装例（落雷）
 * ------------------------------------------------------------
 * ワンショット: 降下→着弾フラッシュ→残照 flicker→消散。
 * 使い方: node examples/lightning-strike.js
 * 出力:   examples/lightning-strike.png（240x240 x 15f、5x3グリッド）
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const FS = 240, COLS = 5, ROWS = 3, FRAMES = 15;
const { pulse, ramp, smooth } = FXD;

// 雷の形状は seed で固定（フレーム間で形が変わると「別の雷」に見える。
// 実際の雷は同じ通路を何度もパルスが流れる — 形は固定し輝度を揺らがせるのが正しい）
const SHAPE = FXD.lightningShape(FS * 0.52, -10, FS * 0.48, FS * 0.78, 20261208, {
    detail: 6, jag: 0.24, branchCount: 3, branchLen: 0.38,
});

const SPARKS = FXD.makeParticles(18, 777, {
    ang: [-Math.PI * 0.95, -Math.PI * 0.05],
    speed: [60, 150],
    len: [3, 8],
    width: 2.2,
    col: (rng) => [[1, 1, 1], [0.7, 0.75, 1.0], [0.55, 0.55, 1.0]][Math.floor(rng() * 3)],
    int: [0.5, 1.1],
    delay: [0, 0.04],
});

function renderFrame(scene, u) {
    const cx = FS * 0.48, hitY = FS * 0.78;

    // 落雷の輝度カーブ: f0でほぼ全開（窓を負側にずらし u=0 がピークに来る）→
    // 減衰 → リパルス → 長い残照。雷は「溜めない」— ヌルッと立ち上がると激しさが死ぬ。
    // 末尾まで残照を引くのはシートの経済性: 真っ黒なフレームは再生時間の無駄
    const strike = pulse(u, -0.05, 0.0, 0.52);
    const rePulse = pulse(u, 0.24, 0.34, 0.72) * 0.55;
    const afterGlow = pulse(u, 0.4, 0.55, 1.0) * 0.18; // 残照: 細く長く消える
    const flickerNoise = 0.85 + 0.15 * Math.sin(u * 173); // 高速フリッカ
    const boltI = Math.max(Math.max(strike, rePulse), afterGlow) * flickerNoise;
    if (boltI > 0.01) {
        // 本筋は最後まで、枝雷は消散期に先にちぎれて消える — 同じ形のまま
        // 全体が薄れていくより、断片的に欠けていくほうが残像として自然
        FXD.drawLightning(scene, { main: SHAPE.main, branches: [] }, {
            intensity: 2.6 * boltI,
            glowColor: [0.55, 0.6, 1.0],
        });
        const branchFade = 1 - FXD.clamp01((u - 0.25) / 0.2);
        if (branchFade > 0.01) {
            FXD.drawLightning(scene, { main: [], branches: SHAPE.branches }, {
                intensity: 2.6 * boltI * branchFade,
                glowColor: [0.55, 0.6, 1.0],
            });
        }
    }

    // 着弾点のフラッシュと地這い光（長めに引いて末尾フレームを埋める）
    const hitI = pulse(u, -0.02, 0.05, 0.55);
    const emberI = pulse(u, 0.3, 0.5, 1.0);
    if (hitI > 0.01 || emberI > 0.01) {
        scene.glow(cx, hitY, 42, [0.8, 0.85, 1.0], 1.8 * hitI + 0.5 * emberI, 2.0);
        scene.glow(cx, hitY, 90, [0.4, 0.45, 1.0], 0.7 * hitI + 0.2 * emberI, 2.4);
    }
    if (hitI > 0.01) {
        // 着弾の小さな衝撃波（扁平リング）
        const shR = 12 + 55 * smooth(ramp(u, 0.0, 0.35));
        scene.ring(cx, hitY, shR, 0.3, 2.5, [0.7, 0.75, 1.0], 1.2 * hitI, 0, 0, 0.2);
    }

    // 火花
    for (const sp of SPARKS) {
        FXD.drawBurstSpark(scene, cx, hitY, sp, u, { startU: 0.04, dur: 0.35, headColor: [1, 1, 1] });
    }

    // 空全体のかすかな紫電（大気の帯電）
    const airI = pulse(u, 0.06, 0.2, 0.7) * 0.12;
    if (airI > 0.005) scene.glow(cx, FS * 0.4, 120, [0.4, 0.4, 0.9], airI, 2.6);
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
fs.writeFileSync(path.join(__dirname, "lightning-strike.png"), FXD.encodePNG(sheet.width, sheet.height, sheet.rgba));
console.log(`\ndone: examples/lightning-strike.png ${sheet.width}x${sheet.height}`);
