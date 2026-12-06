// PostToolUse フック (matcher: ""): セッション内の高コストツール使用をカウントし、
// 閾値を超えたら「本当に必要か確認せよ」と一度だけ注入するコストサーキットブレーカー。
// 対象: run_subagent / webfetch / web_search（トークン消費が大きいもの）
// stdin: { session_id, tool_name } / 状態: .devin/.cost-<session_id>
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");

const { getMode } = require("./mode.js");

const HEAVY = {
  run_subagent: "sub",
  read_subagent: "sub",
  webfetch: "web",
  web_search: "web",
};
// モード別閾値: cost=厳しい / normal=標準 / power=緩い（品質優先）/ ultra=実質無制限（暴走検知のみ残す）
const THRESHOLD_MAP = {
  cost: { sub: 3, web: 8, all: 15 },
  normal: { sub: 5, web: 15, all: 30 },
  power: { sub: 10, web: 30, all: 60 },
  ultra: { sub: 20, web: 50, all: 100 },
};

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "", tool = "";
  try {
    const d = JSON.parse(input);
    sessionId = d?.session_id ?? "";
    tool = d?.tool_name ?? "";
  } catch { process.exit(0); }

  const cat = HEAVY[tool];
  if (!sessionId || !cat || !fs.existsSync(DEVIN_DIR)) process.exit(0);

  const THRESHOLDS = THRESHOLD_MAP[getMode()] || THRESHOLD_MAP.normal;
  const sf = path.join(DEVIN_DIR, `.cost-${sessionId}`);
  let st = { sub: 0, web: 0, all: 0, warned: {} };
  try { st = JSON.parse(fs.readFileSync(sf, "utf8")); } catch {}
  st[cat] = (st[cat] || 0) + 1;
  st.all = (st.all || 0) + 1;

  // 警告判定（カテゴリごとに1回だけ）
  const hits = [];
  if (st.sub >= THRESHOLDS.sub && !st.warned.sub) { st.warned.sub = true; hits.push(`サブエージェント ${st.sub}回`); }
  if (st.web >= THRESHOLDS.web && !st.warned.web) { st.warned.web = true; hits.push(`Web系ツール ${st.web}回`); }
  if (st.all >= THRESHOLDS.all && !st.warned.all) { st.warned.all = true; hits.push(`高コストツール合計 ${st.all}回`); }

  try { fs.writeFileSync(sf, JSON.stringify(st)); } catch {}
  if (!hits.length) process.exit(0);

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext: `【コスト注意】このセッションで ${hits.join("・")} を消費しています。トークン消費が大きい操作です。本当に必要か確認し、代替手段（grep/read での直接調査・対象を絞ったテスト等）がないか検討してください。詳細は /cost-report で分析できます。`
    }
  }));
  process.exit(0);
});
