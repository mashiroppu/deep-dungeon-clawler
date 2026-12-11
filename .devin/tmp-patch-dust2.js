// Dust v2: more particles, jittered-grid even spread (no clumps), name-width dust.
const fs = require("fs");
let src = fs.readFileSync("assets/js/equipment.js", "utf8");

// 1. generator rewrite: stratified grid placement + scale param
const oldGen = `const saDustHtml = (n) => {
    let p = "";
    for (let i = 0; i < n; i++) {
        const star = Math.random() < 0.35;
        const x = (Math.random() * 94 + 3).toFixed(1);
        const y = (Math.random() * 86 + 7).toFixed(1);
        const s = star ? (Math.random() * 4 + 6).toFixed(1) : (Math.random() * 2 + 2).toFixed(1);
        const dl = (-(Math.random() * 2.6)).toFixed(2);
        const du = (Math.random() * 1.6 + 1.6).toFixed(2);
        p += \`<i class="\${star ? "st" : ""}" style="left:\${x}%;top:\${y}%;width:\${s}px;height:\${s}px;animation-delay:\${dl}s;animation-duration:\${du}s"></i>\`;
    }
    return \`<span class="sa-dust" aria-hidden="true">\${p}</span>\`;
};`;
if (!src.includes(oldGen)) { console.error("MISS gen"); process.exit(1); }
const newGen = `const saDustHtml = (n, scale = 1) => {
    // Jittered-grid placement: one particle per cell of a roughly square grid,
    // so coverage spreads across the whole panel instead of clumping by chance.
    const cols = Math.max(2, Math.round(Math.sqrt(n * 1.7)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
    // shuffle so unused cells (rows*cols > n) are random
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    let p = "";
    for (let i = 0; i < n; i++) {
        const [c, r] = cells[i % cells.length];
        const star = Math.random() < 0.35;
        const x = ((c + 0.15 + Math.random() * 0.7) * 100 / cols).toFixed(1);
        const y = ((r + 0.15 + Math.random() * 0.7) * 100 / rows).toFixed(1);
        const s = (star ? (Math.random() * 4 + 6) : (Math.random() * 2 + 2)) * scale;
        const dl = (-(Math.random() * 2.6)).toFixed(2);
        const du = (Math.random() * 1.6 + 1.6).toFixed(2);
        p += \`<i class="\${star ? "st" : ""}" style="left:\${x}%;top:\${y}%;width:\${s.toFixed(1)}px;height:\${s.toFixed(1)}px;animation-delay:\${dl}s;animation-duration:\${du}s"></i>\`;
    }
    return \`<span class="sa-dust" aria-hidden="true">\${p}</span>\`;
};`;
src = src.split(oldGen).join(newGen);

// 2. density up: drop panel 12->20, detail modal 14->24, equipped slots 5->8, rows 6->(handled below)
const ups = [
    ["saDustHtml(12)", "saDustHtml(20)"],
    ["saDustHtml(14)", "saDustHtml(24)"],
    ["saDustHtml(5)", "saDustHtml(8)"],
];
for (const [o, n] of ups) {
    if (!src.includes(o)) { console.error("MISS up " + o); process.exit(1); }
    src = src.split(o).join(n);
}

// 3. inventory rows: wrap the NAME in an inline-block host so the dust covers
// only the text width, not the full row. Dust shrinks to fit the line height.
const rowOld = '        itemDiv.innerHTML = `<p class="${item.rarity}">${icon}${itemName(item)}';
if (!src.includes(rowOld)) { console.error("MISS row"); process.exit(1); }
src = src.split(rowOld).join('        itemDiv.innerHTML = `<p class="${item.rarity}">${icon}${itemHasSuperAffix(item) ? `<span class="sa-namehost">${itemName(item)}${saDustHtml(7, 0.6)}</span>` : itemName(item)}');

// rows no longer need the panel-style host class or the row-wide dust
const rowDust = '${tagBadgesHtml(item)}</p>${isNewDrop ? `<span class="new-badge"><span>NEW</span></span>` : ""}${itemHasSuperAffix(item) ? saDustHtml(6) : ""}`;';
if (!src.includes(rowDust)) { console.error("MISS rowdust"); process.exit(1); }
src = src.split(rowDust).join('${tagBadgesHtml(item)}</p>${isNewDrop ? `<span class="new-badge"><span>NEW</span></span>` : ""}`;');

// row-level sa-frame class is pointless now that dust lives in the name host
const rowHost = '        if (itemHasSuperAffix(item)) itemDiv.classList.add("sa-frame");\n        if (sellSelectMode';
if (!src.includes(rowHost)) { console.error("MISS rowhost"); process.exit(1); }
src = src.split(rowHost).join('        if (sellSelectMode');

fs.writeFileSync("assets/js/equipment.js", src);
console.log("equipment.js dust v2 done");

// 4. css: name host style
let css = fs.readFileSync("assets/css/style.css", "utf8");
const anchor = ".sa-frame { position: relative; }";
if (!css.includes(anchor)) { console.error("MISS css anchor"); process.exit(1); }
css = css.split(anchor).join(anchor + "\n/* name-scoped dust host: sparkle hugs the item text, not the row */\n.sa-namehost { position: relative; display: inline-block; }");
fs.writeFileSync("assets/css/style.css", css);
console.log("css namehost added");
