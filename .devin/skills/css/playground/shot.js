// shot.js — スニペットをheadless Edgeでスクリーンショットする検証ランナー
//
//   node shot.js [名前フィルタ...]     例: node shot.js layout      → layout-* を全て撮影
//                                      例: node shot.js            → 全スニペット
//
// 出力: shots/<snippet名>.png  （read ツールで目視確認できる）
// 前提: serve.js が 8324 で起動していること。Edge/Chrome のどちらかが存在すること
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const SNIPPETS = path.join(__dirname, "snippets");
const OUT = path.join(__dirname, "shots");
const PORT = 8324;

const BROWSERS = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
];

function findBrowser() {
    for (const b of BROWSERS) if (fs.existsSync(b)) return b;
    throw new Error("shot.js: Edge/Chrome が見つからない");
}

function main() {
    const filters = process.argv.slice(2);
    const browser = findBrowser();
    if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

    // 疎通確認 — serve.js が起きていないと全件 FAIL になり原因が分かりにくい
    try {
        require("child_process").execFileSync(process.execPath, ["-e",
            `require("http").get("http://127.0.0.1:${PORT}/api/snippets",r=>{process.exit(r.statusCode===200?0:1)}).on("error",()=>process.exit(1))`
        ], { stdio: "pipe", timeout: 5000 });
    } catch (e) {
        console.error(`serve.js に接続できません（port ${PORT}）。先に起動してください: node serve.js`);
        process.exit(2);
    }

    const EXAMPLES = path.join(path.dirname(__dirname), "examples");
    const targets = [];
    for (const f of fs.readdirSync(SNIPPETS)) {
        if (f.endsWith(".html") && !f.startsWith("_")) {
            targets.push({ file: f, urlPath: `/snippets/${f}`, outName: f.replace(/\.html$/, ".png") });
        }
    }
    if (fs.existsSync(EXAMPLES)) {
        for (const f of fs.readdirSync(EXAMPLES)) {
            if (f.endsWith(".html")) {
                targets.push({ file: f, urlPath: `/examples/${f}`, outName: "example-" + f.replace(/\.html$/, ".png") });
            }
        }
    }
    const filtered = targets.filter(t => !filters.length || filters.some(q => t.outName.includes(q) || t.file.includes(q)));

    if (!filtered.length) {
        console.log("対象スニペットなし");
        return;
    }

    let ok = 0, fail = 0;
    for (const t of filtered) {
        const out = path.join(OUT, t.outName);
        const url = `http://127.0.0.1:${PORT}${t.urlPath}`;
        try {
            execFileSync(browser, [
                "--headless", "--disable-gpu",
                `--screenshot=${out}`,
                "--window-size=760,500",
                "--hide-scrollbars",
                // keyframesアニメは開始直後の状態が撮れる。停止状態を撮りたい場合は
                // スニペット側で animation-play-state を制御する
                "--virtual-time-budget=1500",
                url,
            ], { stdio: "pipe", timeout: 20000 });
            if (fs.existsSync(out) && fs.statSync(out).size > 3000) {
                ok++;
                console.log(`  ok: ${t.outName}`);
            } else {
                fail++;
                console.log(`  THIN: ${t.outName} — 画像が小さすぎる（レンダリング失敗?）`);
            }
        } catch (e) {
            fail++;
            console.log(`  FAIL: ${t.outName} — ${e.message.slice(0, 120)}`);
        }
    }
    console.log(`${ok} shot, ${fail} failed → shots/`);
}

main();
