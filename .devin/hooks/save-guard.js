// PostToolUse フック (matcher: edit|write|notebook_edit): セーブ互換リマインダー。
// ARCHITECTURE.md規約「セーブ後方互換を非常に重視。player/dungeon/enemyの
// フィールド追加はobjectValidation/initialDungeonLoadにもデフォルト補完を
// 入れる」を機械化する。
// ゲームのコアファイルを編集するたびに、セッション内1回だけ
// 「フィールドを触ったならバリデーション側も確認せよ」と注入する。
// (フィールドを触っていない編集でも出るが、確認コストは低い)
const fs = require("fs");
const path = require("path");

const ROOT = process.env.DEVIN_PROJECT_DIR || process.cwd();
const DEVIN_DIR = path.join(ROOT, ".devin");

// セーブ形状に関わるファイル(フィールド追加が起きやすい所)
const CORE_FILES = new Set([
    "player.js", "dungeon.js", "enemy.js", "equipment.js", "classes.js", "combat.js", "main.js",
]);

const VALIDATION_HINTS = {
    "player.js": "objectValidation(main.js)のplayerData補完",
    "dungeon.js": "initialDungeonLoad(dungeon.js)のdungeonData補完",
    "enemy.js": "enterDungeon(main.js)のenemyData復元バリデーション",
    "equipment.js": "アイテム/装備フィールド→セーブ内equipment配列の互換",
    "classes.js": "アビリティ/クラスフィールド→playerData.abilityLoadout等",
    "combat.js": "戦闘中セーブ(enemyData)のスキーマ",
    "main.js": "saveData/objectValidation自体",
};

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
    let filePath = "", sessionId = "";
    try {
        const d = JSON.parse(input);
        filePath = d?.tool_input?.file_path ?? "";
        sessionId = d?.session_id ?? "";
    } catch { process.exit(0); }

    if (!filePath || !fs.existsSync(DEVIN_DIR)) process.exit(0);
    const base = path.basename(filePath);
    if (!CORE_FILES.has(base)) process.exit(0);

    // セッション毎・ファイル毎に1回だけ警告
    const sf = path.join(DEVIN_DIR, `.saveguard-${sessionId || "global"}`);
    let warned = [];
    try { warned = JSON.parse(fs.readFileSync(sf, "utf8")); } catch {}
    if (!Array.isArray(warned)) warned = [];
    if (warned.includes(base)) process.exit(0);
    warned.push(base);
    try { fs.writeFileSync(sf, JSON.stringify(warned.slice(-50))); } catch {}

    process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext:
                `【セーブ互換リマインダー】${filePath} を編集しました。` +
                `このファイルで player/dungeon/enemy/アイテム のフィールドを追加・変更・削除した場合、` +
                `対応するバリデーション(${VALIDATION_HINTS[base] || "objectValidation/initialDungeonLoad"})にも` +
                `デフォルト補完・型検証を追加してください。変更がなければこの警告は無視して構いません。`
        }
    }));
    process.exit(0);
});
