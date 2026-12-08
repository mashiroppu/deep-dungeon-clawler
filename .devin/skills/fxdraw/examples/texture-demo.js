/* ============================================================
 * examples/texture-demo.js — Texture エンジンの実装例
 * ------------------------------------------------------------
 * 石/金属/木目のタイル + シームレス確認（2x2並べて継ぎ目を目視検査）。
 * 使い方: node examples/texture-demo.js
 * 出力:   examples/texture-demo.png
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const TILE = 128, SCALE = 0.045;
// タイル化の鍵: TILE * scale が period の整数倍になるよう合わせる。
// ここでは period=8 → ノイズ周期8。128px * 0.045 = 5.76 ≠ 8 なので
// scale を調整: period / TILE = 8/128 = 0.0625 を使う。
const TSCALE = 8 / TILE; // ← これで横1タイルがちょうど1周期になりシームレス

const nz = FXD.makeNoise2D(20261208);
const W = TILE * 4 + 40, H = TILE * 2 + 24;
const ras = new FXD.RasterScene(W, H, { ss: 2 });
ras.rect(0, 0, W, H, { fill: FXD.rgbaF("#15151a", 1) });

// 上段: 3種の単体タイル
FXD.texStone(ras, nz, 8, 8, TILE, TILE, { scale: TSCALE, period: 8 });
FXD.texMetal(ras, nz, TILE + 24, 8, TILE, TILE, { scale: TSCALE, period: 8 });
FXD.texWood(ras, nz, TILE * 2 + 40, 8, TILE, TILE, { scale: TSCALE, period: 8, freq: 1.5 });

// 下段: 石を2x2で並べてシームレス性を検証（継ぎ目が見えたら失敗）
const nz2 = FXD.makeNoise2D(20261208);
for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
    // 同じテクスチャを period 分だけずらして再描画 — 本物のタイル貼りと同じ仕組み
    FXD.texStone(ras, nz2, 8 + tx * TILE, TILE + 16 + ty * TILE, TILE, TILE, {
        scale: TSCALE, period: 8,
    });
}
// 下段右: 木目（年輪モード）
FXD.texWood(ras, nz, TILE * 2 + 40, TILE + 16, TILE, TILE, { scale: TSCALE, period: 8, rings: true, rcx: 0.3, rcy: 0.4 });

const img = ras.finalize();
fs.writeFileSync(path.join(__dirname, "texture-demo.png"), FXD.encodePNG(img.width, img.height, img.rgba));
console.log(`done: examples/texture-demo.png ${img.width}x${img.height}`);
