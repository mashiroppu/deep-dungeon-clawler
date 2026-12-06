// モード判定ヘルパー。`.devin/mode` に "ultra" | "power" | "cost" | "normal" を書くと
// 各フックの挙動が変わる。ファイルが無い/不正な値なら "normal"。
//   ultra  … 超本気ウルトラパワー。品質絶対優先。失敗警告は1回で発火、レビュー必須ルール注入
//   power  … 品質優先。コスト警告は緩く、注入量は多め、テストはフル実行
//   cost   … 節約優先。コスト警告は厳しく、重いスキルの自動発動を抑制、注入量は少なめ
//   normal … バランス（デフォルト）
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const MODE_FILE = path.join(ROOT, ".devin", "mode");
const VALID = new Set(["ultra", "power", "cost", "normal"]);

function getMode() {
  try {
    const m = fs.readFileSync(MODE_FILE, "utf8").trim().toLowerCase();
    return VALID.has(m) ? m : "normal";
  } catch {
    return "normal";
  }
}

module.exports = { getMode, MODE_FILE, VALID };
