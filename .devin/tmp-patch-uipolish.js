// Batch patch: menu icons, warcry fx, sell-filter hiding, smith equipped design,
// super-affix sparkle, victory-wipe thinning, loot panel re-animation fix.
const fs = require("fs");
const apply = (file, subs) => {
    let src = fs.readFileSync(file, "utf8");
    for (const [oldS, newS] of subs) {
        if (!src.includes(oldS)) { console.error("MISS in " + file + ": " + oldS.slice(0, 70).replace(/\n/g, "\\n")); process.exitCode = 1; continue; }
        src = src.split(oldS).join(newS);
    }
    fs.writeFileSync(file, src);
    console.log("patched " + file);
};

// ---- 1. main.js: drop icons from slots-btn + cheat-btn ----
apply("assets/js/main.js", [
    [`<button id="slots-btn"><i class="fas fa-layer-group"></i>\${t("menu.slots")}`, `<button id="slots-btn">\${t("menu.slots")}`],
    [`<button id="cheat-btn"><i class="fas fa-terminal"></i>\${t("menu.cheat")}`, `<button id="cheat-btn">\${t("menu.cheat")}`],
]);

// ---- 2. classes.js: new warcry sheet geometry (5x5 grid, 21 frames) ----
apply("assets/js/classes.js", [
    [`warcry:            { sheet: "./assets/effects/warcry.png", cols: 5, rows: 6, frames: 30, delay: 40, dx: 0, dy: 0 },`,
     `warcry:            { sheet: "./assets/effects/warcry.png?v=2", cols: 5, rows: 5, frames: 21, delay: 46, dx: 0, dy: 0 },`],
]);

// ---- 3. player.js: hide rarity/tag filters while sell-select mode is on ----
// (visibility, not display:none — the header row must not reflow)
apply("assets/js/player.js", [
    [`        sellSelectModeElement.classList.toggle("on", sellSelectMode);
        sellRarityElement.disabled = sellSelectMode;
        updateSellSelectedLabel();
        showInventory();`,
     `        sellSelectModeElement.classList.toggle("on", sellSelectMode);
        sellRarityElement.disabled = sellSelectMode;
        sellRarityElement.style.visibility = sellSelectMode ? "hidden" : "";
        if (tagFilterElement) tagFilterElement.style.visibility = sellSelectMode ? "hidden" : "";
        updateSellSelectedLabel();
        showInventory();`],
    [`    sellRarityElement.disabled = sellSelectMode;
    if (sellSelectModeElement) sellSelectModeElement.classList.toggle("on", sellSelectMode);`,
     `    sellRarityElement.disabled = sellSelectMode;
    sellRarityElement.style.visibility = sellSelectMode ? "hidden" : "";
    if (tagFilterElement) tagFilterElement.style.visibility = sellSelectMode ? "hidden" : "";
    if (sellSelectModeElement) sellSelectModeElement.classList.toggle("on", sellSelectMode);`],
]);

// ---- 4/5. equipment.js: smith equipped design + super-affix detection/sparkle ----
apply("assets/js/equipment.js", [
    // super-affix detector (super keys always land in stats, so this works for
    // both full items and the lightweight itemShow shape used in drop prints)
    [`const itemAt = (src, idx) => {`,
     `const itemHasSuperAffix = (it) => {
    if (!it || typeof it !== "object") return false;
    if (Array.isArray(it.affixes) && it.affixes.some(a => a && a.super)) return true;
    if (Array.isArray(it.stats)) return it.stats.some(s => s && typeof s === "object" && Object.keys(s).some(k => SUPER_AFFIX_KEYS.has(k)));
    return false;
};
const itemAt = (src, idx) => {`],
    // smith list: equipped rows get a marker class + badge
    [`                    return \`<div class="smith-item \${c.item.rarity}">
                        <div class="smith-item-icon">\${icon}</div>
                        <div class="smith-item-info">
                            <p class="\${c.item.rarity}">\${itemName(c.item)}</p>
                            <div class="smith-badges">`,
     `                    return \`<div class="smith-item \${c.item.rarity}\${c.src === "eq" ? " smith-equipped" : ""}">
                        <div class="smith-item-icon">\${icon}</div>
                        <div class="smith-item-info">
                            <p class="\${c.item.rarity}">\${itemName(c.item)}</p>
                            <div class="smith-badges">
                                \${c.src === "eq" ? \`<span class="equipped-badge">\${t("smith.equipped")}</span>\` : ""}`],
    // drop print: sparkling frame for super-affix drops
    [`        <div class="primary-panel loot-drop-panel" style="padding: 0.5rem; margin-top: 0.5rem;">`,
     `        <div class="primary-panel loot-drop-panel\${itemHasSuperAffix(item) ? " sa-frame" : ""}" style="padding: 0.5rem; margin-top: 0.5rem;">`],
    // inventory row: shimmering name for super-affix items
    [`        itemDiv.innerHTML = \`<p class="\${item.rarity}">\${icon}\${itemName(item)}\${item.gift ?`,
     `        itemDiv.innerHTML = \`<p class="\${item.rarity}">\${icon}\${itemHasSuperAffix(item) ? \`<span class="sa-shimmer">\${itemName(item)}</span>\` : itemName(item)}\${item.gift ?`],
    // detail modal: sparkling frame
    [`    itemInfo.innerHTML = \`
            <div class="content">`,
     `    itemInfo.innerHTML = \`
            <div class="content\${itemHasSuperAffix(item) ? " sa-frame" : ""}">`],
]);

// ---- 6. i18n.js: smith.equipped badge ----
apply("assets/js/i18n.js", [
    [`    "smith.wardedTag":      { en: "Warded", ja: "ワード済" },`,
     `    "smith.wardedTag":      { en: "Warded", ja: "ワード済" },
    "smith.equipped":       { en: "Equipped", ja: "装備中" },`],
]);
