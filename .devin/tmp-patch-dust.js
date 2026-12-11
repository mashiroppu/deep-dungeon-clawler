// Replace aurora-frame sparkle with overlaid dust particles (sa-dust).
// equipment.js is LF-endings; test_affixes.js LF. Write carefully.
const fs = require("fs");
const apply = (file, subs) => {
    let src = fs.readFileSync(file, "utf8");
    for (const [o, n] of subs) {
        if (!src.includes(o)) { console.error("MISS in " + file + ": " + o.slice(0, 70).replace(/\n/g, "\\n")); process.exitCode = 1; continue; }
        src = src.split(o).join(n);
    }
    fs.writeFileSync(file, src);
    console.log("patched " + file);
};

// ---- equipment.js ----
apply("assets/js/equipment.js", [
    // dust particle generator next to the detector
    [
        "const itemAt = (src, idx) => {",
        "// Sparkling dust overlay for super-affix gear: N particles (dots + 4-point\n" +
        "// stars) scattered over the host panel. Positions/delays are randomized at\n" +
        "// render time; the animation itself is pure CSS, no timers involved.\n" +
        "const saDustHtml = (n) => {\n" +
        "    let p = \"\";\n" +
        "    for (let i = 0; i < n; i++) {\n" +
        "        const star = Math.random() < 0.35;\n" +
        "        const x = (Math.random() * 94 + 3).toFixed(1);\n" +
        "        const y = (Math.random() * 86 + 7).toFixed(1);\n" +
        "        const s = star ? (Math.random() * 4 + 6).toFixed(1) : (Math.random() * 2 + 2).toFixed(1);\n" +
        "        const dl = (Math.random() * 2.6).toFixed(2);\n" +
        "        const du = (Math.random() * 1.6 + 1.6).toFixed(2);\n" +
        "        p += `<i class=\"${star ? \"st\" : \"\"}\" style=\"left:${x}%;top:${y}%;width:${s}px;height:${s}px;animation-delay:${dl}s;animation-duration:${du}s\"></i>`;\n" +
        "    }\n" +
        "    return `<span class=\"sa-dust\" aria-hidden=\"true\">${p}</span>`;\n" +
        "};\n" +
        "const itemAt = (src, idx) => {"
    ],
    // drop print: dust inside the panel
    [
        '        <div class="primary-panel loot-drop-panel${itemHasSuperAffix(item) ? " sa-frame" : ""}" style="padding: 0.5rem; margin-top: 0.5rem;">',
        '        <div class="primary-panel loot-drop-panel${itemHasSuperAffix(item) ? " sa-frame" : ""}" style="padding: 0.5rem; margin-top: 0.5rem;">${itemHasSuperAffix(item) ? saDustHtml(12) : ""}'
    ],
    // inventory rows: revert name to plain, dust overlay on the row instead
    [
        '        itemDiv.innerHTML = `<p class="${item.rarity}">${icon}${itemHasSuperAffix(item) ? `<span class="sa-shimmer">${itemName(item)}</span>` : itemName(item)}',
        '        itemDiv.innerHTML = `<p class="${item.rarity}">${icon}${itemName(item)}'
    ],
    // inventory row: host class + dust injection — the row div itself carries sa-frame
    [
        '        itemDiv.className = "items";\n        if (sellSelectMode && item.uid && sellSelectedUids.has(item.uid)) itemDiv.classList.add("sell-marked");',
        '        itemDiv.className = "items";\n        if (itemHasSuperAffix(item)) itemDiv.classList.add("sa-frame");\n        if (sellSelectMode && item.uid && sellSelectedUids.has(item.uid)) itemDiv.classList.add("sell-marked");'
    ],
    // detail modal content: dust inside
    [
        '            <div class="content${itemHasSuperAffix(item) ? " sa-frame" : ""}">\n                <h3 class="${item.rarity}">${icon}${itemName(item)}${item.gift ?',
        '            <div class="content${itemHasSuperAffix(item) ? " sa-frame" : ""}">${itemHasSuperAffix(item) ? saDustHtml(14) : ""}\n                <h3 class="${item.rarity}">${icon}${itemName(item)}${item.gift ?'
    ],
    // equipped slots: host class + dust
    [
        '        equipDiv.className = "items";\n        const plainName',
        '        equipDiv.className = "items";\n        if (itemHasSuperAffix(item)) equipDiv.classList.add("sa-frame");\n        const plainName'
    ],
    [
        '        equipDiv.innerHTML = `<button class="${item.rarity}" title="${equipTitle}" aria-label="${equipTitle}">${icon}${item.locked ? `<span class="eq-lock">${eqSvgIcon("lock")}</span>` : ""}</button>`;',
        '        equipDiv.innerHTML = `<button class="${item.rarity}" title="${equipTitle}" aria-label="${equipTitle}">${icon}${item.locked ? `<span class="eq-lock">${eqSvgIcon("lock")}</span>` : ""}</button>${itemHasSuperAffix(item) ? saDustHtml(5) : ""}`;'
    ],
]);

// inventory rows still need dust injected — do it where the row html closes.
// (separate pass because the row template is one long line)
{
    const f = "assets/js/equipment.js";
    let src = fs.readFileSync(f, "utf8");
    const o = '${tagBadgesHtml(item)}</p>${isNewDrop ? `<span class="new-badge"><span>NEW</span></span>` : ""}`;';
    if (!src.includes(o)) { console.error("MISS row-dust"); process.exitCode = 1; }
    else {
        src = src.split(o).join('${tagBadgesHtml(item)}</p>${isNewDrop ? `<span class="new-badge"><span>NEW</span></span>` : ""}${itemHasSuperAffix(item) ? saDustHtml(6) : ""}`;');
        fs.writeFileSync(f, src);
        console.log("row dust injected");
    }
}

// ---- style.css: remove aurora + shimmer, add dust styles ----
{
    const f = "assets/css/style.css";
    let src = fs.readFileSync(f, "utf8");
    // cut the whole aurora block: from the section comment to just before the loot-static comment
    const start = src.indexOf("/* ===== Super-affix sparkle: golden glow frame + shimmering name ===== */");
    const end = src.indexOf("/* Loot panels in older log lines must not replay");
    if (start < 0 || end < 0 || end <= start) { console.error("MISS css block"); process.exitCode = 1; }
    else {
        const dust = `/* ===== Super-affix sparkle: dust particles layered over the panel ===== */
/* sa-frame marks the positioning host; the dust overlay (.sa-dust) is injected
   by saDustHtml() at render time — pure CSS animation, no timers. */
.sa-frame { position: relative; }
.sa-dust {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
    pointer-events: none;
    z-index: 6;
}
.sa-dust i {
    position: absolute;
    border-radius: 50%;
    background: #fff8e0;
    box-shadow: 0 0 4px 1px rgba(255, 220, 130, 0.75);
    opacity: 0;
    animation: sa-twinkle 2s ease-in-out infinite;
}
/* 4-point star variant: the classic kirakira shape */
.sa-dust i.st {
    border-radius: 0;
    background: linear-gradient(135deg, #fff6d8, #ffd76e);
    box-shadow: 0 0 6px 1px rgba(255, 225, 140, 0.85);
    clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
}
@keyframes sa-twinkle {
    0%, 100% { opacity: 0; transform: translateY(2px) scale(0.3); }
    50%      { opacity: 1; transform: translateY(-2px) scale(1); }
}

`;
        src = src.slice(0, start) + dust + src.slice(end);
        fs.writeFileSync(f, src);
        console.log("css dust rewrite done");
    }
}
