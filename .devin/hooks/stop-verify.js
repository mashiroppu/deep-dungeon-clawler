// Stop hook v3: このセッションでファイル編集があった場合、実際に検証を実行する。
// 優先順位:
//   1. package.json の scripts.test / scripts.lint があればそれを実行
//   2. なければ test_*.js / *.test.js 等のテストファイルを走査して実行
//   3. どちらもなければ構文検証と自己レビューを促して終了をブロック（1回限り）
// - 編集なし → そのまま終了を許可
// - stop_hook_active=true（既に介入済み）→ 無限ループ防止のため常に許可
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { getMode } = require("./mode.js");

// cmd.exe can't use UNC paths as cwd and can't resolve exe paths containing
// spaces via shell:true, so node/npm are spawned directly (CreateProcess
// handles UNC working directories). \"\\?\UNC\" extended paths are normalized
// to plain "\\\\server\share" form which both node and CreateProcess accept.
const normalizeWinPath = (p) => {
  if (process.platform !== "win32" || typeof p !== "string") return p;
  if (p.startsWith("\\\\?\\UNC\\")) return "\\\\" + p.slice(8);
  return p;
};

const ROOT = normalizeWinPath(process.env.DEVIN_PROJECT_DIR || process.cwd());
const DEVIN_DIR = path.join(ROOT, ".devin");
const SKIP_DIRS = new Set(["node_modules", ".git", ".devin", "swe-enhance"]);
const TEST_RE = /(^test_.*\.js$|\.(test|spec)\.(js|mjs|cjs)$)/;
const MAX_TESTS = 10;
const SNAP_DIR = path.join(DEVIN_DIR, "snapshots");
const TEST_TIMEOUT = 60000; // network-share workspaces make test IO slow
const NPM_TEST_TIMEOUT = 300000; // ultra/power はフルスイート実行 — 60s では必ずタイムアウトしていた
const NPM_LINT_TIMEOUT = 30000;

function findTests(dir, depth, out, cap = MAX_TESTS) {
  if (depth < 0 || out.length >= cap) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (out.length >= cap) return;
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name) && !e.name.startsWith(".")) findTests(path.join(dir, e.name), depth - 1, out, cap);
    } else if (TEST_RE.test(e.name)) {
      out.push(path.join(dir, e.name));
    }
  }
}

// このセッションで編集されたファイルの stem 一覧をスナップショットから逆引きする
function editedStems(sessionId) {
  const stems = new Set();
  const sDir = path.join(SNAP_DIR, sessionId);
  try {
    if (!fs.existsSync(sDir)) return [];
    for (const ts of fs.readdirSync(sDir)) {
      const tDir = path.join(sDir, ts);
      if (!fs.statSync(tDir).isDirectory()) continue;
      (function walk(d) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) walk(p);
          else {
            const stem = path.basename(e.name).replace(/\.[^.]+$/, "").toLowerCase();
            if (stem.length > 2 && !TEST_RE.test(e.name)) stems.add(stem);
          }
        }
      })(tDir);
    }
  } catch {}
  return [...stems];
}

// 編集ファイルに関連するテストだけを選ぶ（コスト削減）。見つからなければ空配列
function relatedTests(stems) {
  if (!stems.length) return [];
  const all = [];
  findTests(ROOT, 3, all, 50);
  return all.filter((t) => {
    const b = path.basename(t).toLowerCase();
    return stems.some((s) => b.includes(s));
  }).slice(0, 5);
}

function readPkgScripts() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    return pkg.scripts || {};
  } catch { return {}; }
}

function run(cmd, args, timeout, cwd) {
  const workdir = normalizeWinPath(cwd || ROOT);
  let file = cmd, argv = args, useShell = false;
  if (cmd === process.execPath || cmd === "node") {
    file = process.execPath;
  } else if (cmd === "npm") {
    const npmCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
    if (fs.existsSync(npmCli)) {
      file = process.execPath;
      argv = [npmCli, ...args];
    } else {
      useShell = true;
    }
  } else {
    useShell = true;
  }
  const r = spawnSync(file, argv, { timeout, cwd: workdir, shell: useShell });
  const timedOut = r.error && (r.error.code === "ETIMEDOUT" || r.killed) || r.signal === "SIGTERM";
  const out = ((r.stderr || "") + (r.stdout || "")).toString().slice(-800);
  return { ok: r.status === 0 && !timedOut, timedOut, out };
}

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let sessionId = "", active = false;
  try {
    const data = JSON.parse(input);
    sessionId = data?.session_id ?? "";
    active = data?.stop_hook_active === true;
  } catch {}

  if (active) process.exit(0); // 介入済み → 許可（ループ防止）

  const marker = path.join(DEVIN_DIR, `.dirty-${sessionId}`);
  const dirty = sessionId && fs.existsSync(marker);
  if (!dirty) process.exit(0); // 編集なし → 検証不要

  const scripts = readPkgScripts();
  const failures = [];
  const timeouts = [];
  const passed = [];

  const record = (label, r) => {
    if (r.timedOut) timeouts.push(label);
    else if (r.ok) passed.push(label);
    else failures.push(`--- ${label} ---\n${r.out}`);
  };

  // 変更ファイルに対応するテストがあればそれだけ実行（フルスイートより低コスト）
  // ※ power / ultra モード（品質優先）では常にフルスイートを実行する
  const targeted = (getMode() === "power" || getMode() === "ultra") ? [] : relatedTests(editedStems(sessionId));
  let targetedMode = false;
  if (targeted.length) {
    targetedMode = true;
    for (const t of targeted) {
      const r = run(process.execPath, [t], TEST_TIMEOUT, path.dirname(t));
      record(`関連テスト ${path.relative(ROOT, t)}`, r);
    }
  } else if (scripts.test) {
    // npm test を優先（package.json の正規ルート）
    record("npm test", run("npm", ["test"], NPM_TEST_TIMEOUT));
  } else {
    // テストファイル走査
    const tests = [];
    findTests(ROOT, 3, tests);
    if (tests.length === 0) {
      try { fs.unlinkSync(marker); } catch {}
      process.stdout.write(JSON.stringify({
        decision: "block",
        reason: "このセッションでファイルが編集されましたが、テストファイルも npm test スクリプトも見つかりません。node --check 等で構文検証し、変更内容を自己レビューしてから終了してください。"
      }));
      process.exit(0);
    }
    for (const t of tests) {
      const r = run(process.execPath, [t], TEST_TIMEOUT, path.dirname(t));
      record(path.relative(ROOT, t), r);
    }
  }

  // lint スクリプトがあれば追加で実行（test の有無に関わらず）
  if (scripts.lint && failures.length === 0) {
    record("npm run lint", run("npm", ["run", "lint"], NPM_LINT_TIMEOUT));
  }

  const timeoutNote = timeouts.length
    ? `\nタイムアウトで未検証: ${timeouts.join(", ")}（重いテストは手動で確認してください）`
    : "";

  if (failures.length > 0) {
    // 検証失敗を lessons.md に記録（次回セッションで SessionStart 注入される）
    try {
      const failedNames = failures.map((f) => f.split("\n")[0].replace(/^--- | ---$/g, "")).join(", ");
      const lessonsFile = path.join(DEVIN_DIR, "lessons.md");
      let existing = "";
      try { existing = fs.readFileSync(lessonsFile, "utf8"); } catch {}
      const lines = existing.split("\n").filter(Boolean);
      lines.push(`- ${new Date().toISOString().slice(0, 10)} [検証失敗] ${failedNames.slice(0, 200)}`);
      fs.writeFileSync(lessonsFile, lines.slice(-60).join("\n") + "\n");
    } catch {}
    process.stdout.write(JSON.stringify({
      decision: "block",
      reason: `検証失敗のため終了をブロック:\n${failures.join("\n").slice(0, 3000)}${timeoutNote}\n\n失敗を修正するか、失敗が既存の問題である根拠を示してから終了してください。`
    }));
  } else {
    try { fs.unlinkSync(marker); } catch {}
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "Stop",
        additionalContext: `検証完了${targetedMode ? "（変更ファイル関連のテストのみ実行）" : ""}: ${passed.length}件パス${timeouts.length ? `（${timeouts.length}件はタイムアウトで未検証: ${timeouts.join(", ")}）` : ""}。${getMode() === "ultra"
          ? "【ultra必須】終了前に reviewer または design-critic サブエージェントによるレビューと『残っているリスク』の報告を済ませてください（モデル利用不可時のみ自己レビュー代替可）。"
          : "終了前に git diff の自己レビュー（または reviewer サブエージェントの利用）と『残っているリスク』の報告を済ませてください。"}`
      }
    }));
  }
  process.exit(0);
});
