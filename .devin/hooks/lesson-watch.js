// UserPromptSubmit フック: lessons.md の失敗パターンを集計し、
// 「繰り返し記録されている失敗カテゴリ」をプロンプト毎に警告注入する。
// exec-watch.js がセッション内の連続失敗を見るのに対し、こちらは
// セッションを跨いだ慢性パターン（例: browser_tab失敗が頻発）を検知する。
// mode: ultra=1回でも記録があれば警告 / power=2回以上 / normal=3回 / cost=警告しない
const fs = require("fs");
const path = require("path");
const { getMode } = require("./mode.js");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const LESSONS = path.join(ROOT, ".devin", "lessons.md");

const THRESHOLD = { ultra: 1, power: 2, normal: 3, cost: Infinity }[getMode()] ?? 3;
if (!isFinite(THRESHOLD)) process.exit(0);

let lines;
try { lines = fs.readFileSync(LESSONS, "utf8").split("\n"); } catch { process.exit(0); }

// "- YYYY-MM-DD [tag] text" 形式からタグを集計
const counts = new Map();
for (const l of lines) {
    const m = l.match(/^-\s*\d{4}-\d{2}-\d{2}\s*\[(.+?)\]/);
    if (!m) continue;
    const tag = m[1].trim();
    counts.set(tag, (counts.get(tag) || 0) + 1);
}

const recurring = [...counts.entries()]
    .filter(([, n]) => n >= THRESHOLD)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

if (!recurring.length) process.exit(0);

const list = recurring.map(([tag, n]) => `${tag}(${n}回)`).join("、");
process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext:
            `【再発警告】lessons.md に同種の失敗が繰り返し記録されています: ${list}。` +
            `今回の作業で同じパターン（ツール失敗・手順ミス・環境依存エラー）に陥りやすいので、` +
            `該当ツールを使う前に lessons.md の該当行を確認し、回避策を先に適用してください。`
    }
}));
process.exit(0);
