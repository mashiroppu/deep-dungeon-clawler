// SessionStart フック: セッション横断のツール失敗パターンを集計して注入する。
// tool-fail-watch.js / exec-watch.js が残す .devin/.toolfail-* / .execfail-*
// 状態ファイルを走査し、「この環境で過去に繰り返し失敗した操作」を可視化する。
// lesson-watch.js（lessons.mdのタグ集計）と補完関係：こちらは生の失敗署名を見る。
// mode: ultra=1回でも再発なら警告 / power=2セッション分以上 / normal=3 / cost=出さない
const fs = require("fs");
const path = require("path");
const { getMode } = require("./mode.js");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");

const THRESHOLD = { ultra: 1, power: 2, normal: 3, cost: Infinity }[getMode()] ?? 3;
if (!isFinite(THRESHOLD)) process.exit(0);

// 揮発的な部分（プレビューID・プロパティ名・URL等）を潰して
// 「同じ種類の失敗」を集計できるようにする
const normalize = (s) => String(s)
    .replace(/preview:[a-f0-9-]{8,}/gi, "preview:*")
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/'[A-Za-z_$][\w$]*'/g, "'*'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);

const sigCounts = new Map(); // normalized sig -> { sessions: Set, count: number, sample }

const addSig = (rawSig, sample, sessionFile) => {
    const sig = normalize(rawSig);
    if (!sig) return;
    if (!sigCounts.has(sig)) sigCounts.set(sig, { sessions: new Set(), count: 0, sample });
    const e = sigCounts.get(sig);
    e.count++;
    e.sessions.add(sessionFile);
};

try {
    for (const f of fs.readdirSync(DEVIN_DIR)) {
        const fp = path.join(DEVIN_DIR, f);
        // tool-fail-watch の状態: JSON array of "tool|errText"
        if (f.startsWith(".toolfail-")) {
            try {
                const arr = JSON.parse(fs.readFileSync(fp, "utf8"));
                if (Array.isArray(arr)) {
                    for (const sig of arr) {
                        const s = String(sig);
                        const tool = s.split("|")[0] || "?";
                        const err = s.split("|").slice(1).join("|").slice(0, 80);
                        addSig(`${tool}|${err}`, err, f);
                    }
                }
            } catch {}
        }
        // exec-watch の状態: { count, sameCount, warned, lastCmd }
        else if (f.startsWith(".execfail-")) {
            try {
                const st = JSON.parse(fs.readFileSync(fp, "utf8"));
                if (st && st.warned && st.lastCmd) {
                    addSig(`exec|${st.lastCmd.slice(0, 60)}`, st.lastCmd.slice(0, 80), f);
                }
            } catch {}
        }
    }
} catch { process.exit(0); }

// 「複数セッションで再発」または「単一セッションで多発」を抽出
const recurring = [...sigCounts.entries()]
    .filter(([, e]) => e.sessions.size >= THRESHOLD || e.count >= THRESHOLD * 2)
    .sort((a, b) => b[1].sessions.size - a[1].sessions.size || b[1].count - a[1].count)
    .slice(0, 5);

if (!recurring.length) process.exit(0);

const list = recurring.map(([sig, e]) => `\`${e.sample}\`(${e.sessions.size}セッション/${e.count}回)`).join("、");
process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext:
            `【環境失敗パターン】過去のセッションで繰り返し失敗した操作があります: ${list}。` +
            `同種のコマンド・ツールを使う際は、まず別アプローチを検討するか lessons.md の回避策を確認してください。`
    }
}));
process.exit(0);
