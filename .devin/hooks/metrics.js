// 全イベント共通ロガー。hook_event_name 等を .devin/logs/events.jsonl に1行JSONで追記。
// /retrospect スキルがこのログを分析する。失敗しても静かに終了（メトリクスで本体を止めない）。
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const LOG_DIR = path.join(ROOT, ".devin", "logs");
const LOG_FILE = path.join(LOG_DIR, "events.jsonl");

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  try {
    const d = JSON.parse(input);
    const rec = {
      ts: new Date().toISOString(),
      event: d.hook_event_name ?? "unknown",
      session_id: d.session_id ?? null,
      prompt_id: d.prompt_id ?? null,
      tool_name: d.tool_name ?? null,
    };
    // PostToolUse は成功可否、Stop は介入済みフラグを記録
    if (d.tool_response && typeof d.tool_response.success === "boolean") rec.success = d.tool_response.success;
    if (typeof d.stop_hook_active === "boolean") rec.stop_hook_active = d.stop_hook_active;
    // exec のコマンド先頭だけ記録（長すぎるのと秘密情報を避けるため切り詰め）
    const cmd = d.tool_input?.command;
    if (typeof cmd === "string") rec.command = cmd.slice(0, 200);

    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, JSON.stringify(rec) + "\n");
  } catch {}
  process.exit(0);
});
