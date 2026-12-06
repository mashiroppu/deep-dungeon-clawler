// PostToolUse フック (matcher: edit|write|notebook_edit): i18n整合チェック。
// このプロジェクトは日英両対応が必須(AGENTS/decisions.md規約)。
//  - i18n.js 編集時: 各エントリに en: と ja: の両方があるか検査
//  - 他の assets/js/*.js 編集時: リテラルな t("key")/tParams("key") が
//    STRINGS に存在するか検査(動的キー ${...} は対象外)
// 問題があれば additionalContext で警告(ブロックはしない)。
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const I18N = path.join(ROOT, "assets", "js", "i18n.js");

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
    let filePath = "";
    try { filePath = JSON.parse(input)?.tool_input?.file_path ?? ""; } catch { process.exit(0); }
    if (!filePath || !fs.existsSync(filePath)) process.exit(0);

    const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
    const problems = [];

    if (rel === "assets/js/i18n.js") {
        // エントリは1行1件: "key": { en: "...", ja: "..." }
        const src = fs.readFileSync(filePath, "utf8");
        for (const line of src.split("\n")) {
            const m = line.match(/^\s*"([^"]+)"\s*:\s*\{(.*)\},?\s*$/);
            if (!m) continue;
            const hasEn = /\ben\s*:/.test(m[2]);
            const hasJa = /\bja\s*:/.test(m[2]);
            if (!hasEn || !hasJa) {
                problems.push(`i18nキー "${m[1]}" に ${!hasEn ? "en" : ""}${!hasEn && !hasJa ? "と" : ""}${!hasJa ? "ja" : ""} がありません`);
            }
        }
    } else if (/^assets\/js\/[^/]+\.js$/.test(rel)) {
        // STRINGS のキー集合を収集
        let keys;
        try {
            const i18nSrc = fs.readFileSync(I18N, "utf8");
            keys = new Set();
            for (const line of i18nSrc.split("\n")) {
                const m = line.match(/^\s*"([^"]+)"\s*:\s*\{/);
                if (m) keys.add(m[1]);
            }
        } catch { process.exit(0); }

        const src = fs.readFileSync(filePath, "utf8");
        const used = new Set();
        for (const m of src.matchAll(/\bt(?:Params)?\(\s*["'`]([^"'`]+)["'`]/g)) {
            const k = m[1];
            // 動的キー(t(`prefix.${x}`)や連結)は静的検証不可なので除外
            if (k.includes("${") || k.endsWith(".") || k.includes("+")) continue;
            used.add(k);
        }
        const missing = [...used].filter((k) => !keys.has(k));
        for (const k of missing.slice(0, 10)) {
            problems.push(`t("${k}") が i18n.js の STRINGS に未定義です(${rel})`);
        }
        if (missing.length > 10) problems.push(`...他${missing.length - 10}件`);
    } else {
        process.exit(0);
    }

    if (!problems.length) process.exit(0);
    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext:
                `【i18n警告】${problems.join(" / ")}。` +
                `このプロジェクトは日英両対応必須です。i18n.js の STRINGS に "key": { en: "...", ja: "..." } 形式で追加してください。`
        }
    }));
    process.exit(0);
});
