// css playground 用の最小静的サーバ（依存ゼロ）
//
//   node serve.js [port]     デフォルト 8324
//
// 特徴:
//   - ゲームの実アセット（assets/fonts, assets/css）をそのまま配信するため、
//     スニペットは本番と同じフォント・トークン環境でレンダリングされる
//   - /api/snippets で snippets/ の一覧を動的に返す（manifest不要・ドリフトなし）
//   - ゲームリポジトリ外にコピーされた場合はローカルモードに縮退
//     （実アセットなしでも動くが、フォントは代替になる）
const http = require("http");
const fs = require("fs");
const path = require("path");

// 上に向かって assets/fonts/press-start-2p.woff2 を探し、ゲームリポジトリの
// ルートを特定する。見つからなければ playground 自身をルートにする（縮退モード）
function findRepoRoot() {
    let dir = __dirname;
    for (let i = 0; i < 8; i++) {
        if (fs.existsSync(path.join(dir, "assets", "fonts", "press-start-2p.woff2"))) return dir;
        const up = path.dirname(dir);
        if (up === dir) break;
        dir = up;
    }
    return __dirname;
}

const ROOT = findRepoRoot();
const SNIPPETS = path.join(__dirname, "snippets");
const PORT = process.argv[2] ? parseInt(process.argv[2], 10) : 8324;
const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".eot": "application/vnd.ms-fontobject",
};

http.createServer((req, res) => {
    let p;
    try {
        p = decodeURIComponent(req.url.split("?")[0]);
    } catch (e) {
        // 不正なパーセントエンコーディング（%zz 等）— 落とさず 400 を返す
        res.writeHead(400);
        res.end("bad request");
        return;
    }
    if (p === "/") p = "/index.html";

    // スニペット一覧 API（index.html が動的にギャラリーを構築する）
    if (p === "/api/snippets") {
        fs.readdir(SNIPPETS, (err, files) => {
            if (err) { res.writeHead(500); res.end("[]"); return; }
            const list = files.filter(f => f.endsWith(".html")).sort();
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify(list));
        });
        return;
    }

    // /index.html と /snippets/ は playground ディレクトリ自身、
    // /examples/ はスキルディレクトリ（playground の親）、
    // それ以外はリポジトリルート基準で解決する
    const SKILLDIR = path.dirname(__dirname);
    let file;
    if (p === "/index.html" || p.startsWith("/snippets/")) {
        file = path.join(__dirname, p);
    } else if (p.startsWith("/examples/")) {
        file = path.join(SKILLDIR, p);
    } else {
        file = path.join(ROOT, p);
    }
    // startsWith の前方一致だと `repo-evil` 系の接頭辞バイパスがありうるため、
    // 完全一致か 区切り文字つき一致 のみ許可する
    const within = (base) => file === base || file.startsWith(base + path.sep);
    if (!within(ROOT) && !within(SKILLDIR)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); res.end("not found: " + p); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
        res.end(data);
    });
}).listen(PORT, () => {
    console.log(`css playground: http://127.0.0.1:${PORT}/`);
    console.log(ROOT === __dirname
        ? "  [縮退モード] ゲームアセットが見つからない — フォント等は代替表示"
        : `  [本番モード] ゲームアセット配信あり: ${ROOT}`);
});
