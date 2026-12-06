// PostToolUse フック (matcher: ""): ツールの出力・入力に秘密情報らしき文字列が
// 含まれていないかスキャンし、検出したら警告を注入する。
// 実際の値は表示せず「パターン名」だけ通知する（秘密情報を再流出させない）。
// stdin: { session_id, tool_name, tool_input, tool_response }
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");

const PATTERNS = [
  { name: "OpenAI系APIキー", re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: "GitHubトークン", re: /\b(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}\b/ },
  { name: "AWSアクセスキー", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Slackトークン", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: "秘密鍵ブロック", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "一般的な秘密代入", re: /(?:api[_-]?key|secret|token|password|passwd|pwd)["'\s]*[:=]["'\s]*[A-Za-z0-9_\-./+]{16,}/i },
];

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "", tool = "", blob = "";
  try {
    const d = JSON.parse(input);
    sessionId = d?.session_id ?? "";
    tool = d?.tool_name ?? "unknown";
    // 出力全体を対象にするが巨大なのは切り詰め（誤検出より見逃しを防ぐ方向で200KBまで）
    blob = JSON.stringify(d?.tool_response ?? "").slice(0, 200000);
    const cmd = d?.tool_input?.command;
    if (typeof cmd === "string") blob += "\n" + cmd.slice(0, 5000);
  } catch { process.exit(0); }

  if (!sessionId || !blob || !fs.existsSync(DEVIN_DIR)) process.exit(0);

  const hits = PATTERNS.filter((p) => p.re.test(blob)).map((p) => p.name);
  if (!hits.length) process.exit(0);

  // 同じパターン種別はセッション内で1回だけ警告
  const sf = path.join(DEVIN_DIR, `.secrets-${sessionId}`);
  let seen = [];
  try { seen = JSON.parse(fs.readFileSync(sf, "utf8")); } catch {}
  const fresh = hits.filter((h) => !seen.includes(h));
  if (!fresh.length) process.exit(0);
  try { fs.writeFileSync(sf, JSON.stringify([...seen, ...fresh].slice(-50))); } catch {}

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext: `【秘密情報ガード】${tool} の入出力に秘密情報らしき文字列（${fresh.join("・")}）を検出しました。値そのものは表示していません。この内容を外部送信・コミット・ログ出力に含めないよう注意してください。誤検出の場合は .env 等のテスト用ダミー値の可能性があります。`
    }
  }));
  process.exit(0);
});
