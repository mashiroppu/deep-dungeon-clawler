/* ============================================================
 * examples/pixel-icon-demo.js — FXDraw PixelGrid の実装例
 * ------------------------------------------------------------
 * solution-icon（素の実装）と同じ16x16フラスコを PixelGrid で再現。
 * 使い方: node examples/pixel-icon-demo.js
 * 出力:   examples/flask-icon.svg / flask-preview-*.png / flask-sizes.png
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const PAL = {
    1: ["outline", "#23233d"],
    2: ["glass",   "#b8e2f0"],
    3: ["glassHi", "#ffffff"],
    5: ["liqHi",   "#8ef0ff"],
    6: ["liqMid",  "#27c4e8"],
    7: ["liqDark", "#1286c4"],
    9: ["bubble",  "#eafeff"],
};

const px = new FXD.PixelGrid(16, 16, PAL);

// フラスコ形状: 行スパン → マスク → アウトライン自動抽出で一括描画
const SPANS = [
    [0, -1],  // y0  空（上マージン）
    [4, 11],  // y1  rim
    [4, 11],  // y2  rim
    [5, 10],  // y3  neck
    [5, 10],  // y4  neck
    [5, 10],  // y5  neck
    [5, 10],  // y6  cone start
    [4, 11],  // y7
    [4, 11],  // y8
    [3, 12],  // y9
    [3, 12],  // y10
    [2, 13],  // y11
    [2, 13],  // y12
    [2, 13],  // y13 base
    [3, 12],  // y14 base bottom（角丸め）
    [0, -1],  // y15 空（下マージン）
];
const mask = FXD.PixelGrid.maskFromSpans(16, 16, SPANS);
px.drawMask(mask, 1, 2); // outline + glass

// 液体: interior（マスク内部かつ輪郭でない）のうち y>=10 を充填
const SURFACE_Y = 10;
for (let y = SURFACE_Y; y < 16; y++) {
    const xs = [];
    for (let x = 0; x < 16; x++) if (FXD.PixelGrid.interior(mask, 16, 16, x, y) && px.get(x, y) === 2) xs.push(x);
    if (!xs.length) continue;
    const xr = xs[xs.length - 1];
    for (const x of xs) {
        let c;
        if (y === SURFACE_Y) c = 5;
        else if (y >= 13) c = 7;
        else c = 6;
        if (y > SURFACE_Y && x === xr && c === 6) c = 7;
        px.set(x, y, c);
    }
}

// 泡・ハイライト
px.set(5, 12, 9);
px.set(9, 13, 9);
px.set(7, 3, 3);
px.set(7, 4, 3);

// 出力
fs.writeFileSync(path.join(__dirname, "flask-icon.svg"), px.toSVG());
for (const [name, bg] of [["flask-preview-light", [255, 255, 255]], ["flask-preview-dark", [40, 40, 56]]]) {
    const comp = px.composite(24, bg);
    fs.writeFileSync(path.join(__dirname, `${name}.png`), FXD.encodePNG(comp.width, comp.height, comp.rgba));
}
const strip = px.sizesStrip();
fs.writeFileSync(path.join(__dirname, "flask-sizes.png"), FXD.encodePNG(strip.width, strip.height, strip.rgba));
console.log("done: flask-icon.svg + previews + sizes strip");
