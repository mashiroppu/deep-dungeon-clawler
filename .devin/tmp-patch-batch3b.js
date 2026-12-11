// Part 2: blacksmith scroll preservation + transfer 1M cost + cheat menu
const fs = require('fs');

function editFile(path, fn) {
    const orig = fs.readFileSync(path, 'utf8');
    const crlf = (orig.match(/\r\n/g) || []).length > (orig.match(/(?<!\r)\n/g) || []).length;
    let text = orig.replace(/\r\n/g, '\n');
    const result = fn(text);
    if (result === text) throw new Error('no change in ' + path);
    fs.writeFileSync(path, crlf ? result.replace(/\n/g, '\r\n') : result);
    console.log('patched', path);
}
const must = (t, a, l) => { if (!t.includes(a)) throw new Error('anchor missing: ' + l); };

// ============ 1. equipment.js — blacksmith scroll preservation ============
editFile('assets/js/equipment.js', (e) => {
    const a = `    const render = () => {
        const items = rankableItems();
        defaultModalElement.innerHTML = \``;
    must(e, a, 'smith render');
    e = e.replace(a, `    const render = () => {
        const items = rankableItems();
        // Preserve the item-list scroll position across re-renders — forging
        // used to slam the user back to the top of a long inventory
        const _smithScroll = (defaultModalElement.querySelector(".smith-item-list") || {}).scrollTop || 0;
        defaultModalElement.innerHTML = \``);
    // restore right after the innerHTML template closes and before button binding.
    // bind section starts with the wallet/querySelector lines — safest anchor: smith-close binding
    const b = '        defaultModalElement.querySelector("#smith-close").onclick = () => {';
    must(e, b, 'smith close');
    e = e.replace(b, `        { const _sl = defaultModalElement.querySelector(".smith-item-list"); if (_sl) _sl.scrollTop = _smithScroll; }
        defaultModalElement.querySelector("#smith-close").onclick = () => {`);
    return e;
});

// ============ 2. transfer.js — 1M gold cost on send ============
editFile('assets/js/transfer.js', (t) => {
    // cost check right at the confirm-yes handler start
    const a = `            document.querySelector("#tr-send-yes").onclick = async function () {
                this.disabled = true;
                sfxConfirm.play();
                try {
                    const r = await transferSend(rec.id, it.obj);
                    if (r.ok) {
                        removeTransferredItem(it.src, it.idx);`;
    must(t, a, 'send yes');
    t = t.replace(a, `            document.querySelector("#tr-send-yes").onclick = async function () {
                this.disabled = true;
                // Sending costs 1,000,000 gold — checked before the network call,
                // deducted only on a successful transfer
                const TR_COST = 1000000;
                if ((player.gold || 0) < TR_COST) {
                    sfxDeny.play();
                    document.querySelector("#tr-send-msg2").textContent = t("tr.errGold");
                    this.disabled = false;
                    return;
                }
                sfxConfirm.play();
                try {
                    const r = await transferSend(rec.id, it.obj);
                    if (r.ok) {
                        player.gold -= TR_COST;
                        playerLoadStats();
                        saveData();
                        removeTransferredItem(it.src, it.idx);`);
    return e_or(t);
    function e_or(x) { return x; }
});

// ============ 3. i18n.js — new keys ============
editFile('assets/js/i18n.js', (s) => {
    const anchor = '"cb.goblinTimer":';
    const idx = s.indexOf(anchor);
    if (idx < 0) throw new Error('i18n anchor');
    const lineEnd = s.indexOf('\n', idx);
    const ins = `
    "tr.errGold": { en: "Not enough gold (sending costs 1,000,000).", ja: "ゴールドが足りません(送信コスト: 1,000,000)" },
    "menu.cheat": { en: "Run Cheats", ja: "チートの実行" },
    "cheat.title": { en: "Cheats", ja: "チート" },
    "cheat.addCrystals": { en: "+100 Crystals", ja: "クリスタル+100" },
    "cheat.crystalDone": { en: "Added 100 crystals.", ja: "クリスタルを100追加しました" },
    "cheat.exportTitle": { en: "Export equipment (JSON)", ja: "装備エクスポート(JSON)" },
    "cheat.exportBtn": { en: "Generate export JSON", ja: "エクスポートJSON生成" },
    "cheat.importTitle": { en: "Import equipment (JSON)", ja: "装備インポート(JSON)" },
    "cheat.importBtn": { en: "Import", ja: "インポート" },
    "cheat.importDone": { en: "Imported {n} item(s).", ja: "{n}個のアイテムをインポートしました" },
    "cheat.importErr": { en: "No valid items found in the JSON.", ja: "JSONに有効なアイテムがありません" },`;
    s = s.slice(0, lineEnd) + ins + s.slice(lineEnd);
    return s;
});

// ============ 4. main.js — cheat menu button + modal ============
editFile('assets/js/main.js', (m) => {
    // menu button after transfer button
    const a = '            <button id="transfer-btn">${t("menu.transfer")}<span id="tr-badge" class="tr-badge" style="visibility:hidden"></span></button>';
    must(m, a, 'transfer btn');
    m = m.replace(a, a + '\n            <button id="cheat-btn"><i class="fas fa-terminal"></i>${t("menu.cheat")}</button>');
    // bind after transferBtn binding lookup — anchor on the langBtn binding block start
    const b = '        let langBtn = document.querySelector(\'#lang-btn\');';
    must(m, b, 'langBtn lookup');
    m = m.replace(b, b + `
        let cheatBtn = document.querySelector('#cheat-btn');
        cheatBtn.onclick = function () {
            sfxOpen.play();
            menuModalElement.style.display = "none";
            menuModalElement.innerHTML = "";
            showCheatModal();
        };`);
    // showCheatModal implementation — insert before the menu open block
    const c = '        menuModalElement.style.display = "flex";';
    const cIdx = m.indexOf(c);
    if (cIdx < 0) throw new Error('menu open anchor');
    // find statement start (the containing function) — insert helper BEFORE the enclosing function's start.
    // simpler: insert right before first occurrence of the menu-open line
    const impl = `// Cheat panel: crystal injection + equipment JSON import/export.
// Uses the transfer validator so imported items get the same strict rebuild
// as network-received items — no malformed state enters the inventory.
const showCheatModal = () => {
    dungeon.status.exploring = false;
    let dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(50%)";
    defaultModalElement.style.display = "flex";
    defaultModalElement.innerHTML = \`
    <div class="content">
        <div class="content-head">
            <h3><i class="fas fa-terminal"></i> \${t("cheat.title")}</h3>
            <p id="close-cheat"><i class="fa fa-xmark"></i></p>
        </div>
        <button id="cheat-crystals">\${t("cheat.addCrystals")}</button>
        <p id="cheat-cry-msg"></p>
        <h4>\${t("cheat.exportTitle")}</h4>
        <button id="cheat-export">\${t("cheat.exportBtn")}</button>
        <textarea id="cheat-export-box" readonly rows="5" style="width:100%"></textarea>
        <h4>\${t("cheat.importTitle")}</h4>
        <textarea id="cheat-import-box" rows="5" style="width:100%"></textarea>
        <div class="button-container">
            <button id="cheat-import">\${t("cheat.importBtn")}</button>
        </div>
        <p id="cheat-import-msg"></p>
    </div>\`;
    document.querySelector("#close-cheat").onclick = () => {
        sfxDecline.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        dimDungeon.style.filter = "brightness(100%)";
        continueExploring();
    };
    document.querySelector("#cheat-crystals").onclick = () => {
        sfxConfirm.play();
        addCrystals(100);
        playerLoadStats();
        saveData();
        document.querySelector("#cheat-cry-msg").textContent = t("cheat.crystalDone");
    };
    document.querySelector("#cheat-export").onclick = () => {
        sfxOpen.play();
        const items = [];
        (player.inventory.equipment || []).forEach(s => { try { items.push(JSON.parse(s)); } catch (e) {} });
        (player.equipped || []).forEach(s => { try { items.push(typeof s === "string" ? JSON.parse(s) : s); } catch (e) {} });
        document.querySelector("#cheat-export-box").value = JSON.stringify({ version: 1, items: items });
    };
    document.querySelector("#cheat-import").onclick = () => {
        sfxConfirm.play();
        const msg = document.querySelector("#cheat-import-msg");
        let parsed;
        try { parsed = JSON.parse(document.querySelector("#cheat-import-box").value || "null"); } catch (e) { parsed = null; }
        const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.items) ? parsed.items : []);
        let n = 0;
        list.forEach(raw => {
            const item = normalizeImportedItem(raw);
            if (item) { player.inventory.equipment.push(JSON.stringify(item)); n++; }
        });
        if (n > 0) {
            playerLoadStats();
            saveData();
            msg.textContent = tParams("cheat.importDone", { n: n });
        } else {
            sfxDeny.play();
            msg.textContent = t("cheat.importErr");
        }
    };
};

`;
    m = m.slice(0, cIdx) + impl + m.slice(cIdx);
    return m;
});

console.log('PART 2 DONE');
