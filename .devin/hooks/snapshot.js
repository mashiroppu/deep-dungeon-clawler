// PreToolUse フック (matcher: edit|write|notebook_edit): 編集前に既存ファイルをバックアップ。
// 保存先: .devin/snapshots/<session_id>/<timestamp>/<プロジェクト相対パス>
//
// CLI モード（/rewind スキルから使用）:
//   node .devin/hooks/snapshot.js list              … スナップショット一覧
//   node .devin/hooks/snapshot.js restore <index>   … index 番目を元に戻す
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");
const SNAP_DIR = path.join(DEVIN_DIR, "snapshots");

function listSnapshots() {
  if (!fs.existsSync(SNAP_DIR)) { console.log("(スナップショットなし)"); return; }
  const sessions = fs.readdirSync(SNAP_DIR).filter((d) => fs.statSync(path.join(SNAP_DIR, d)).isDirectory());
  const items = [];
  for (const s of sessions) {
    for (const ts of fs.readdirSync(path.join(SNAP_DIR, s))) {
      const dir = path.join(SNAP_DIR, s, ts);
      const files = [];
      (function walk(d, rel) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) walk(p, rel ? `${rel}/${e.name}` : e.name);
          else files.push(rel ? `${rel}/${e.name}` : e.name);
        }
      })(dir, "");
      items.push({ session: s, ts, dir, files, mtime: fs.statSync(dir).mtimeMs });
    }
  }
  items.sort((a, b) => b.mtime - a.mtime);
  items.forEach((it, i) => {
    console.log(`[${i}] ${new Date(it.mtime).toLocaleString()} session=${it.session.slice(0, 8)} files=${it.files.length}`);
    it.files.slice(0, 10).forEach((f) => console.log(`    ${f}`));
  });
  if (!items.length) console.log("(スナップショットなし)");
}

function restoreSnapshot(index) {
  const sessions = fs.existsSync(SNAP_DIR) ? fs.readdirSync(SNAP_DIR) : [];
  const items = [];
  for (const s of sessions) {
    for (const ts of fs.readdirSync(path.join(SNAP_DIR, s))) {
      const dir = path.join(SNAP_DIR, s, ts);
      items.push({ dir, mtime: fs.statSync(dir).mtimeMs });
    }
  }
  items.sort((a, b) => b.mtime - a.mtime);
  const target = items[Number(index)];
  if (!target) { console.log("invalid index"); process.exit(1); }
  const restored = [];
  (function walk(d, rel) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, rel ? `${rel}/${e.name}` : e.name);
      else {
        const dest = path.join(ROOT, rel ? `${rel}/${e.name}` : e.name);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(p, dest);
        restored.push(rel ? `${rel}/${e.name}` : e.name);
      }
    }
  })(target.dir, "");
  console.log(`restored ${restored.length} file(s):`);
  restored.forEach((f) => console.log(`  ${f}`));
}

// CLI モード
if (process.argv[2] === "list") { listSnapshots(); process.exit(0); }
if (process.argv[2] === "restore") { restoreSnapshot(process.argv[3]); process.exit(0); }

// フックモード: stdin から file_path を受け取りバックアップ
let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  try {
    const data = JSON.parse(input);
    const filePath = data?.tool_input?.file_path ?? "";
    const sessionId = data?.session_id ?? "unknown";
    if (!filePath || !fs.existsSync(filePath) || !fs.existsSync(DEVIN_DIR)) process.exit(0);

    const rel = path.relative(ROOT, filePath) || path.basename(filePath);
    const destDir = path.join(SNAP_DIR, sessionId, String(Date.now()));
    const dest = path.join(destDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(filePath, dest);
  } catch {}
  process.exit(0);
});
