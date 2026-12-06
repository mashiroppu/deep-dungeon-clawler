// PreToolUse フック (matcher: "read|edit|write|notebook_edit"):
// 巨大ファイルへの読み書きを検知して警告を注入する（ブロックはしない）。
// read の場合は「範囲指定や grep の利用」を促し、edit/write の場合は
// 「全体を把握せずに編集すると破壊的になりうる」注意を促す。
// stdin: { tool_input: { file_path | notebook_path } } / stdout: additionalContext
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");
const WARN_BYTES = 1.5 * 1024 * 1024; // 1.5MB 超で警告

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let tool = "", filePath = "";
  try {
    const d = JSON.parse(input);
    tool = d?.tool_name ?? "";
    filePath = d?.tool_input?.file_path ?? d?.tool_input?.notebook_path ?? "";
  } catch { process.exit(0); }

  if (!filePath || !fs.existsSync(DEVIN_DIR)) process.exit(0);

  let size = 0;
  try { size = fs.statSync(filePath).size; } catch { process.exit(0); }
  if (size <= WARN_BYTES) process.exit(0);

  const mb = (size / 1024 / 1024).toFixed(1);
  const advice = tool === "read"
    ? "ファイルが大きすぎます。全体を読むとトークンを大量消費します。offset/limit で範囲指定するか、grep で必要箇所だけ探してください。"
    : "対象ファイルが大きいです。編集前に関連箇所だけを読み、変更範囲を最小限にしてください。";

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      additionalContext: `【大容量ファイル注意】${path.basename(filePath)} は約 ${mb}MB あります。${advice}`
    }
  }));
  process.exit(0);
});
