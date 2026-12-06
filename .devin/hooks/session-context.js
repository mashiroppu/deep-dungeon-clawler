// SessionStart フック: セッション開始時にプロジェクトの概要をコンテキスト注入する。
// AGENTS.md や品質ルールとは別に、「このプロジェクトが何者か」を最初に教える。
// 軽量に保つこと（timeout 10秒以内で終わるよう、深い走査はしない）。
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { getMode } = require("./mode.js");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const lines = [];

// モード別の注入量（ultra=最大 / power=多め / cost=少なめ / normal=標準）
const LIMITS = {
  ultra: { arch: 120, lessons: 16, handoff: 160, decisions: 25, cap: 12000 },
  power: { arch: 80, lessons: 12, handoff: 120, decisions: 20, cap: 8000 },
  normal: { arch: 40, lessons: 8, handoff: 80, decisions: 15, cap: 5000 },
  cost: { arch: 20, lessons: 5, handoff: 40, decisions: 8, cap: 2500 },
};
const L = LIMITS[getMode()] || LIMITS.normal;

// package.json の概要（name / scripts）
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  if (pkg.name) lines.push(`package: ${pkg.name}${pkg.version ? `@${pkg.version}` : ""}`);
  if (pkg.scripts && Object.keys(pkg.scripts).length) {
    const scripts = Object.keys(pkg.scripts).slice(0, 12).join(", ");
    lines.push(`npm scripts: ${scripts}`);
  }
} catch {}

// 言語・ツールの手がかり（ルート直下のみ）
const markers = [
  ["package.json", "Node.js"], ["pyproject.toml", "Python"], ["requirements.txt", "Python"],
  ["Cargo.toml", "Rust"], ["go.mod", "Go"], ["pom.xml", "Java/Maven"], ["build.gradle", "Java/Gradle"],
  ["*.csproj", "C#/.NET"], ["Makefile", "Make"], ["docker-compose.yml", "Docker Compose"],
];
const langs = [];
for (const [file, lang] of markers) {
  if (file.includes("*")) {
    try { if (fs.readdirSync(ROOT).some((f) => f.endsWith(file.slice(1)))) langs.push(lang); } catch {}
  } else if (fs.existsSync(path.join(ROOT, file))) langs.push(lang);
}
if (langs.length) lines.push(`stack hints: ${langs.join(", ")}`);

// git の状態（取れれば。git が無い環境ではスキップ）
try {
  const br = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: ROOT, timeout: 5000, shell: true });
  const branch = (br.stdout || "").toString().trim();
  if (br.status === 0 && branch) lines.push(`git branch: ${branch}`);
} catch {}

// ルート直下のエントリ数（規模感）
try {
  const top = fs.readdirSync(ROOT, { withFileTypes: true });
  const dirs = top.filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules").map((e) => e.name);
  if (dirs.length) lines.push(`top-level dirs: ${dirs.slice(0, 15).join(", ")}`);
} catch {}

if (!lines.length) process.exit(0);

// ARCHITECTURE.md があれば先頭だけ注入（/project-map スキルで生成）
// コンテキスト削減のため40行・合計文字数に上限を設ける
let archCtx = "";
try {
  const arch = fs.readFileSync(path.join(ROOT, ".devin", "ARCHITECTURE.md"), "utf8");
  const archLines = arch.split("\n").slice(0, L.arch).join("\n");
  archCtx = `\n\n【アーキテクチャ概要】(.devin/ARCHITECTURE.md より抜粋)\n${archLines}`;
} catch {}

// lessons.md（過去の失敗教訓）を注入 — 使うほど賢くなるループ
let lessonsCtx = "";
try {
  const lessons = fs.readFileSync(path.join(ROOT, ".devin", "lessons.md"), "utf8");
  const tail = lessons.split("\n").filter(Boolean).slice(-L.lessons).join("\n");
  if (tail) lessonsCtx = `\n\n【過去の失敗教訓（繰り返すな）】\n${tail}`;
} catch {}

// handoff.md（前回の引き継ぎ）を注入 — 「続きをやって」で自然に再開できる
let handoffCtx = "";
try {
  const handoff = fs.readFileSync(path.join(ROOT, ".devin", "handoff.md"), "utf8");
  const head = handoff.split("\n").slice(0, L.handoff).join("\n");
  if (head.trim()) handoffCtx = `\n\n【前回の引き継ぎ（handoff.md）】\n${head}`;
} catch {}

// decisions.md（ユーザーの嗜好・プロジェクトの決定事項）を注入
let decisionsCtx = "";
try {
  const dec = fs.readFileSync(path.join(ROOT, ".devin", "decisions.md"), "utf8");
  const tail = dec.split("\n").filter(Boolean).slice(-L.decisions).join("\n");
  if (tail.trim()) decisionsCtx = `\n\n【ユーザーの嗜好・決定事項】\n${tail}`;
} catch {}

// 注入テキスト全体にモード別上限（肥大化した各ファイル対策）
let ctx = "【プロジェクト概要】\n" + lines.join("\n") + archCtx + lessonsCtx + handoffCtx + decisionsCtx;
if (ctx.length > L.cap) ctx = ctx.slice(0, L.cap) + "\n…（以下省略）";

process.stdout.write(JSON.stringify({
  hookSpecificOutput: {
    hookEventName: "SessionStart",
    additionalContext: ctx
  }
}));
process.exit(0);
