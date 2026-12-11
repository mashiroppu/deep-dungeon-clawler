// EOL-aware patcher: normalizes search/replacement to the file's dominant line ending.
const fs = require("fs");
const applyEol = (file, subs) => {
    let src = fs.readFileSync(file, "utf8");
    const crlf = (src.match(/\r\n/g) || []).length;
    const lf = (src.match(/(?<!\r)\n/g) || []).length;
    const eol = crlf >= lf ? "\r\n" : "\n";
    for (const [o, n] of subs) {
        const os = o.replace(/\n/g, eol), ns = n.replace(/\n/g, eol);
        if (!src.includes(os)) { console.error("MISS in " + file + ": " + os.slice(0, 60).replace(/\r?\n/g, "\\n")); process.exitCode = 1; continue; }
        src = src.split(os).join(ns);
    }
    fs.writeFileSync(file, src);
    console.log("patched " + file + " (eol " + (eol === "\r\n" ? "CRLF" : "LF") + ")");
};

// player.js: hide rarity/tag filters while sell-select mode is on
applyEol("assets/js/player.js", [
    [
        '        sellSelectModeElement.classList.toggle("on", sellSelectMode);\n        sellRarityElement.disabled = sellSelectMode;\n        updateSellSelectedLabel();\n        showInventory();',
        '        sellSelectModeElement.classList.toggle("on", sellSelectMode);\n        sellRarityElement.disabled = sellSelectMode;\n        sellRarityElement.style.visibility = sellSelectMode ? "hidden" : "";\n        if (tagFilterElement) tagFilterElement.style.visibility = sellSelectMode ? "hidden" : "";\n        updateSellSelectedLabel();\n        showInventory();'
    ],
    [
        '    sellRarityElement.disabled = sellSelectMode;\n    if (sellSelectModeElement) sellSelectModeElement.classList.toggle("on", sellSelectMode);',
        '    sellRarityElement.disabled = sellSelectMode;\n    sellRarityElement.style.visibility = sellSelectMode ? "hidden" : "";\n    if (tagFilterElement) tagFilterElement.style.visibility = sellSelectMode ? "hidden" : "";\n    if (sellSelectModeElement) sellSelectModeElement.classList.toggle("on", sellSelectMode);'
    ],
]);

// i18n.js: repair the bare LF injected by the previous patch (normalize to CRLF)
{
    const f = "assets/js/i18n.js";
    let src = fs.readFileSync(f, "utf8");
    const fixed = src.replace(/(?<!\r)\n/g, "\r\n");
    if (fixed !== src) { fs.writeFileSync(f, fixed); console.log("i18n.js bare LF normalized"); }
    else console.log("i18n.js already clean");
}
