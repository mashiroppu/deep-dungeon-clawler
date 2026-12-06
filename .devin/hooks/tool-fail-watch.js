// PostToolUse フック (matcher: ""): 任意ツールの失敗を lessons.md に記録する。
// exec 失敗は exec-watch.js が担当するので、ここでは exec 以外 + exec も重複しないよう
// 「ツール名+エラー概要」で簡易デデュープする。
// stdin: { session_id, tool_name, tool_response: { success, error/output } }
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");
const LESSONS = path.join(DEVIN_DIR, "lessons.md");
const STATE = (sid) => path.join(DEVIN_DIR, `.toolfail-${sid}`);
const MAX_LESSONS = 60;

function appendLesson(line) {
  try {
    let existing = "";
    try { existing = fs.readFileSync(LESSONS, "utf8"); } catch {}
    const lines = existing.split("\n").filter(Boolean);
    lines.push(line);
    fs.writeFileSync(LESSONS, lines.slice(-MAX_LESSONS).join("\n") + "\n");
  } catch {}
}

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "", tool = "", success = true, errText = "";
  try {
    const d = JSON.parse(input);
    sessionId = d?.session_id ?? "";
    tool = d?.tool_name ?? "unknown";
    success = d?.tool_response?.success !== false;
    const r = d?.tool_response ?? {};
    errText = String(r.error ?? r.stderr ?? r.message ?? "").slice(0, 200);
  } catch { process.exit(0); }

  if (success || !fs.existsSync(DEVIN_DIR)) process.exit(0);

  // 同一ツール+同一エラーの重複記録を防ぐ（セッション内で1回だけ）
  const sig = `${tool}|${errText.slice(0, 80)}`;
  const sf = STATE(sessionId || "global");
  try {
    const seen = JSON.parse(fs.readFileSync(sf, "utf8"));
    if (seen.includes(sig)) process.exit(0);
    seen.push(sig);
    fs.writeFileSync(sf, JSON.stringify(seen.slice(-100)));
  } catch {
    try { fs.writeFileSync(sf, JSON.stringify([sig])); } catch {}
  }

  const date = new Date().toISOString().slice(0, 10);
  const brief = errText ? `: ${errText.split("\n")[0]}` : "";
  appendLesson(`- ${date} [${tool}失敗] ${brief}`);
  process.exit(0);
});
