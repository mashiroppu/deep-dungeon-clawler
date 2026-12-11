/* tools/dungeon-bg/flame.js — 松明の炎ループスプライト生成
 *   node flame.js            -> ../../assets/bg/torch-flame.png + .devin/tmp-paint/flame-preview.png
 *
 * 消費側の規格（assets/css/ambience.css .dbg-flame）:
 *   - 16フレーム横一列ストリップ、steps(16) で 1.3s ループ
 *   - フレームのアスペクトは 1:2（width:height）— .dbg-flame { aspect-ratio: 1/2; overflow:hidden }
 *   - 通常アルファ合成（mix-blend なし）— fxdraw の finalize が発光強度からアルファを導く
 *   - 炎の根元はフレーム下端近く: アンカーは横幅中央・縦は上から 87.5% ずらしで燭台の火床に載る
 */
"use strict";
const fs = require("fs");
const path = require("path");
const FXD = require("./fxdraw.js");

const FW = 96, FH = 192, FRAMES = 16;
const nz = FXD.makeNoise2D(0xdc7a11);

function renderFrame(f) {
    const u = f / FRAMES; // ループは u=f/FRAMES（f/(FRAMES-1) だと末尾→先頭が跳ぶ）
    const scene = new FXD.GlowScene(FW, FH, { ss: 2 });
    const cx = FW / 2, baseY = FH * 0.94;
    // 主炎: 中腹が膨らむ幅プロファイルは flameFrame 内蔵。小さな松明なので
    // ノイズの流れ(loopDist)を穏やかにし、輪郭が暴れすぎないようにする
    FXD.flameFrame(scene, nz, cx, baseY, u, {
        width: 46, height: 132,
        intensity: 2.3, loop: true, loopDist: 5,
        scale: 0.06,
    });
    // 白熱コア: 根元寄りに小さく重ねる（torch の熱い芯）
    FXD.flameFrame(scene, nz, cx, baseY, u + 0.31, {
        width: 24, height: 78,
        intensity: 1.7, loop: true, loopDist: 5, seedShift: 500,
        scale: 0.06,
        heat: [[0, "#ffffff"], [0.5, "#ffe98a"], [1, "#ff9a2a"]],
    });
    return scene.finalize({ exposure: 1.25, alphaGain: 2.0 });
}

const frames = [];
for (let f = 0; f < FRAMES; f++) frames.push(renderFrame(f));
const sheet = FXD.composeSheet(frames, FRAMES, 1);
const png = FXD.encodePNG(sheet.width, sheet.height, sheet.rgba);

const outBg = path.join(__dirname, "..", "..", "assets", "bg", "torch-flame.png");
fs.writeFileSync(outBg, png);
console.log(`${path.relative(process.cwd(), outBg)} ${(png.length / 1024).toFixed(0)}KB (${sheet.width}x${sheet.height})`);

/* 検証プレビュー: 暗い石色の上にフレーム 0/4/8/12 をアルファ合成して並べる */
{
    const PW = FW * 4 + 50, PH = FH + 20;
    const buf = Buffer.alloc(PW * PH * 4);
    for (let i = 0; i < PW * PH; i++) { buf[i * 4] = 24; buf[i * 4 + 1] = 24; buf[i * 4 + 2] = 34; buf[i * 4 + 3] = 255; }
    [0, 4, 8, 12].forEach((fr, k) => {
        const src = frames[fr];
        for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
            const srr = src.rgba, si = (y * FW + x) * 4, dx = 10 + k * (FW + 10) + x, dy = 10 + y;
            const di = (dy * PW + dx) * 4, a = srr[si + 3] / 255;
            for (let c = 0; c < 3; c++) buf[di + c] = Math.round(srr[si + c] * a + buf[di + c] * (1 - a));
        }
    });
    const prev = FXD.encodePNG(PW, PH, buf);
    const outPrev = path.join(__dirname, "..", "..", ".devin", "tmp-paint", "flame-preview.png");
    fs.mkdirSync(path.dirname(outPrev), { recursive: true });
    fs.writeFileSync(outPrev, prev);
    console.log(`${path.relative(process.cwd(), outPrev)} (frames 0/4/8/12 over dark stone)`);
}
