// PermissionRequest フック (matcher: "exec"): 明らかに安全な読み取り系コマンドを自動承認する。
// SWE は定型コマンドでいちいち確認を求められると流れが切れるので、
// 「副作用がありえない」コマンドだけをホワイトリストで approve する。
// それ以外は何も出力せず → 通常の権限フローに委ねる。
// stdin: { tool_name, tool_input: { command } } / stdout: {"decision":"approve"}
//
// 設計: 先頭一致の前に「シェル介入文字」を一切含むコマンドを全滅させる。
// リダイレクト(>)・連結(& ; |)・コマンド置換($( )・バッククォート)・改行を
// 許すと、安全なプレフィックスの後ろに何でも匿えるため (scan sfind-97391e02)。

const SAFE = [
  // git の読み取り系
  /^\s*git\s+(status|diff|log|show|remote\s+-v|rev-parse|ls-files|blame|stash\s+list)\b/,
  // branch/tag はサブコマンドによっては削除・改名ができるため裸の一覧形だけ
  /^\s*git\s+branch(\s+(-a|-v|--list))?\s*$/,
  /^\s*git\s+tag(\s+-l)?\s*$/,
  // ファイル閲覧・一覧
  /^\s*(ls|dir|cat|type|pwd|echo|Get-ChildItem|Get-Content|Get-Item|Test-Path|Get-Location)\b/i,
  // 環境・バージョン確認
  /^\s*(node|npm|npx|python|python3|pip|java|dotnet)\s+(--version|-v|--check)\b/,
  /^\s*where\b/i,
  // 検索系（読み取りのみ）— find/fd/rg は実行機能を持つため個別判定（下記）
  /^\s*(findstr|grep)\b/i,
  /^\s*rg\b(?![\s\S]*--pre\b)/i,
  // npm の読み取り系
  /^\s*npm\s+(ls|list|view|outdated|audit\s+--|why|explain)\b/,
];

// npm run test/lint/build/check は「完全一致」だけ許可する。
// 先頭一致だと `npm run test && <任意コマンド>` が承認されていた。
const NPM_RUN_EXACT = /^\s*npm\s+run\s+(test|lint|build|check)\s*$/;

// 介入可能性のある文字を1つでも含むコマンドは絶対に自動承認しない。
// これが通ったコマンドはリテラルなトークンのみで構成され、フラグ検査が信頼できる。
//   & ; |      連結・パイプ（後続コマンドを匿える）
//   > <        リダイレクト（echo/cat 系でファイルを上書きできる）
//   ` $( ) ${} コマンド・変数置換（引数内で任意実行）
//   改行        複数コマンドの連結
//   \          bash が除去するため `-de\lete` が `-delete` として実行され拒否リストを抜ける
//   ' "        クォート連結 `--p're'` → `--pre` でトークンを隠蔽できる
//   * ? [ ]    グロブ展開 — 悪意あるファイル名がフラグに化ける
//   { }        ブレース展開 `-e{,xec}` → `-e -exec` でフラグを組み立てられる
// 厳しさの代償として grep "quoted" 等は手動承認に落ちるが、自動承認は
// あくまで省力化なので安全側に倒す (scan sfind-97391e02)。
const SHELL_METACHAR = /[&|;><`'"\\*?[\]{}\r\n$]/;

// 実行・削除・書き込み系フラグ。SHELL_METACHAR 通過後のコマンドは
// リテラルトークンのみなので、このスキャンは隠蔽不可能。
const DENY_TOKENS = /(^|\s)(--?pre\b|--?pre-glob\b|--output\b|--ext-diff\b|--exec\b|--exec-batch\b|-exec\b|-execdir\b|-delete\b|-ok\b|-okdir\b|-fls\b|-fprint\b|-fprint0\b|-fprintf\b|-[xX])/;

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = JSON.parse(input)?.tool_input?.command ?? "";
  } catch {
    process.exit(0);
  }
  // 介入文字を含むものは検査しない — 常に通常の権限フローへ
  if (SHELL_METACHAR.test(cmd)) {
    process.exit(0);
  }
  // 危険フラグを含むものも非承認（git --output=ファイル書き込み、
  // rg --pre/find -exec/fd -x=任意実行、find -delete=削除）
  if (DENY_TOKENS.test(cmd)) {
    process.exit(0);
  }
  if (/^\s*(find|fd)\b/.test(cmd) || NPM_RUN_EXACT.test(cmd) || SAFE.some((re) => re.test(cmd))) {
    process.stdout.write(JSON.stringify({ decision: "approve" }));
  }
  process.exit(0);
});
