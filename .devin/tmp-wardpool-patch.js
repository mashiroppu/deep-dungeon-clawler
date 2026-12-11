const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));

// ---- 1. main.js: warded stash no longer auto-returns — it is a shared pool ----
let m = rd("assets/js/main.js");
const mrOld = `    // Crystal Ward: warded gear returns to the inventory at the start of the next run
    player.inventory.equipment = (player.wardedItems || []).splice(0);
    applyEquipmentStats();`;
const mrNew = `    // Crystal Ward: the stash is a shared pool across all dungeon slots —
    // gear stays banked until manually withdrawn from the inventory modal.
    applyEquipmentStats();`;
if (!m.includes(mrOld)) { console.error("FAIL progressReset block"); process.exit(1); }
m = m.replace(mrOld, mrNew);
wr("assets/js/main.js", m);
console.log("main.js ok");

// ---- 2. index.html: stash section inside the inventory modal ----
let h = rd("index.html");
const hOld = `                <div class="inventorySlots" id="playerInventory"></div>`;
const hNew = `                <div class="inventorySlots" id="playerInventory"></div>
                <div id="ward-stash-wrap" style="display:none">
                    <h4 class="ward-stash-head"><span data-i18n="inv.wardStash">Ward Stash</span> <span id="ward-stash-count"></span></h4>
                    <p class="ward-stash-hint" data-i18n="inv.wardStashHint">Click an item to withdraw it into this run</p>
                    <div class="inventorySlots" id="wardStash"></div>
                </div>`;
if (!h.includes(hOld)) { console.error("FAIL index anchor"); process.exit(1); }
h = h.replace(hOld, hNew);
wr("index.html", h);
console.log("index.html ok");

// ---- 3. equipment.js: showWardStash renderer + wire into showInventory ----
let e = rd("assets/js/equipment.js");

// renderer placed just before showInventory
const siOld = "const showInventory = () => {";
const siNew = `// Ward stash pool: account-shared bank of warded gear. Clicking an entry
// withdraws it into the CURRENT run's inventory (one-way — re-warding at the
// smith is how gear becomes death-proof again).
const showWardStash = () => {
    const wrap = document.getElementById("ward-stash-wrap");
    if (!wrap) return;
    const list = document.getElementById("wardStash");
    const stash = (player.wardedItems || [])
        .map((s, idx) => { try { return { s, idx, item: JSON.parse(s) }; } catch (e) { return null; } })
        .filter(x => x && x.item && typeof x.item === "object");
    wrap.style.display = stash.length ? "" : "none";
    if (!stash.length) return;
    const cnt = document.getElementById("ward-stash-count");
    if (cnt) cnt.textContent = "(" + stash.length + ")";
    list.innerHTML = "";
    for (const { idx, item } of stash) {
        const itemDiv = document.createElement("div");
        const icon = itemIcon(item);
        itemDiv.className = "items ward-stash-item";
        itemDiv.innerHTML = \`<p class="\${item.rarity}">\${icon}\${itemHasSuperAffix(item) ? \`<span class="sa-namehost">\${itemName(item)}\${saDustHtml(7, 0.6)}</span>\` : itemName(item)}\</p>\`;
        itemDiv.addEventListener("click", function () {
            sfxConfirm.play();
            player.wardedItems.splice(idx, 1);
            player.inventory.equipment.push(JSON.stringify(item));
            saveData();
            showInventory();
        });
        list.appendChild(itemDiv);
    }
};

const showInventory = () => {`;
if (!e.includes(siOld)) { console.error("FAIL showInventory decl"); process.exit(1); }
e = e.replace(siOld, siNew);

// render the stash whenever the inventory renders — end of showInventory,
// right before its closing brace (the for-loop end + final brace pattern)
const tailOld = `        // Add the itemDiv to the inventory container
        playerInventoryList.appendChild(itemDiv);
    }
}`;
const tailNew = `        // Add the itemDiv to the inventory container
        playerInventoryList.appendChild(itemDiv);
    }
    showWardStash();
}`;
if (!e.includes(tailOld)) { console.error("FAIL showInventory tail"); process.exit(1); }
e = e.replace(tailOld, tailNew);
wr("assets/js/equipment.js", e);
console.log("equipment.js ok");

// ---- 4. i18n ----
let i = rd("assets/js/i18n.js");
const iOld = '    "inv.title":';
if (!i.includes(iOld)) { console.error("FAIL i18n anchor"); process.exit(1); }
i = i.replace(iOld, `    "inv.wardStash":       { en: "Ward Stash", ja: "ワード保管庫" },
    "inv.wardStashHint":   { en: "Shared across all runs — click an item to withdraw it into this run", ja: "全スロット共有 — クリックでこのランのインベントリに引き出す" },
` + iOld);
wr("assets/js/i18n.js", i);
console.log("i18n.js ok");

// ---- 5. css ----
let c = rd("assets/css/style.css");
c += `
.ward-stash-head { margin: 0.6rem 0 0.1rem; font-size: 0.85rem; color: #6ec6ff; }
.ward-stash-hint { margin: 0 0 0.25rem; font-size: 0.7rem; color: #8a8a8a; }
.ward-stash-item { cursor: pointer; opacity: 0.9; }
.ward-stash-item:hover { opacity: 1; filter: brightness(1.2); }
`;
wr("assets/css/style.css", c);
console.log("style.css ok");
