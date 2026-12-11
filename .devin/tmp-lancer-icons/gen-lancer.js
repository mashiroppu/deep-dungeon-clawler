/* gen-lancer.js — lancer ability icons 16x16 (PixelGrid)
 * Palette: 1 outline navy / 2 steelHi / 3 steel / 4 steelDk / 5 accent / 6 accentDk / 7 hot
 */
"use strict";
const fs = require("fs");
const path = require("path");
const FXD = require("./fxdraw.js");
const OUT = path.join(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });

const GOLD_BG = [158, 122, 34];   // .ability-btn 中間トーン
const DARK_BG = [40, 40, 56];

const makePal = (accent, accentDk, hot) => ({
    1: ["outline", "#23233d"],
    2: ["steelHi", "#dce6f2"],
    3: ["steel",   "#a8bdd0"],
    4: ["steelDk", "#6b7f96"],
    5: ["accent",  accent],
    6: ["accentDk", accentDk],
    7: ["hot",     hot || "#f4faff"],
});

const emit = (name, px, goldStrip) => {
    // 実 PNG (16x16) — 透明背景
    const comp1 = px.composite(1, [0, 0, 0]);
    // 透明合成は alpha を潰すので素直に rgba 構築
    const raw = Buffer.alloc(16 * 16 * 4);
    const rgb = {};
    for (const k of Object.keys(px.palette)) rgb[k] = px.palette[k][1].slice(1).match(/../g).map(v => parseInt(v, 16));
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const c = px.g[y * 16 + x]; const o = (y * 16 + x) * 4;
        if (c === 0) { raw[o + 3] = 0; continue; }
        raw[o] = rgb[c][0]; raw[o + 1] = rgb[c][1]; raw[o + 2] = rgb[c][2]; raw[o + 3] = 255;
    }
    fs.writeFileSync(path.join(OUT, name + ".png"), FXD.encodePNG(16, 16, raw));
    // sizes strip (light/dark)
    const strip = px.sizesStrip([1, 2, 4, 8], 8, [[230, 230, 240], DARK_BG]);
    fs.writeFileSync(path.join(OUT, name + "-sizes.png"), FXD.encodePNG(strip.width, strip.height, strip.rgba));
    // gold-button context cell (44px over gold bg)
    const cell = px.composite(44 / 16, GOLD_BG); // 非整数scale不可 -> 44/16=2.75 非整数! compositeは整数scale前提?
    return { name, px };
};

/* ---------- helpers ---------- */
// 行スパン → mask → outline+fill
const shape = (px, spans, fill) => {
    const mask = FXD.PixelGrid.maskFromSpans(16, 16, spans);
    px.drawMask(mask, 1, fill);
    return mask;
};
// 対角線セグメント（太さ1〜2、down-right）をsetで刻む
const diag = (px, x0, y0, len, c, w = 1) => {
    for (let i = 0; i < len; i++) {
        px.set(x0 + i, y0 + i, c);
        if (w === 2) px.set(x0 + i + 1, y0 + i, c);
    }
};

/* ================================================================
 * 1. impale — 対角の槍穂(↘)。細い柄→鍔→広がって鋭い穂先
 * ================================================================ */
const impale = () => {
    const px = new FXD.PixelGrid(16, 16, makePal("#d23c3c", "#8f1f1f"));
    const SPANS = [
        [0, -1],
        [2, 3],   // y1 石突き
        [2, 4],   // y2
        [3, 5],   // y3 柄
        [4, 6],   // y4
        [5, 7],   // y5
        [5, 10],  // y6 鍔(横フレア)
        [7, 10],  // y7 穂(広がる)
        [8, 12],  // y8
        [9, 13],  // y9 穂最広
        [10, 13], // y10
        [11, 14], // y11 穂窄む
        [12, 14], // y12
        [13, 14], // y13
        [14, 14], // y14 穂先
        [0, -1],
    ];
    shape(px, SPANS, 3);
    // 穂の中央の樋（クリムゾン溝）: 鍔の次から穂先1前まで対角
    diag(px, 9, 8, 4, 5);
    // 柄のハイライト
    px.set(3, 3, 2); px.set(4, 4, 2); px.set(5, 5, 2);
    return px;
};

/* ================================================================
 * 2. dragon_thrust — 右向き突き槍 + 竜ペノン(旗) →
 * ================================================================ */
const dragonThrust = () => {
    const px = new FXD.PixelGrid(16, 16, makePal("#2ec4b6", "#178a80"));
    const SPANS = [
        [0, -1], [0, -1], [0, -1], [0, -1], [0, -1],
        [12, 12], // y5 穂先 上稜(先端へ向かい窄む)
        [11, 13], // y6
        [11, 14], // y7
        [1, 15],  // y8 柄+穂中央(先端x15 = 頂点)
        [1, 15],  // y9
        [11, 14], // y10
        [11, 13], // y11
        [12, 12], // y12
        [0, -1], [0, -1], [0, -1], [0, -1],
    ];
    shape(px, SPANS, 3);
    // 鍔（穂基部に縦の金縛り — 竜の顎っぽさ）
    px.set(10, 7, 5); px.set(10, 10, 5);
    px.set(10, 8, 6); px.set(10, 9, 6);
    // 穂先の芯ハイライト
    px.set(13, 8, 2); px.set(14, 8, 2); px.set(14, 9, 7);
    // スピードライン（柄の左後方にティールの短線）
    px.set(1, 5, 5); px.set(2, 5, 5);
    px.set(1, 11, 5); px.set(2, 11, 5);
    px.set(3, 6, 6); px.set(3, 12, 6);
    // 柄のハイライト
    for (let x = 3; x <= 7; x += 2) px.set(x, 8, 2);
    return px;
};

/* ================================================================
 * 3. afterimage — 槍の2重シルエット（実体+残像）
 * ================================================================ */
const afterimage = () => {
    const px = new FXD.PixelGrid(16, 16, makePal("#7ee8f0", "#3aa8c4"));
    const GHOST = [ // 残像（左上）— 槍形を縮小
        [0, -1], [0, -1],
        [1, 2],   // y2
        [2, 3],   // y3
        [3, 5],   // y4 鍔
        [4, 6],   // y5 穂
        [5, 7],   // y6
        [6, 8],   // y7
        [7, 9],   // y8
        [8, 9],   // y9
        [9, 9],   // y10 穂先
        [0, -1], [0, -1], [0, -1], [0, -1], [0, -1],
    ];
    const SOLID = [ // 実体（右下）— 同形大きめ
        [0, -1], [0, -1], [0, -1], [0, -1], [0, -1],
        [5, 7],   // y5 石突き
        [6, 8],   // y6 柄
        [6, 11],  // y7 鍔
        [8, 12],  // y8 穂
        [9, 13],  // y9
        [10, 14], // y10
        [11, 14], // y11
        [12, 15], // y12
        [13, 15], // y13
        [14, 15], // y14 穂先
        [0, -1],
    ];
    px.drawMask(FXD.PixelGrid.maskFromSpans(16, 16, GHOST), 5, 6); // 残像: outlineもaccent系
    px.drawMask(FXD.PixelGrid.maskFromSpans(16, 16, SOLID), 1, 3);
    diag(px, 11, 9, 3, 2); // 実体の穂ハイライト
    return px;
};

/* ================================================================
 * 4. sky_piercer — 上向きに穿つ槍 + 先端の輝き
 * ================================================================ */
const skyPiercer = () => {
    const px = new FXD.PixelGrid(16, 16, makePal("#9fdcff", "#4d8fc4"));
    const SPANS = [
        [0, -1],
        [8, 8],   // y1 穂先
        [7, 9],   // y2
        [7, 9],   // y3
        [6, 10],  // y4 穂最広
        [7, 9],   // y5
        [5, 11],  // y6 鍔
        [7, 9],   // y7 柄
        [7, 9],   // y8
        [7, 9],   // y9
        [7, 9],   // y10
        [7, 9],   // y11
        [7, 9],   // y12
        [7, 9],   // y13
        [6, 10],  // y14 石突き
        [0, -1],
    ];
    shape(px, SPANS, 3);
    // 先端の白熱芯
    px.set(8, 1, 7); px.set(8, 2, 7);
    // 星（右上, 十字5px）
    px.set(12, 2, 7); px.set(12, 4, 7); px.set(11, 3, 7); px.set(12, 3, 7); px.set(13, 3, 7);
    // 上昇モーション線（アクセント）
    px.set(4, 7, 5); px.set(4, 8, 5);
    px.set(11, 10, 5); px.set(11, 11, 5);
    px.set(3, 10, 6); px.set(3, 11, 6);
    // 柄ハイライト
    px.set(7, 8, 2); px.set(7, 10, 2); px.set(7, 12, 2);
    return px;
};

/* ================================================================
 * 5. dragon_roar — 咆哮する竜の頭 + 音波
 * ================================================================ */
const dragonRoar = () => {
    const px = new FXD.PixelGrid(16, 16, makePal("#e04a3a", "#9c2418"));
    const HEAD = [ // 右向き頭部 — 上顎長・下顎短の開口楔形
        [0, -1],
        [4, 5],   // y1 角先
        [3, 6],   // y2 角
        [3, 8],   // y3 頭頂(角基部と一体化)
        [3, 11],  // y4 鼻筋
        [3, 13],  // y5 上顎(鼻先 x13)
        [4, 12],  // y6 上顎
        [4, 8],   // y7 口が開く（x9以降 空く）
        [3, 7],   // y8 首のみ
        [4, 8],   // y9 下顎 出始め
        [3, 10],  // y10 下顎（短め x10 — 上顎より短い）
        [3, 8],   // y11 喉
        [3, 7],   // y12 首
        [3, 6],   // y13 首
        [0, -1], [0, -1],
    ];
    px.drawMask(FXD.PixelGrid.maskFromSpans(16, 16, HEAD), 1, 6); // 竜体=ダークレッド
    // 角（鋼色 — 頭頂から飛び出す2突起、色違いで分離）
    px.set(4, 1, 3); px.set(5, 1, 3);
    px.set(3, 2, 3); px.set(4, 2, 3);
    // 目（白熱の一点）
    px.set(6, 4, 7);
    // 牙（上顎の縁と下顎の先端 白）
    px.set(8, 7, 2); px.set(9, 9, 2); px.set(10, 10, 2);
    // 口内の舌（明赤1点 — 開口ギャップの奥にだけ置く）
    px.set(8, 8, 5);
    // 咆哮波（開口の右前方に扇状マーク）
    px.set(14, 5, 5); px.set(15, 6, 7);
    px.set(14, 8, 5); px.set(13, 9, 7);
    px.set(12, 11, 7); px.set(13, 10, 5);
    return px;
};

/* ================================================================
 * 6. dragon_fall — 真下に墜ちる槍 + 落下尾引き
 * ================================================================ */
const dragonFall = () => {
    const px = new FXD.PixelGrid(16, 16, makePal("#d23c3c", "#8f1f1f"));
    const SPANS = [
        [0, -1], [0, -1],
        [7, 9],   // y2 柄
        [7, 9],   // y3
        [7, 9],   // y4
        [6, 10],  // y5 鍔
        [6, 10],  // y6 穂(下向きに窄まない広がり)
        [5, 11],  // y7 穂最広
        [6, 10],  // y8
        [6, 10],  // y9
        [7, 9],   // y10
        [7, 9],   // y11
        [8, 8],   // y12
        [7, 9],   // y13 穂先付近(わずかに広い)
        [8, 8],   // y14
        [8, 8],   // y15 穂先
    ];
    shape(px, SPANS, 3);
    // 穂の樋(縦溝)
    px.set(8, 8, 5); px.set(8, 9, 5);
    // 落下尾引き: 柄の直上に並行する炎軌跡（穂へ続く流線）
    px.set(7, 0, 5); px.set(8, 0, 5);
    px.set(7, 1, 5); px.set(8, 1, 5);
    px.set(6, 1, 6); px.set(9, 0, 6); px.set(10, 1, 6);
    px.set(5, 0, 6); px.set(11, 2, 6);
    px.set(6, 2, 5); px.set(9, 2, 5);
    return px;
};

/* ================================================================ */
const icons = [
    ["impale", impale()],
    ["dragon-thrust", dragonThrust()],
    ["afterimage", afterimage()],
    ["sky-piercer", skyPiercer()],
    ["dragon-roar", dragonRoar()],
    ["dragon-fall", dragonFall()],
];

// 個別出力 + コンタクトシート（金ボタン背景6x + 1x実寸行）
const CW = 16 * 6 + 14, CH = 16 * 6 + 8; // 6枚横並び 8xセル + 1x行
const cellW = 16 * 8;
const sheetW = icons.length * (cellW + 8) + 8;
const sheetH = 16 * 8 + 8 + 16 + 8; // 8x表示 + 1x表示
const sheet = Buffer.alloc(sheetW * sheetH * 4);
const paint = (buf, x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= sheetW || y < 0 || y >= sheetH) return;
    const o = (y * sheetW + x) * 4;
    buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = a;
};
// 金ボタン風グラデ（上#c9a227→下#5c4210）
const goldAt = (t) => {
    const top = [201, 162, 39], bot = [92, 66, 16];
    return top.map((v, i) => Math.round(v + (bot[i] - v) * t));
};
for (let y = 0; y < sheetH; y++) for (let x = 0; x < sheetW; x++) {
    if (y < 16 * 8 + 8) paint(sheet, x, y, ...goldAt(y / (16 * 8 + 8)));
    else paint(sheet, x, y, 30, 30, 44);
}
icons.forEach(([name, px], i) => {
    emit(name, px);
    const ox = 8 + i * (cellW + 8);
    const rgb = {};
    for (const k of Object.keys(px.palette)) rgb[k] = px.palette[k][1].slice(1).match(/../g).map(v => parseInt(v, 16));
    // 8x on gold
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const c = px.g[y * 16 + x];
        if (c === 0) continue;
        for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++)
            paint(sheet, ox + x * 8 + dx, 4 + y * 8 + dy, ...rgb[c]);
    }
    // 1x on dark
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const c = px.g[y * 16 + x];
        if (c === 0) continue;
        paint(sheet, ox + x, 16 * 8 + 12 + y, ...rgb[c]);
    }
});
fs.writeFileSync(path.join(OUT, "contact-sheet.png"), FXD.encodePNG(sheetW, sheetH, sheet));
console.log("done:", icons.map(([n]) => n).join(", "));
