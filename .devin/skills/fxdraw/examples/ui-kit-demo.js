/* ============================================================
 * examples/ui-kit-demo.js — Raster/UI kit の実装例
 * ------------------------------------------------------------
 * ゲームのデザイン言語（暗い革・金の縁取り）を使ったパネル/ボタン/ゲージ。
 * 使い方: node examples/ui-kit-demo.js
 * 出力:   examples/ui-kit-demo.png（実寸プレビュー）
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

// デザイン言語（dungeon.css から抽出した実値。ライブラリのデフォルトではなく
// 「使う側がゲームの言語を注入する」のが正しい運用）
const LANG = {
    panel0: "#2a1d12", panel1: "#151015",   // パネル胴体: 暗い革調
    border: "#d2a94b",                       // 金の縁取り
    gaugeHp0: "#e8534a", gaugeHp1: "#a02620",
    gaugeMp0: "#4a7de8", gaugeMp1: "#203a80",
};

const W = 480, H = 240;
const ras = new FXD.RasterScene(W, H, { ss: 2 });

// 背景（資材の透明部が分かるよう市松ではなく暗め単色）
ras.rect(0, 0, W, H, { fill: FXD.rgbaF("#15151a", 1) });

// レイアウトは整列グリッドで — デモ画像の詰めが雑だと「雑なキット」という
// 第一印象そのものになる。部材は必ずパネルの内側に収める
// 左パネル: ボタン3状態 / 右パネル: ゲージ4本 / 下段: サイズバリエーション
FXD.uiPanel(ras, 16, 16, 150, 140, {
    c0: LANG.panel0, c1: LANG.panel1, border: LANG.border, radius: 10, borderWidth: 2,
});
FXD.uiPanel(ras, 182, 16, 282, 140, {
    c0: LANG.panel0, c1: LANG.panel1, border: "#5d3b20", radius: 10, borderWidth: 1.5,
});

// ボタン3状態（normal/hover/pressed の縦並び）— ゲームの革+金装飾を注入。
// 状態差はライブラリの sheen/hi に委ねつつ、色はデザイン言語で上書きする
const bw = 126, bh = 30;
const BTN = {
    normal: { c0: "#4a3420", c1: "#241910", border: "#d2a94b" },
    hover: { c0: "#6b4a26", c1: "#332414", border: "#ffb83d" },
    pressed: { c0: "#1b1208", c1: "#382613", border: "#8a6a2a" },
};
FXD.uiButton(ras, 28, 28, bw, bh, { state: "normal", theme: BTN });
FXD.uiButton(ras, 28, 66, bw, bh, { state: "hover", theme: BTN });
FXD.uiButton(ras, 28, 104, bw, bh, { state: "pressed", theme: BTN });

// ゲージ4本（HP/MP/全開/空 — 充填率と配色のバリエーション）
FXD.uiGauge(ras, 196, 30, 254, 18, 0.72, { fill0: LANG.gaugeHp0, fill1: LANG.gaugeHp1, frameBorder: LANG.border });
FXD.uiGauge(ras, 196, 58, 254, 18, 0.35, { fill0: LANG.gaugeMp0, fill1: LANG.gaugeMp1, frameBorder: LANG.border });
FXD.uiGauge(ras, 196, 86, 254, 18, 1.0, { fill0: "#ffd23e", fill1: "#b88a1a", frameBorder: LANG.border });
FXD.uiGauge(ras, 196, 114, 254, 18, 0.0, {});

// 下段: nine-patch 的な使い回しを想定したサイズバリエーション
FXD.uiPanel(ras, 16, 172, 64, 56, { c0: LANG.panel0, c1: LANG.panel1, border: LANG.border, radius: 8 });
FXD.uiPanel(ras, 96, 172, 180, 56, { c0: "#1b1a22", c1: "#0d0a12", border: "#d2a94b", radius: 8, borderWidth: 2 });
FXD.uiPanel(ras, 292, 172, 172, 56, { c0: "#241910", c1: "#120e18", border: "#5d3b20", radius: 6, borderWidth: 1.5 });

const img = ras.finalize();
fs.writeFileSync(path.join(__dirname, "ui-kit-demo.png"), FXD.encodePNG(img.width, img.height, img.rgba));
console.log(`done: examples/ui-kit-demo.png ${img.width}x${img.height}`);
