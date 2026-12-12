// Game state no longer lives in localStorage — cloudsave.js holds it in
// __gameSnapshot and the boot sequence calls hydratePlayer() after cloudLoad.
// At script-eval time there is deliberately no save to read.
let player = null;
const hydratePlayer = () => {
    try {
        const snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
        const p = JSON.parse(snap.playerData);
        // Corrupt/non-object save: leave player null so a fresh run starts;
        // the next save overwrites the bad cloud row.
        if (p && typeof p === "object" && !Array.isArray(p)) player = p;
    } catch (e) {}
    if (!player) return;
    // Migrate renamed passive
    if (player.skills) {
        player.skills = player.skills.map(s => s === "Aegis Renewal" ? "Blood Tithe" : s);
    }
    // Ensure newer currency/meta fields exist on old saves
    player.crystals = player.crystals || 0;
    delete player.crystalWard;
    // Migrate legacy warehouse storage into the warded stash (one-time amnesty)
    if (Array.isArray(player.storage) && player.storage.length) {
        player.wardedItems = (player.wardedItems || []).concat(player.storage);
        player.storage = [];
    }
    player.wardedItems = player.wardedItems || [];
    if (!Array.isArray(player.dungeonSlots)) player.dungeonSlots = [];
    // Normalize legacy numeric difficulty (0-9) to tier keys
    if (typeof player.difficulty === "number" || player.difficulty === 0) {
        player.difficulty = ["normal","hard","terror","abyss","inferno","eclipse","oblivion","genesis","apocalypse","omega"][player.difficulty] || "normal";
    }
    player.levelCapUpgrades = Number(player.levelCapUpgrades) || 0;
    player.playtime = Number(player.playtime) || 0;
    if (!player.salvage || typeof player.salvage !== "object") {
        player.salvage = { rarityMax: 0, keepAffixes: [], keepLvl: 0, sellAffixes: [] };
    }
};
// Level cap (balance.js: limits.levelCap); levelCapUpgrades is kept for save compatibility
const levelCap = () => (((typeof BAL !== "undefined" && BAL.limits) || {}).levelCap ?? 150);
let inventoryOpen = false;
let leveled = false;
// Salvage settings live in the dungeon header (always visible) — bind once at
// load instead of inside openInventory, which left the button dead until the
// first inventory open.
if (salvageCfgElement) salvageCfgElement.onclick = function () {
    sfxOpen.play();
    showSalvageModal();
};
if (openInventoryElement) openInventoryElement.onclick = function () { openInventory(); };
if (closeInventoryElement) closeInventoryElement.onclick = function () { closeInventory(); };
if (loadoutElement) loadoutElement.onclick = function () { showLoadoutModal(); };
if (tipsElement) tipsElement.onclick = function () { showTips(); };
const lvlupSelect = document.querySelector("#lvlupSelect");
const lvlupPanel = document.querySelector("#lvlupPanel");

// Click-rhythm tracker: while the user is mashing clicks, popup buttons ignore
// input. A click only counts if >= CLICK_GAP_MIN ms passed since the previous one.
let _prevClickAt = 0;
let _clickGap = Infinity;
document.addEventListener("click", () => {
    const n = performance.now();
    _clickGap = n - _prevClickAt;
    _prevClickAt = n;
}, true);
const CLICK_GAP_MIN = 300;
const clickGapOk = () => _clickGap >= CLICK_GAP_MIN;
// Level-up choices stay locked for 500ms after each screen renders,
// so clicks carried over from combat/level-up spam can't misfire.
let lvlupLockUntil = 0;
const lvlupClickOk = () => performance.now() >= lvlupLockUntil && clickGapOk();

const playerExpGain = () => {
    const prevAbilities = unlockedAbilities().map(a => a.id);
    const expGain = Math.round(enemy.rewards.exp * (1 + ((player.equippedStats && player.equippedStats.expFind) || 0) / 100));
    player.exp.expCurr += expGain;
    player.exp.expCurrLvl += expGain;

    while (player.exp.expCurr >= player.exp.expMax && player.lvl < levelCap()) {
        playerLvlUp();
    }
    // Auto-explore defers the pick batch: lvlGained keeps accumulating and
    // turning auto off (or the modal's Allocate button) opens one bulk popup
    if (leveled && !(typeof autoExplore !== "undefined" && autoExplore.on)) {
        lvlupPopup();
    }
    checkAbilityUnlocks(prevAbilities);

    playerLoadStats();
}

// Levels up the player
const playerLvlUp = () => {
    leveled = true;

    // Calculates the excess exp and the new exp required to level up (balance.js: expCurve)
    const _ec = ((typeof BAL !== "undefined" && BAL.expCurve) || {});
    let expMaxIncrease = Math.floor(((player.exp.expMax * (_ec.growth ?? 1.1)) + (_ec.flat ?? 100)) - player.exp.expMax);
    if (player.lvl >= levelCap()) {
        expMaxIncrease = _ec.incCap ?? 1000000;
    }
    let excessExp = player.exp.expCurr - player.exp.expMax;
    player.exp.expCurrLvl = excessExp;
    player.exp.expMaxLvl = expMaxIncrease;

    // Increase player level and maximum exp
    player.lvl++;
    player.exp.lvlGained++;
    player.exp.expMax += expMaxIncrease;

    // Increase player bonus stats per level (balance.js: lvlGain)
    const _lg = ((typeof BAL !== "undefined" && BAL.lvlGain) || {});
    player.bonusStats.hp += _lg.hp ?? 4;
    player.bonusStats.atk += _lg.atk ?? 2;
    player.bonusStats.def += _lg.def ?? 2;
    player.bonusStats.atkSpd += _lg.atkSpd ?? 0.15;
    player.bonusStats.critRate += _lg.critRate ?? 0.1;
    player.bonusStats.critDmg += _lg.critDmg ?? 0.25;
}

// Refresh the player stats
let _lastHeaderGold = null;
let _lastHeaderCrystals = null;
let _lastHeaderKey = null;
let _lastCombatExpPct = null;
const playerLoadStats = () => {
    showEquipment();
    showInventory();
    applyEquipmentStats();

    let rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    const hpMaxSafe = player.stats.hpMax > 0 ? player.stats.hpMax : 1;
    if (player.stats.hp > hpMaxSafe) {
        player.stats.hp = hpMaxSafe;
    }
    player.stats.hpPercent = Number((player.stats.hp / hpMaxSafe) * 100).toFixed(2).replace(rx, "$1");
    if ((player.bonusStats.thorns || 0) > 10) player.bonusStats.thorns = 10;
    player.exp.expPercent = Math.min(100, Math.max(0, Number((player.exp.expCurrLvl / player.exp.expMaxLvl) * 100))).toFixed(2).replace(rx, "$1");

    // Generate battle info for player if in combat
    if (player.inCombat || playerDead) {
        const playerCombatHpElement = document.querySelector('#player-hp-battle');
        const playerHpDamageElement = document.querySelector('#player-hp-dmg');
        const playerExpElement = document.querySelector('#player-exp-bar');
        const playerInfoElement = document.querySelector('#player-combat-info');
        const playerCombatHpTextElement = document.querySelector('#player-hp-text');
        // Combat DOM only exists after showCombatInfo renders the panel —
        // playerLoadStats can run before that (e.g. stale inCombat flag)
        if (playerCombatHpTextElement && playerCombatHpElement && playerHpDamageElement && playerExpElement && playerInfoElement) {
            playerCombatHpTextElement.innerHTML = `&nbsp${nFormatter(player.stats.hp)}/${nFormatter(player.stats.hpMax)} (${player.stats.hpPercent}%)`;
            setBarFill(playerCombatHpElement, player.stats.hpPercent);
            playerCombatHpElement.classList.toggle("low-hp", player.stats.hpPercent < 30);
            setBarFill(playerHpDamageElement, player.stats.hpPercent);
            setBarFill(playerExpElement, player.exp.expPercent);
            const infoDs = playerInfoElement.dataset || {};
            const infoKey = `${player.name}|${player.lvl}`;
            const prevExpPct = Number(infoDs.expPct);
            const nextExpPct = Number(player.exp.expPercent);
            if (infoDs.infoKey !== infoKey || infoDs.expPct !== String(player.exp.expPercent)) {
                playerInfoElement.innerHTML = `${player.name} Lv.${player.lvl} (<span class="exp-pct">${player.exp.expPercent}</span>%)`;
                if (infoDs.infoKey === infoKey && Number.isFinite(prevExpPct) && nextExpPct > prevExpPct) {
                    animateNumericText(playerInfoElement.querySelector(".exp-pct"), prevExpPct, nextExpPct,
                        v => v.toFixed(2).replace(rx, "$1"));
                }
                infoDs.infoKey = infoKey;
                infoDs.expPct = String(player.exp.expPercent);
            }
            if (_lastCombatExpPct !== null && nextExpPct > Number(_lastCombatExpPct)) {
                restartCssAnim(playerInfoElement, "num-pop");
                restartCssAnim(playerExpElement, "exp-gain-flash");
            }
            _lastCombatExpPct = player.exp.expPercent;
        }
        // Supporter card: keep HP/hate in sync with the party
        if (typeof supporterLoadStats === "function") supporterLoadStats();
    }

    // Header. Rebuild only when a displayed value changes; otherwise the
    // count/pop animations would be destroyed by the next combat tick.
    const headerKey = `${player.name}|${player.lvl}|${player.gold}|${player.crystals || 0}`;
    if (headerKey !== _lastHeaderKey) {
        document.querySelector("#player-name").innerHTML = `<i class="fas fa-user"></i><span class="pn-name">${player.name}</span><span class="pn-lv">Lv.${player.lvl}</span><i class="fas fa-coins"></i><span class="pn-gold">${nFormatter(player.gold)}</span><i class="fas fa-gem"></i><span class="pn-cry">${nFormatter(player.crystals || 0)}</span>`;
        const goldEl = document.querySelector("#player-name .pn-gold");
        const cryEl = document.querySelector("#player-name .pn-cry");
        if (_lastHeaderGold !== null && player.gold !== _lastHeaderGold) {
            restartCssAnim(goldEl, player.gold > _lastHeaderGold ? "currency-up" : "currency-down");
            animateNumericText(goldEl, _lastHeaderGold, player.gold, v => nFormatter(Math.round(v)));
        }
        if (_lastHeaderCrystals !== null && (player.crystals || 0) !== _lastHeaderCrystals) {
            restartCssAnim(cryEl, (player.crystals || 0) > _lastHeaderCrystals ? "currency-up" : "currency-down");
            animateNumericText(cryEl, _lastHeaderCrystals, player.crystals || 0, v => nFormatter(Math.round(v)));
        }
        _lastHeaderKey = headerKey;
    }
    _lastHeaderGold = player.gold;
    _lastHeaderCrystals = player.crystals || 0;

    // Player Stats
    playerHpElement.innerHTML = `${nFormatter(player.stats.hp)}/${nFormatter(player.stats.hpMax)}`;
    playerAtkElement.innerHTML = nFormatter(player.stats.atk);
    playerNatkElement.innerHTML = Math.min(200, (player.bonusStats.nAtk || 0) + ((player.equippedStats && player.equippedStats.normAtkPct) || 0) + ((player.equippedStats && player.equippedStats.secretAtk) || 0)).toFixed(2).replace(rx, "$1") + "%";
    playerDefElement.innerHTML = nFormatter(player.stats.def);
    playerAtkSpdElement.innerHTML = player.stats.atkSpd.toFixed(2).replace(rx, "$1");
    playerVampElement.innerHTML = (player.stats.vamp).toFixed(2).replace(rx, "$1") + "%";
    playerCrateElement.innerHTML = (player.stats.critRate).toFixed(2).replace(rx, "$1") + "%";
    playerCdmgElement.innerHTML = (player.stats.critDmg).toFixed(2).replace(rx, "$1") + "%";
    playerThornsElement.innerHTML = ((player.bonusStats.thorns || 0) + ((player.equippedStats && player.equippedStats.thorns) || 0)).toFixed(2).replace(rx, "$1") + "%";
    playerDodgeElement.innerHTML = (player.stats.dodge || 0).toFixed(2).replace(rx, "$1") + "%";

    // Player Bonus Stats
    document.querySelector("#bonus-stats").innerHTML = `
    <h4>${t("bonus.title")}</h4>
    <p>${statIcon("hp")}HP+${player.bonusStats.hp.toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-sword"></i>ATK+${player.bonusStats.atk.toFixed(2).replace(rx, "$1")}%</p>
    <p>${statIcon("natk")}N.ATK+${(player.bonusStats.nAtk || 0).toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-round-shield"></i>DEF+${player.bonusStats.def.toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-plain-dagger"></i>ATK.SPD+${player.bonusStats.atkSpd.toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-dripping-blade"></i>VAMP+${player.bonusStats.vamp.toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-lightning-bolt"></i>C.RATE+${player.bonusStats.critRate.toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-focused-lightning"></i>C.DMG+${player.bonusStats.critDmg.toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="ra ra-crown-of-thorns"></i>THORN+${(player.bonusStats.thorns || 0).toFixed(2).replace(rx, "$1")}%</p>
    <p><i class="fas fa-wind"></i>DODGE+${(player.bonusStats.dodge || 0).toFixed(2).replace(rx, "$1")}%</p>`;
}

// Lightweight in-combat HP bar refresh — for fast regen ticks that would
// otherwise trigger a full playerLoadStats() UI re-render 10x/second.
const refreshCombatHp = () => {
    if (!(player.inCombat || playerDead)) return;
    const rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    const hpMaxSafe = player.stats.hpMax > 0 ? player.stats.hpMax : 1;
    if (player.stats.hp > hpMaxSafe) player.stats.hp = hpMaxSafe;
    player.stats.hpPercent = Number((player.stats.hp / hpMaxSafe) * 100).toFixed(2).replace(rx, "$1");
    const hpText = document.querySelector('#player-hp-text');
    const hpBar = document.querySelector('#player-hp-battle');
    const hpDmg = document.querySelector('#player-hp-dmg');
    if (hpText) hpText.innerHTML = `&nbsp${nFormatter(player.stats.hp)}/${nFormatter(player.stats.hpMax)} (${player.stats.hpPercent}%)`;
    if (hpBar) {
        setBarFill(hpBar, player.stats.hpPercent);
        hpBar.classList.toggle("low-hp", player.stats.hpPercent < 30);
    }
    if (hpDmg) setBarFill(hpDmg, player.stats.hpPercent);
};

// Opens inventory
const openInventory = () => {
    sfxOpen.play();

    dungeon.status.exploring = false;
    inventoryOpen = true;
    let openInv = document.querySelector('#inventory');
    let dimDungeon = document.querySelector('#dungeon-main');
    openInv.style.display = "flex";
    dimDungeon.style.filter = "brightness(50%)";

    sellAllElement.onclick = function () {
        // Select mode: the same button sells only the marked items instead
        if (sellSelectMode) {
            const _sel = sellSelectedCount();
            if (!_sel.n) { sfxDeny.play(); return; }
            sfxOpen.play();
            openInv.style.filter = "brightness(50%)";
            defaultModalElement.style.display = "flex";
            defaultModalElement.innerHTML = `
            <div class="content">
                <p>${tParams("inv.sellSelQ", { n: _sel.n })}</p>
                <div class="button-container">
                    <button id="sell-confirm">${t("inv.sellSel")}</button>
                    <button id="sell-cancel">${t("common.cancel")}</button>
                </div>
            </div>`;
            document.querySelector('#sell-confirm').onclick = function () {
                sellSelected(sellSelectedUids);
                sellSelectedUids.clear();
                updateSellSelectedLabel();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                openInv.style.filter = "brightness(100%)";
                showInventory();
            };
            document.querySelector('#sell-cancel').onclick = function () {
                sfxDecline.play();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                openInv.style.filter = "brightness(100%)";
            };
            return;
        }
        sfxOpen.play();
        openInv.style.filter = "brightness(50%)";
        let rarity = sellRarityElement.value;

        defaultModalElement.style.display = "flex";
        if (rarity == "All") {
            defaultModalElement.innerHTML = `
            <div class="content">
                <p>${t("inv.sellAllQ")}</p>
                <div class="button-container">
                    <button id="sell-confirm">${t("inv.sellAll")}</button>
                    <button id="sell-cancel">${t("common.cancel")}</button>
                </div>
            </div>`;
        } else {
            defaultModalElement.innerHTML = `
            <div class="content">
                <p>${tParams("inv.sellRarityQ", { r: `<span class="${rarity}">${rarity}</span>` })}</p>
                <div class="button-container">
                    <button id="sell-confirm">${t("inv.sellAll")}</button>
                    <button id="sell-cancel">${t("common.cancel")}</button>
                </div>
            </div>`;
        }

        let confirm = document.querySelector('#sell-confirm');
        let cancel = document.querySelector('#sell-cancel');
        confirm.onclick = function () {
            sellAll(rarity);
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            openInv.style.filter = "brightness(100%)";
        };
        cancel.onclick = function () {
            sfxDecline.play();
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            openInv.style.filter = "brightness(100%)";
        };
    };
    sellRarityElement.onclick = function () {
        sfxOpen.play();
    };
    sellRarityElement.onchange = function () {
        let rarity = sellRarityElement.value;
        sellRarityElement.className = rarity;
    };
    if (tagFilterElement) tagFilterElement.onchange = function () {
        showInventory();
    };
    if (rarityFilterElement) rarityFilterElement.onchange = function () {
        rarityFilterElement.className = rarityFilterElement.value;
        showInventory();
    };
    // Multi-select sell: toggle marks the mode; item clicks then collect uids
    if (sellSelectModeElement) sellSelectModeElement.onclick = function () {
        sfxOpen.play();
        sellSelectMode = !sellSelectMode;
        if (!sellSelectMode) sellSelectedUids.clear();
        // Static label + gold "on" state: no reflow, and the rarity filter is
        // disabled (it's ignored while in select mode) so it doesn't look live
        sellSelectModeElement.classList.toggle("on", sellSelectMode);
        sellRarityElement.disabled = sellSelectMode;
        sellRarityElement.style.visibility = sellSelectMode ? "hidden" : "";
        if (tagFilterElement) tagFilterElement.style.visibility = sellSelectMode ? "hidden" : "";
        if (rarityFilterElement) rarityFilterElement.style.visibility = sellSelectMode ? "hidden" : "";
        updateSellSelectedLabel();
        showInventory();
    };
    if (equipBestElement) equipBestElement.onclick = function () {
        equipBest();
        updateSellSelectedLabel();
    };
    // Select mode persists across close/reopen — restore dependent states
    sellRarityElement.disabled = sellSelectMode;
    sellRarityElement.style.visibility = sellSelectMode ? "hidden" : "";
    if (tagFilterElement) tagFilterElement.style.visibility = sellSelectMode ? "hidden" : "";
    if (rarityFilterElement) rarityFilterElement.style.visibility = sellSelectMode ? "hidden" : "";
    if (sellSelectModeElement) sellSelectModeElement.classList.toggle("on", sellSelectMode);
    updateSellSelectedLabel();
    // The modal was hidden during prior playerLoadStats() calls, so its
    // lists are stale — render them now that it is open.
    showInventory();
    showEquipment();
}

// Closes inventory
const closeInventory = () => {
    sfxDecline.play();

    let openInv = document.querySelector('#inventory');
    let dimDungeon = document.querySelector('#dungeon-main');
    openInv.style.display = "none";
    dimDungeon.style.filter = "brightness(100%)";
    inventoryOpen = false;
    if (!dungeon.status.paused) {
        dungeon.status.exploring = true;
    }
}

// Continue exploring if inventory is not open and the game is not paused
const continueExploring = () => {
    if (!inventoryOpen && !dungeon.status.paused) {
        dungeon.status.exploring = true;
    }
}

// Shows the level up popup
const lvlupPopup = () => {
    sfxLvlUp.play();
    addCombatLog(tParams("cb.levelUp", { from: player.lvl - player.exp.lvlGained, to: player.lvl }));

    // Recover % extra hp on level up (balance.js: levelUp.healPct)
    const _lu = ((typeof BAL !== "undefined" && BAL.levelUp) || {});
    const _pk = _lu.picks || {};
    const _lvHeal = Math.round((player.stats.hpMax * (_lu.healPct ?? 20)) / 100);
    player.stats.hp += _lvHeal;
    if (typeof lifelinkShare === "function") lifelinkShare(_lvHeal);
    playerLoadStats();

    // Show popup choices
    lvlupPanel.style.display = "flex";
    combatPanel.style.filter = "brightness(50%)";
    const percentages = {
        "hp": _pk.hp ?? 10,
        "atk": _pk.atk ?? 8,
        "def": player.skills.includes("Iron Will") ? (_lu.defIronWill ?? 10) : (_pk.def ?? 8),
        "atkSpd": _pk.atkSpd ?? 3,
        "vamp": _pk.vamp ?? 0.5,
        "critDmg": _pk.critDmg ?? 6,
        "thorns": _pk.thorns ?? 0.1,
        "nAtk": _pk.nAtk ?? 4,
    };
    lvlRerollCount = 0;
    generateLvlStats(percentages);
}

// Level-up reroll cost escalates +rerollBase G per reroll within a level-up session
let lvlRerollCount = 0;
const lvlRerollCost = () => (((typeof BAL !== "undefined" && BAL.levelUp) || {}).rerollBase ?? 100) * (lvlRerollCount + 1);

// Generates random stats for level up popup
const generateLvlStats = (percentages) => {
    lvlupLockUntil = performance.now() + 500;
    let selectedStats = [];
    let stats = ["hp", "atk", "def", "atkSpd", "vamp", "critDmg", "thorns"];
    while (selectedStats.length < 3) {
        let randomIndex = Math.floor(Math.random() * stats.length);
        if (!selectedStats.includes(stats[randomIndex])) {
            selectedStats.push(stats[randomIndex]);
        }
    }
    // N.ATK is an uncommon level-up option (~nAtkChance to appear, hidden once capped)
    const _lu = ((typeof BAL !== "undefined" && BAL.levelUp) || {});
    if (Math.random() < (_lu.nAtkChance ?? 0.2) && (player.bonusStats.nAtk || 0) < (_lu.nAtkCap ?? 200)) {
        selectedStats[Math.floor(Math.random() * selectedStats.length)] = "nAtk";
    }

    const loadLvlHeader = () => {
        lvlupSelect.innerHTML = `
            <h1>${t("lvl.title")}</h1>
            <div class="content-head">
                <h4>${t("lvl.remaining")} ${player.exp.lvlGained}</h4>
                <button id="lvlReroll">${tParams("lvl.reroll", { c: nFormatter(lvlRerollCost()) })}</button>
            </div>
        `;
    }
    loadLvlHeader();

    const lvlReroll = document.querySelector("#lvlReroll");
    lvlReroll.addEventListener("click", function () {
        if (!lvlupClickOk()) return;
        const cost = lvlRerollCost();
        if (player.gold < cost) { sfxDeny.play(); return; }
        player.gold -= cost;
        lvlRerollCount++;
        sfxSell.play();
        playerLoadStats();
        saveData();
        generateLvlStats(percentages);
    });

    try {
        for (let i = 0; i < selectedStats.length; i++) {
            let button = document.createElement("button");
            button.id = "lvlSlot" + i;

            let h3 = document.createElement("h3");
            h3.innerHTML = selectedStats[i].replace(/([A-Z])/g, ".$1").replace(/crit/g, "c").toUpperCase() + " UP";
            button.appendChild(h3);

            let p = document.createElement("p");
            const statName = selectedStats[i].replace(/([A-Z])/g, ".$1").replace(/crit/g, "c").toUpperCase();
            p.innerHTML = tParams("lvl.statup", { s: statName, p: percentages[selectedStats[i]] });
            button.appendChild(p);

            // Increase the selected stat for player
            button.addEventListener("click", function () {
                if (!lvlupClickOk()) return;
                sfxItem.play();
                player.bonusStats[selectedStats[i]] = (player.bonusStats[selectedStats[i]] || 0) + percentages[selectedStats[i]];
                if (selectedStats[i] === "thorns") {
                    player.bonusStats.thorns = Math.min((_lu.thornsCap ?? 10), player.bonusStats.thorns);
                }
                if (selectedStats[i] === "nAtk") {
                    player.bonusStats.nAtk = Math.min((_lu.nAtkCap ?? 200), player.bonusStats.nAtk);
                }

                if (player.exp.lvlGained > 1) {
                    player.exp.lvlGained--;
                    generateLvlStats(percentages);
                } else {
                    player.exp.lvlGained = 0;
                    lvlupPanel.style.display = "none";
                    combatPanel.style.filter = "brightness(100%)";
                    leveled = false;
                }

                playerLoadStats();
                saveData();
            });

            lvlupSelect.appendChild(button);
        }
    } catch (err) { }
}