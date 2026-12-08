/* ============================================================
 * examples/vector-emblem.js — Vector エンジンの実装例（エンブレム）
 * ------------------------------------------------------------
 * フラットデザインのギルド紋章: 盾+剣+月桂冠+発光。
 * 「多段描画」（ベース→陰影→ハイライト→細部）の実践例でもある。
 * 使い方: node examples/vector-emblem.js
 * 出力:   examples/vector-emblem.svg / vector-emblem-stats.txt
 * ============================================================ */
"use strict";

const fs = require("fs");
const path = require("path");
const FXD = require("../fxdraw.js");

const W = 240, H = 240;
const scene = FXD.createVector(W, H, { bg: "none" });
scene.bg = null; // 透明背景

// ---- defs ----
const gold = scene.linearGradient("g_gold", [[0, "#ffe9a0"], [0.5, "#d2a94b"], [1, "#8a6a2a"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
const steel = scene.linearGradient("g_steel", [[0, "#e8ecf4"], [0.5, "#9aa2b0"], [1, "#565c68"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
const shieldBody = scene.linearGradient("g_shield", [[0, "#3a2a0c"], [0.4, "#241910"], [1, "#120e18"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
const gem = scene.radialGradient("g_gem", [[0, "#ff8a9e"], [0.4, "#c22844"], [1, "#6e1020"]], { cx: 0.35, cy: 0.3, r: 0.9 });
const glowF = scene.glowFilter(undefined, { color: "#ffd23e", blur: 5, opacity: 0.7 });
const rough = scene.roughenFilter(undefined, { scale: 1.6, seed: 7 });

// ---- 盾の外形（pathBuilderで曲線構成 — 直線だけの盾はCADになる） ----
const cx = 120;
const shieldD = scene.pathBuilder()
    .move(cx, 28)                                  // 上端中央
    .curve(cx - 44, 28, cx - 62, 44, cx - 62, 76)  // 左肩
    .curve(cx - 62, 130, cx - 40, 168, cx, 196)    // 左腹→下端
    .curve(cx + 40, 168, cx + 62, 130, cx + 62, 76)// 右腹
    .curve(cx + 62, 44, cx + 44, 28, cx, 28)       // 右肩
    .close()
    .toPath();

// 盾: 本体 → 金縁 → 内側の筋彫り の多段
scene.path(shieldD, { fill: "url(#g_shield)", stroke: "url(#g_gold)", strokeWidth: 5 });
scene.path(shieldD, { fill: "none", stroke: "#d2a94b", strokeWidth: 1.2, opacity: 0.55, scale: 0.9, x: cx * 0.1, y: 20 });
// 上部のハイライト（光学より「約束事」の明るさ）
scene.ellipse(cx, 58, 40, 14, { fill: "#ffffff", opacity: 0.07 });

// ---- 剣（中央に垂直） ----
scene.group({}, function () {
    // 刃
    this.polygon([[cx, 52], [cx + 7, 60], [cx + 4, 150], [cx, 158], [cx - 4, 150], [cx - 7, 60]], { fill: "url(#g_steel)" });
    // 血溝
    this.line(cx, 62, cx, 148, { stroke: "#565c68", strokeWidth: 1.4, opacity: 0.8 });
    // ガード・柄・ポメル（金）
    this.rect(cx - 18, 148, 36, 7, { fill: "url(#g_gold)", rx: 3 });
    this.rect(cx - 3.5, 155, 7, 22, { fill: "#5d3b20", rx: 2 });
    this.circle(cx, 181, 5.5, { fill: "url(#g_gold)" });
});

// ---- 月桂冠（blob+葉の繰り返し — 有機物は直線で描かない） ----
for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const lx = cx + side * (52 + 12 * Math.sin(t * Math.PI * 0.5));
        const ly = 150 - t * 78;
        const leafD = scene.blob(0, 0, 5, 9, { points: 8, jitter: 0.25, seed: 100 + i * 7 + (side + 1) });
        scene.path(leafD, {
            fill: i % 2 ? "#d2a94b" : "#8a6a2a",
            opacity: 0.9,
            x: lx, y: ly, rotate: side * (30 + t * 30), scale: 1 - t * 0.25,
        });
    }
}

// ---- 中央の宝石 + 発光 ----
scene.circle(cx, 96, 13, { fill: "url(#g_gem)", stroke: "url(#g_gold)", strokeWidth: 2.5, filter: glowF });
scene.circle(cx - 4, 91, 4, { fill: "#ffffff", opacity: 0.75 }); // 宝石のハイライトは左上

// ---- 手描き感の微かな揺らぎを盾に ----
scene.path(shieldD, { fill: "none", stroke: "#000", strokeWidth: 0.8, opacity: 0.2, filter: rough });

const svg = scene.toSVG();
fs.writeFileSync(path.join(__dirname, "vector-emblem.svg"), svg);
const stats = scene.stats();
fs.writeFileSync(path.join(__dirname, "vector-emblem-stats.txt"), JSON.stringify(stats, null, 2));
console.log(`done: examples/vector-emblem.svg`, JSON.stringify(stats));
