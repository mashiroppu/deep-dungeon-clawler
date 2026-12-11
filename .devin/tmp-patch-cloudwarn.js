const fs = require("fs");
let src = fs.readFileSync("assets/js/cloudsave.js", "utf8");

const helpers = [
    "// ----- Save-failure visibility -----",
    "// Rejections (bad_save/too_large/implausible) are PERMANENT: the server never accepts",
    "// that shape again, and the silent catch chain meant invisible data loss.",
    "let __cloudFailStreak = 0;",
    "const cloudSaveWarning = (show) => {",
    "    let el = document.getElementById(\"cloud-save-warning\");",
    "    if (!show) { if (el) el.style.display = \"none\"; return; }",
    "    if (!el) {",
    "        el = document.createElement(\"div\");",
    "        el.id = \"cloud-save-warning\";",
    "        el.style.cssText = \"position:fixed;left:8px;bottom:8px;z-index:9999;background:#4d1111;color:#ffd7d7;border:1px solid #a33;border-radius:6px;padding:6px 10px;font-size:12px;max-width:280px;pointer-events:none;\";",
    "        document.body.appendChild(el);",
    "    }",
    "    el.textContent = (typeof t === \"function\" ? t(\"cs.saveFail\") : null) || \"SAVE FAILING\";",
    "    el.style.display = \"block\";",
    "};",
    "const __cloudNoteFailure = (e) => {",
    "    __cloudFailStreak++;",
    "    if ((e && e.message === \"rejected\") || __cloudFailStreak >= 5) cloudSaveWarning(true);",
    "};",
    "const __cloudNoteSuccess = () => { __cloudFailStreak = 0; cloudSaveWarning(false); };",
    "",
].join("\n");

if (!src.includes("__cloudNoteFailure =")) {
    src = src.replace("const cloudSave = async () => {", helpers + "const cloudSave = async () => {");
}
if (!src.includes("__cloudNoteFailure(e); throw e;")) {
    src = src.replace("else throw e;", "else { __cloudNoteFailure(e); throw e; }");
}
if (!src.includes("__cloudNoteSuccess();")) {
    src = src.replace(/^(\s*)__saveDirty = false;/m, "$1__cloudNoteSuccess();\n$1__saveDirty = false;");
}
fs.writeFileSync("assets/js/cloudsave.js", src);
console.log("patched:",
    src.includes("__cloudNoteFailure(e); throw e;"),
    src.includes("__cloudNoteSuccess();"),
    src.includes("const __cloudNoteFailure ="));
