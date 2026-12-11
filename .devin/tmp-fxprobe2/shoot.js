// Headless Edge screenshot of the fx probe
const { execSync, spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/.devin/tmp-fxprobe2/probe.html";
    const fp = path.join(ROOT, p);
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end("nf"); return; }
    const ext = path.extname(fp).toLowerCase();
    const mime = { ".html": "text/html", ".png": "image/png", ".jpg": "image/jpeg", ".js": "text/javascript", ".css": "text/css" }[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": mime });
    fs.createReadStream(fp).pipe(res);
});
server.listen(0, () => {
    const port = server.address().port;
    const url = `http://127.0.0.1:${port}/.devin/tmp-fxprobe2/probe.html`;
    const out = path.join(__dirname, "probe.png");
    const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
    const args = ["--headless=new", "--disable-gpu", `--screenshot=${out}`, "--window-size=1080,560", "--hide-scrollbars", "--virtual-time-budget=3000", url];
    const r = spawn(edge, args, { stdio: "ignore" });
    r.on("exit", () => { server.close(); console.log("shot:", out, fs.existsSync(out) ? "exists" : "MISSING"); process.exit(0); });
    setTimeout(() => { server.close(); console.log("timeout"); process.exit(1); }, 15000);
});
