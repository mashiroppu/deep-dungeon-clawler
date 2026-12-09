// dungeon-gen-demo.js — ダンジョン生成2方式の検証用サンプル。
// 実行: node examples/dungeon-gen-demo.js
// 生成物: dungeon-bsp.png / dungeon-cave.png / dungeon-path.png + ASCII 出力
"use strict";
const fs = require("fs");
const path = require("path");
const dc = require("../dcrpg-grid.js");

const out = (name, buf) => {
    fs.writeFileSync(path.join(__dirname, name), buf);
    console.log("wrote", name);
};

// 1. BSP ダンジョン（部屋+通路）— クラシックなローグライク構造
const bsp = dc.genBSPDungeon({ w: 64, h: 32, seed: 42 });
console.log("=== BSP: rooms=" + bsp.rooms.length + " connected=" + dc.isFullyConnected(bsp.grid));
console.log(dc.gridToASCII(bsp.grid));

// 2. 洞窟（セルオートマトン）— 有機的な空洞構造
const cave = dc.genCaveDungeon({ w: 64, h: 32, seed: 7 });
console.log("\n=== CAVE: connected=" + dc.isFullyConnected(cave.grid));
console.log(dc.gridToASCII(cave.grid));

// 3. A*経路探索の可視化 — 最初の部屋から最後の部屋まで
const r0 = bsp.rooms[0], r1 = bsp.rooms[bsp.rooms.length - 1];
const pathTiles = dc.astar(bsp.grid, { x: r0.cx, y: r0.cy }, { x: r1.cx, y: r1.cy });
console.log("\n=== A* path length: " + (pathTiles ? pathTiles.length - 1 : "null"));
const overlay = (pathTiles || []).map(p => ({ x: p.x, y: p.y, ch: "*" }));
console.log(dc.gridToASCII(bsp.grid, {}, overlay));

// PNG 出力: 視覚確認用（S=起点 E=終点 *=経路）
out("dungeon-bsp.png", dc.renderGridPNG(bsp.grid, { scale: 8 }));
out("dungeon-cave.png", dc.renderGridPNG(cave.grid, { scale: 8 }));
out("dungeon-path.png", dc.renderGridPNG(bsp.grid, {
    scale: 8,
    overlay: [
        ...(pathTiles || []).map(p => ({ x: p.x, y: p.y, color: [220, 80, 80] })),
        { x: r0.cx, y: r0.cy, color: [80, 220, 80] },
        { x: r1.cx, y: r1.cy, color: [80, 80, 240] },
    ],
}));

// 4. FOV 可視化 — 洞窟内の1点からの視界
const rng = dc.makeRng(123);
let fx, fy, tries = 0;
do { fx = rng.int(1, 62); fy = rng.int(1, 30); tries++; } while (cave.grid[fy][fx] === 0 && tries < 100);
const fov = dc.shadowcastFOV(cave.grid, fx, fy, 8);
const fovOverlay = [...fov].map(k => {
    const [x, y] = k.split(",").map(Number);
    return { x, y, color: cave.grid[y][x] === 0 ? [90, 70, 40] : [200, 170, 90] };
});
out("dungeon-fov.png", dc.renderGridPNG(cave.grid, {
    scale: 8,
    overlay: [...fovOverlay, { x: fx, y: fy, color: [80, 220, 80] }],
}));
console.log("\n=== FOV from (" + fx + "," + fy + "): " + fov.size + " cells visible");
