// probe-dom.js — headless Edge でスニペットを開き、JS実行後のDOMをダンプする
//   node probe-dom.js <snippet名> [budgetMs]
"use strict";
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const BROWSERS = [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
];
const browser = BROWSERS.find(b => fs.existsSync(b));
if (!browser) { console.error("no browser"); process.exit(1); }
const name = process.argv[2] || "smith-repro";
const budget = process.argv[3] || "6000";
const hash = name.includes("repro") ? "#auto" : "";
const url = "http://127.0.0.1:8324/snippets/" + name + ".html" + hash;
const out = execFileSync(browser, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--virtual-time-budget=" + budget, "--dump-dom", url,
], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: 60000 });
fs.writeFileSync(path.join(__dirname, "shots", name + "-dom.html"), out);
const m = out.match(/<pre id="test-results"[^>]*>([\s\S]*?)<\/pre>/);
if (m) {
    console.log(m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
} else {
    console.log("NO-RESULTS-FOUND (page may have failed to boot)");
    const errTray = out.match(/<div id="err-tray"[^>]*>([\s\S]*?)<\/div>/);
    if (errTray) console.log("errtray:", errTray[1].slice(0, 600));
}
