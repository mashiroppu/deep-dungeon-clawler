// permission-gate.js: 自動承認は副作用の無いコマンドに限定され、
// 連結・改行・コマンド置換・リダイレクト・find のアクション等では approve を出さないこと。
const { spawnSync } = require("child_process");
const path = require("path");
const hook = path.join(__dirname, ".devin/hooks/permission-gate.js");

function decide(command) {
    const r = spawnSync(process.execPath, [hook], {
        input: JSON.stringify({ tool_name: "exec", tool_input: { command } }),
        encoding: "utf8",
    });
    if (r.status !== 0) throw new Error(`hook exited ${r.status}: ${r.stderr}`);
    return r.stdout.includes('"approve"');
}

const mustApprove = [
    "git status", "  git status  ", "git diff", "git diff --stat HEAD~1", "git log --oneline -5",
    "git show HEAD", "ls", "ls -la assets/js", "cat package.json", "pwd",
    "grep -rn objectValidation assets/js", "rg -n enterDungeon", "find . -name test_smoke.js -type f",
    "node --version", "npm ls",
];

const mustNotApprove = [
    // finding の再現ケース
    "npm run test && echo x", "npm run test & echo x", "npm run test | sh", "npm run test;echo x",
    "npm test && node -e \"require('child_process').execSync('id')\"",
    "cat x\nnode -e 1", "cat x\r\nid", "git status\nid",
    "echo $(id)", "cat $(id)", "echo `id`", "ls `id`", "cat ${HOME}",
    "find . -delete", "find . -exec rm {} ;", "find . -execdir sh -c id ;", "find . -ok rm {} ;",
    "find . -okdir rm {} ;", "find . -fprint out.txt", "find . -fprintf out.txt %p",
    // バックスラッシュはシェルが除去するので拒否オプションの偽装に使える
    "find . -de\\lete", "find . -ex\\ec rm {} ;", "rg --p\\re=sh x", "git diff --out\\put=x", "cat C:\\x",
    // リポジトリ定義スクリプトの実行
    "npm test", "npm run test", "npm run build", "npm run test:phases",
    // リダイレクト
    "cat package.json > out.txt", "ls >> out.txt", "cat < /etc/passwd", "git log --oneline>x",
    // 引数オプションでの副作用
    "git diff --output=x", "git log --output x", "rg --pre sh foo", "rg --pre=sh foo",
    // グロブ展開で -delete 等を注入される経路
    "find *", "ls *", "cat ?", "cat [a]",
    // 引用符・その他のメタ文字
    "grep 'a' x", "grep \"a\" x", "ls #", "ls !", "cat %PATH%", "ls ^x", "ls @(a)", "ls (a)",
    // 先頭一致だけで旧実装が通していたもの
    "npm run test:phases-evil", "git branch -D main", "git tag -l x", "npm install", "echo x",
    "node -e 1", "npm run lint", "npx something", "",
    "git stash list && rm x", "pwd\0id",
];

let fail = 0;
for (const c of mustApprove) if (!decide(c)) { console.error("FAIL (should approve):", JSON.stringify(c)); fail++; }
for (const c of mustNotApprove) if (decide(c)) { console.error("FAIL (must not approve):", JSON.stringify(c)); fail++; }

// 不正な stdin では何も出力しない
const bad = spawnSync(process.execPath, [hook], { input: "not json", encoding: "utf8" });
if (bad.status !== 0 || bad.stdout !== "") { console.error("FAIL: invalid stdin should be ignored"); fail++; }

const total = mustApprove.length + mustNotApprove.length + 1;
if (fail) { console.error(`permission-gate: ${fail}/${total} failed`); process.exit(1); }
console.log(`permission-gate: ${total} cases OK`);
