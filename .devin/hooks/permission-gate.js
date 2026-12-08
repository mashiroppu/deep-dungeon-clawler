// PermissionRequest フック (matcher: "exec"): 明らかに安全な読み取り系コマンドを自動承認する。
// SWE は定型コマンドでいちいち確認を求められると流れが切れるので、
// 「副作用がありえない」コマンドだけをホワイトリストで approve する。
// それ以外は何も出力せず → 通常の権限フローに委ねる。
// stdin: { tool_name, tool_input: { command } } / stdout: {"decision":"approve"}
//
// 判定は「迷ったら承認しない」。先頭一致ではなくコマンド全体を検査する:
//   1. 英数字と少数の記号以外（改行・; & | < > $ ` ( ) 引用符・グロブ等）を含むものは常に非承認
//   2. 固定コマンド（FIXED）との完全一致、または
//   3. 引数付きを許すコマンド（WITH_ARGS）で、危険なオプションを含まないもの

// コマンド全体がこの文字だけで構成されていること（空白はスペース/タブのみ）。
// シェル連結・置換・リダイレクト・グロブ展開・cmd.exe/PowerShell の展開記号を一切通さない。
const SAFE_CHARS = /^[A-Za-z0-9_.\/\\:=,+~ \t-]+$/;

// 完全一致で承認する固定コマンド（空白は 1 つに正規化して比較）
const FIXED = new Set([
  // git の読み取り系
  "git status", "git branch", "git branch -a", "git remote -v",
  "git tag -l", "git stash list",
  // 一覧・場所
  "ls", "ls -la", "ls -l", "ls -a", "dir", "pwd", "Get-ChildItem", "Get-Location",
  // 環境・バージョン確認
  ...["node", "npm", "npx", "python", "python3", "pip", "java", "dotnet"].flatMap((c) => [
    `${c} --version`, `${c} -v`,
  ]),
  "where node", "where npm", "where git", "where python",
  // npm の読み取り系
  "npm ls", "npm list", "npm outdated",
  // プロジェクトのテスト・ビルド
  "npm test", "npm run test", "npm run build",
  "npm run test:phases", "npm run test:bosses", "npm run test:smoke", "npm run test:hate",
]);

// 引数付きで承認するコマンド。値は「このトークンがあれば非承認」の判定。
const deny = (...flags) => (tok) => flags.some((f) => tok === f || tok.startsWith(f + "="));
const WITH_ARGS = {
  "git diff": deny("--output", "--ext-diff", "--no-index"),
  "git log": deny("--output", "--ext-diff"),
  "git show": deny("--output", "--ext-diff"),
  "git blame": deny("--contents"),
  "git ls-files": () => false,
  "git rev-parse": () => false,
  ls: () => false,
  cat: () => false,
  grep: () => false,
  // rg --pre は任意コマンドを実行する
  rg: deny("--pre", "--pre-glob"),
  // find はファイル削除・任意コマンド実行・ファイル書き込みのアクションを持つ
  find: deny("-exec", "-execdir", "-ok", "-okdir", "-delete",
    "-fprint", "-fprint0", "-fprintf", "-fls"),
};

function isSafe(cmd) {
  if (typeof cmd !== "string" || !SAFE_CHARS.test(cmd)) return false;
  const toks = cmd.trim().split(/[ \t]+/).filter(Boolean);
  if (toks.length === 0) return false;
  if (FIXED.has(toks.join(" "))) return true;
  for (const n of [2, 1]) {
    const check = WITH_ARGS[toks.slice(0, n).join(" ")];
    if (check && toks.length >= n) return !toks.slice(n).some(check);
  }
  return false;
}

module.exports = { isSafe };

if (require.main === module) {
  let input = "";
  process.stdin.on("data", (d) => (input += d));
  process.stdin.on("end", () => {
    let cmd = "";
    try {
      cmd = JSON.parse(input)?.tool_input?.command ?? "";
    } catch {
      process.exit(0);
    }
    if (isSafe(cmd)) {
      process.stdout.write(JSON.stringify({ decision: "approve" }));
    }
    process.exit(0);
  });
}
