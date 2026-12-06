// PostCompaction フック: コンテキスト圧縮後にルールを再注入する。
// 圧縮で AGENTS.md の内容が薄れても、ここで毎回ルールが復活する。
// あわせて handoff.md（引き継ぎ）と decisions.md（嗜好・決定事項）も再注入し、
// 長時間セッションでも「何をしていたか」「ユーザーの好み」を忘れないようにする。
const fs = require("fs");
const path = require("path");
const context = require("./shared-rules.js");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN = path.join(ROOT, ".devin");

let extra = "";
try {
  const h = fs.readFileSync(path.join(DEVIN, "handoff.md"), "utf8").split("\n").slice(0, 60).join("\n");
  if (h.trim()) extra += `\n\n【引き継ぎメモ（handoff.md）】\n${h}`;
} catch {}
try {
  const d = fs.readFileSync(path.join(DEVIN, "decisions.md"), "utf8").split("\n").filter(Boolean).slice(-10).join("\n");
  if (d.trim()) extra += `\n\n【ユーザーの嗜好・決定事項】\n${d}`;
} catch {}

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "PostCompaction",
    additionalContext: "コンテキスト圧縮が行われました。作業ルールを再確認してください:\n" + context + extra
  }
}));
