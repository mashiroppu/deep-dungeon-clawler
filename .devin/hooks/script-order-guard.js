// PostToolUse フック (matcher: edit|write|notebook_edit): index.html の
// <script> ロード順ガード。ARCHITECTURE.md規約「index.htmlのJSロード順が
// 依存順。追加時は依存先より後に置く」を機械化する。
// 既知のゲームスクリプトの相対順が変わった場合、または参照先ファイルが
// 存在しない場合に警告する(ブロックはしない)。
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();

// index.html の現行ロード順(依存順)。変更する場合はこのリストも更新すること。
const CANONICAL_ORDER = [
    "howler.min.js",
    "balance.js",
    "balance_override.js",
    "i18n.js",
    "cloud_save.js",
    "utility.js",
    "elements.js",
    "music.js",
    "player.js",
    "equipment_icons.js",
    "equipment.js",
    "classes.js",
    "supporter.js",
    "combat.js",
    "dungeon.js",
    "enemy.js",
    "transfer.js",
    "anti_cheat.js",
    "main.js",
    "tips.js",
    "ambience.js",
    "version_check.js",
];

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
    let filePath = "";
    try { filePath = JSON.parse(input)?.tool_input?.file_path ?? ""; } catch { process.exit(0); }
    if (!filePath) process.exit(0);
    const base = path.basename(filePath).toLowerCase();
    if (base !== "index.html" && base !== "dev.html") process.exit(0);
    if (!fs.existsSync(filePath)) process.exit(0);

    const html = fs.readFileSync(filePath, "utf8");
    const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);
    const problems = [];

    // 1) 参照先ファイルの存在チェック
    for (const src of srcs) {
        const rel = src.replace(/^\.\//, "");
        if (src.startsWith("http")) continue;
        const abs = path.join(ROOT, rel);
        if (!fs.existsSync(abs)) problems.push(`script src が存在しません: ${src}`);
    }

    // 2) 既知スクリプトの相対順チェック(新規スクリプトは末尾扱いで許容)
    const present = srcs
        .map((s) => s.replace(/^\.\//, ""))
        .filter((s) => s.startsWith("assets/js/"))
        .map((s) => s.slice("assets/js/".length));
    const knownInFile = present.filter((s) => CANONICAL_ORDER.includes(s));
    const expected = CANONICAL_ORDER.filter((s) => knownInFile.includes(s));
    const sameOrder = JSON.stringify(knownInFile) === JSON.stringify(expected);
    if (!sameOrder) {
        problems.push(
            `script ロード順が依存順と異なります。\n` +
            `  現在: ${knownInFile.join(" → ")}\n` +
            `  期待: ${expected.join(" → ")}\n` +
            `※意図的な変更なら .devin/hooks/script-order-guard.js の CANONICAL_ORDER も更新してください`
        );
    }

    if (!problems.length) process.exit(0);
    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext: `【script順警告】${filePath}: ${problems.join(" / ")}`
        }
    }));
    process.exit(0);
});
