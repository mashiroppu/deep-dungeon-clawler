// Display settings (brightness)
let settings = { brightness: 100 };
try { settings = JSON.parse(localStorage.getItem("settingsData")) || settings; } catch (e) {}
const applyBrightness = () => {
    document.body.style.filter = settings.brightness === 100 ? "" : `brightness(${settings.brightness / 100})`;
};
const saveSettings = () => localStorage.setItem("settingsData", JSON.stringify(settings));
applyBrightness();

window.addEventListener("load", function () {
    if (player && typeof enforceEquipRules === "function") enforceEquipRules();
    if (player === null) {
        runLoad("character-creation", "flex");
    } else {
        let target = document.querySelector("#title-screen");
        target.style.display = "flex";
    }
    applyStaticI18n();

    // Title Screen Validation
    document.querySelector("#title-screen").addEventListener("click", function () {
        let player = null;
        try { player = JSON.parse(localStorage.getItem("playerData")); } catch (e) {}
        if (player && player.allocated) {
            enterDungeon();
        } else if (player) {
            allocationPopup();
        }
    });

    // Prevent double-click zooming on mobile devices
    document.ondblclick = function (e) {
        e.preventDefault();
    }

    // Submit Name
    document.querySelector("#name-submit").addEventListener("submit", function (e) {
        e.preventDefault();
        let playerName = document.querySelector("#name-input").value;

        var format = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
        if (format.test(playerName)) {
            document.querySelector("#alert").innerHTML = t("name.err.special");
        } else {
            if (playerName.length < 3) {
                document.querySelector("#alert").innerHTML = t("name.err.short");
            } else if (!isValidNameWidth(playerName)) {
                document.querySelector("#alert").innerHTML = tParams("name.err.long", { w: NAME_MAX_WIDTH });
            } else {
                player = {
                    name: playerName,
                    lvl: 1,
                    stats: {
                        hp: null,
                        hpMax: null,
                        atk: null,
                        def: null,
                        pen: null,
                        atkSpd: null,
                        vamp: null,
                        critRate: null,
                        critDmg: null,
                        dodge: null,
                        acc: null
                    },
                    baseStats: {
                        hp: 500,
                        atk: 100,
                        def: 50,
                        pen: 0,
                        atkSpd: 0.6,
                        vamp: 0,
                        critRate: 0,
                        critDmg: 50,
                        dodge: 0,
                        acc: 0
                    },
                    equippedStats: {
                        hp: 0,
                        atk: 0,
                        def: 0,
                        pen: 0,
                        atkSpd: 0,
                        vamp: 0,
                        critRate: 0,
                        critDmg: 0,
                        hpPct: 0,
                        atkPct: 0,
                        defPct: 0,
                        penPct: 0,
                        dodge: 0,
                        acc: 0,
                    },
                    bonusStats: {
                        hp: 0,
                        atk: 0,
                        def: 0,
                        atkSpd: 0,
                        vamp: 0,
                        critRate: 0,
                        critDmg: 0,
                        nAtk: 0,
                        dodge: 0,
                        acc: 0
                    },
                    exp: {
                        expCurr: 0,
                        expMax: 100,
                        expCurrLvl: 0,
                        expMaxLvl: 100,
                        lvlGained: 0
                    },
                    inventory: {
                        consumables: [],
                        equipment: []
                    },
                    wardedItems: [],
                    equipped: [],
                    gold: 0,
                    crystals: 0,
                    playtime: 0,
                    kills: 0,
                    deaths: 0,
                    skills: [],
                    ngPlus: 0,
                    inCombat: false,
                    abilityRanks: {}
                };
                calculateStats();
                player.stats.hp = player.stats.hpMax;
                saveData();
                document.querySelector("#character-creation").style.display = "none";
                runLoad("title-screen", "flex");
            }
        }
    });

    // Unequip all items
    document.querySelector("#unequip-all").addEventListener("click", function () {
        sfxOpen.play();

        dungeon.status.exploring = false;
        let dimTarget = document.querySelector('#inventory');
        dimTarget.style.filter = "brightness(50%)";
        defaultModalElement.style.display = "flex";
        defaultModalElement.innerHTML = `
        <div class="content">
            <p>Unequip all your items?</p>
            <div class="button-container">
                <button id="unequip-confirm">Unequip</button>
                <button id="unequip-cancel">Cancel</button>
            </div>
        </div>`;
        let confirm = document.querySelector('#unequip-confirm');
        let cancel = document.querySelector('#unequip-cancel');
        confirm.onclick = function () {
            sfxUnequip.play();
            unequipAll();
            continueExploring();
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            dimTarget.style.filter = "brightness(100%)";
        };
        cancel.onclick = function () {
            sfxDecline.play();
            continueExploring();
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            dimTarget.style.filter = "brightness(100%)";
        };
    });

    let openMenuModal = null;
    document.querySelector("#menu-btn").addEventListener("click", openMenuModal = function () {
        closeInventory();

        dungeon.status.exploring = false;
        let dimDungeon = document.querySelector('#dungeon-main');
        dimDungeon.style.filter = "brightness(50%)";
        menuModalElement.style.display = "flex";

        // Menu tab
        menuModalElement.innerHTML = `
        <div class="content">
            <div class="content-head">
                <h3>${t("menu.title")}</h3>
                <p id="close-menu"><i class="fa fa-xmark"></i></p>
            </div>
            <button id="player-menu"><i class="fas fa-user"></i>${player.name}</button>
            <button id="stats">${t("menu.run")}</button>
            <button id="volume-btn">${t("menu.settings")}</button>
            <button id="export-import">${t("menu.ei")}</button>
            <button id="cloud-btn">${t("menu.cloud")}</button>
            <button id="lang-btn">${t("menu.lang")}: ${LANG === "ja" ? "日本語" : "English"}</button>
            <button id="quit-run">${t("menu.quit")}</button>
        </div>`;

        let close = document.querySelector('#close-menu');
        let playerMenu = document.querySelector('#player-menu');
        let runMenu = document.querySelector('#stats');
        let quitRun = document.querySelector('#quit-run');
        let exportImport = document.querySelector('#export-import');
        let cloudBtn = document.querySelector('#cloud-btn');
        let volumeSettings = document.querySelector('#volume-btn');
        let langBtn = document.querySelector('#lang-btn');

        // Language toggle: switch EN/JA and re-render everything
        langBtn.onclick = function () {
            sfxOpen.play();
            setLang(LANG === "ja" ? "en" : "ja");
            applyStaticI18n();
            playerLoadStats();
            menuModalElement.style.display = "none";
            menuModalElement.innerHTML = "";
            openMenuModal();
        };

        // Player profile click function
        playerMenu.onclick = function () {
            sfxOpen.play();
            let playTime = new Date(player.playtime * 1000).toISOString().slice(11, 19);
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            defaultModalElement.innerHTML = `
            <div class="content" id="profile-tab">
                <div class="content-head">
                    <h3>${t("profile.title")}</h3>
                    <p id="profile-close"><i class="fa fa-xmark"></i></p>
                </div>
                <p>${player.name} Lv.${player.lvl}</p>
                <p>${t("profile.kills")} ${nFormatter(player.kills)}</p>
                <p>${t("profile.deaths")} ${nFormatter(player.deaths)}</p>
                <p>${t("profile.playtime")} ${playTime}</p>
                <button id="rename-btn">${t("profile.rename")}</button>
            </div>`;
            let profileTab = document.querySelector('#profile-tab');
            profileTab.style.width = "15rem";
            let profileClose = document.querySelector('#profile-close');
            profileClose.onclick = function () {
                sfxDecline.play();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                menuModalElement.style.display = "flex";
            };
            document.querySelector('#rename-btn').onclick = function () {
                sfxOpen.play();
                defaultModalElement.innerHTML = `
                <div class="content" id="rename-tab">
                    <div class="content-head">
                        <h3>${t("rename.title")}</h3>
                        <p id="rename-close"><i class="fa fa-xmark"></i></p>
                    </div>
                    <input type="text" id="rename-input" value="${player.name}" autocomplete="off">
                    <p id="rename-alert"></p>
                    <button id="rename-confirm">${t("common.confirm")}</button>
                </div>`;
                document.querySelector('#rename-close').onclick = function () {
                    sfxDecline.play();
                    playerMenu.onclick();
                };
                document.querySelector('#rename-confirm').onclick = function () {
                    let newName = document.querySelector("#rename-input").value.trim();
                    let alertEl = document.querySelector("#rename-alert");
                    var format = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
                    if (format.test(newName)) {
                        alertEl.innerHTML = t("name.err.special");
                    } else if (newName.length < 3) {
                        alertEl.innerHTML = t("name.err.short");
                    } else if (!isValidNameWidth(newName)) {
                        alertEl.innerHTML = tParams("name.err.long", { w: NAME_MAX_WIDTH });
                    } else {
                        sfxConfirm.play();
                        player.name = newName;
                        saveData();
                        playerLoadStats();
                        menuModalElement.style.display = "flex";
                        defaultModalElement.style.display = "none";
                        defaultModalElement.innerHTML = "";
                    }
                };
            };
        };

        // Dungeon run click function
        runMenu.onclick = function () {
            sfxOpen.play();
            let runTime = new Date(dungeon.statistics.runtime * 1000).toISOString().slice(11, 19);
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            defaultModalElement.innerHTML = `
            <div class="content" id="run-tab">
                <div class="content-head">
                    <h3>${t("run.title")}</h3>
                    <p id="run-close"><i class="fa fa-xmark"></i></p>
                </div>
                <p>${player.name} Lv.${player.lvl} [${(CLASSES[player.cls] || CLASSES.warrior).name}]</p>
                <p>${t("run.replay")} ${dungeon.replayFloor > 0 ? `${t("dgn.floor")} ${dungeon.replayFloor}` : t("run.replayOff")}</p>
                <p>${t("run.levelCap")} ${levelCap()}</p>
                <p>${t("run.blessing")}${player.blessing}</p>
                <p>${t("run.curse")} ${Math.round((dungeon.settings.enemyScaling - 1) * 10)}</p>
                <p>${t("run.kills")} ${nFormatter(dungeon.statistics.kills)}</p>
                <p>${t("run.runtime")} ${runTime}</p>
            </div>`;
            let runTab = document.querySelector('#run-tab');
            runTab.style.width = "15rem";
            let runClose = document.querySelector('#run-close');
            runClose.onclick = function () {
                sfxDecline.play();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                menuModalElement.style.display = "flex";
            };
        };

        // Quit the current run
        quitRun.onclick = function () {
            sfxOpen.play();
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            defaultModalElement.innerHTML = `
            <div class="content">
                <p>${t("quit.msg")}</p>
                <div class="button-container">
                    <button id="quit-run">${t("quit.abandon")}</button>
                    <button id="cancel-quit">${t("common.cancel")}</button>
                </div>
            </div>`;
            let quit = document.querySelector('#quit-run');
            let cancel = document.querySelector('#cancel-quit');
            quit.onclick = function () {
                sfxConfirm.play();
                // Clear out everything, send the player back to meny and clear progress.
                bgmDungeon.stop();
                let dimDungeon = document.querySelector('#dungeon-main');
                dimDungeon.style.filter = "brightness(100%)";
                dimDungeon.style.display = "none";
                menuModalElement.style.display = "none";
                menuModalElement.innerHTML = "";
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                runLoad("title-screen", "flex");
                clearInterval(dungeonTimer);
                clearInterval(playTimer);
                // Quitting ends the run like death does — stash warded gear first
                stashWardedItems();
                progressReset();
            };
            cancel.onclick = function () {
                sfxDecline.play();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                menuModalElement.style.display = "flex";
            };
        };

        // Opens the volume settings
        volumeSettings.onclick = function () {
            sfxOpen.play();

            let master = volume.master * 100;
            let bgm = (volume.bgm * 100) * 2;
            let sfx = volume.sfx * 100;
            let bright = settings.brightness;
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            defaultModalElement.innerHTML = `
            <div class="content" id="volume-tab">
                <div class="content-head">
                    <h3>${t("set.title")}</h3>
                    <p id="volume-close"><i class="fa fa-xmark"></i></p>
                </div>
                <label id="master-label" for="master-volume">${t("vol.master")} (${master}%)</label>
                <input type="range" id="master-volume" min="0" max="100" value="${master}">
                <label id="bgm-label" for="bgm-volume">${t("vol.bgm")} (${bgm}%)</label>
                <input type="range" id="bgm-volume" min="0" max="100" value="${bgm}">
                <label id="sfx-label" for="sfx-volume">${t("vol.sfx")} (${sfx}%)</label>
                <input type="range" id="sfx-volume" min="0" max="100" value="${sfx}">
                <label id="bright-label" for="bright-slider">${t("set.brightness")} (${bright}%)</label>
                <input type="range" id="bright-slider" min="50" max="150" value="${bright}">
                <button id="apply-volume">${t("vol.apply")}</button>
            </div>`;
            let masterVol = document.querySelector('#master-volume');
            let bgmVol = document.querySelector('#bgm-volume');
            let sfxVol = document.querySelector('#sfx-volume');
            let brightSlider = document.querySelector('#bright-slider');
            let applyVol = document.querySelector('#apply-volume');
            let volumeTab = document.querySelector('#volume-tab');
            volumeTab.style.width = "15rem";
            let volumeClose = document.querySelector('#volume-close');
            volumeClose.onclick = function () {
                sfxDecline.play();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                menuModalElement.style.display = "flex";
            };

            // Volume Control
            masterVol.oninput = function () {
                master = this.value;
                document.querySelector('#master-label').innerHTML = `Master (${master}%)`;
            };

            bgmVol.oninput = function () {
                bgm = this.value;
                document.querySelector('#bgm-label').innerHTML = `BGM (${bgm}%)`;
            };

            sfxVol.oninput = function () {
                sfx = this.value;
                document.querySelector('#sfx-label').innerHTML = `SFX (${sfx}%)`;
            };

            brightSlider.oninput = function () {
                bright = this.value;
                document.querySelector('#bright-label').innerHTML = `${t("set.brightness")} (${bright}%)`;
            };

            applyVol.onclick = function () {
                volume.master = master / 100;
                volume.bgm = (bgm / 100) / 2;
                volume.sfx = sfx / 100;
                settings.brightness = Number(bright);
                applyBrightness();
                saveSettings();
                bgmDungeon.stop();
                setVolume();
                bgmDungeon.play();
                saveData();
            };
        };

        // Export/Import Save Data
        exportImport.onclick = function () {
            sfxOpen.play();
            let exportedData = exportData();
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            defaultModalElement.innerHTML = `
            <div class="content" id="ei-tab">
                <div class="content-head">
                    <h3>${t("ei.title")}</h3>
                    <p id="ei-close"><i class="fa fa-xmark"></i></p>
                </div>
                <h4>${t("ei.export")}</h4>
                <input type="text" id="export-input" autocomplete="off" value="${exportedData}" readonly>
                <button id="copy-export">${t("common.copy")}</button>
                <h4>${t("ei.import")}</h4>
                <input type="text" id="import-input" autocomplete="off">
                <button id="data-import">${t("ei.doImport")}</button>
                <h4>${t("ei.itemTitle")}</h4>
                <input type="text" id="item-import-input" autocomplete="off">
                <button id="item-import">${t("ei.doItemImport")}</button>
                <label class="ei-noreturn"><input type="checkbox" id="ei-no-return">${t("ei.noReturn")}</label>
                <p id="item-import-msg"></p>
                <div id="ei-return"></div>
            </div>`;
            let eiTab = document.querySelector('#ei-tab');
            eiTab.style.width = "15rem";
            let eiClose = document.querySelector('#ei-close');
            let copyExport = document.querySelector('#copy-export')
            let dataImport = document.querySelector('#data-import');
            let importInput = document.querySelector('#import-input');
            copyExport.onclick = function () {
                sfxConfirm.play();
                let copyText = document.querySelector('#export-input');
                copyText.select();
                copyText.setSelectionRange(0, 99999);
                navigator.clipboard.writeText(copyText.value);
                copyExport.innerHTML = t("common.copied");
            }
            dataImport.onclick = function () {
                importData(importInput.value);
            };
            let itemImport = document.querySelector('#item-import');
            let itemImportInput = document.querySelector('#item-import-input');
            let itemImportMsg = document.querySelector('#item-import-msg');
            let noReturnBox = document.querySelector('#ei-no-return');
            noReturnBox.checked = localStorage.getItem("eiNoReturn") === "1";
            noReturnBox.onchange = () => localStorage.setItem("eiNoReturn", noReturnBox.checked ? "1" : "0");
            // Return gift: after importing, optionally give one of your own items back
            const renderReturnGift = () => {
                const box = document.querySelector('#ei-return');
                if (!box) return;
                const items = [];
                player.inventory.equipment.forEach((s, idx) => {
                    try { const o = JSON.parse(s); if (o && typeof o === "object") items.push({ src: "inv", idx, obj: o, raw: s }); } catch (e) {}
                });
                (player.equipped || []).forEach((o, idx) => {
                    if (o && typeof o === "object") items.push({ src: "eq", idx, obj: o, raw: JSON.stringify(o) });
                });
                if (!items.length) { box.innerHTML = ""; return; }
                box.innerHTML = `
                    <h4>${t("ei.returnTitle")}</h4>
                    <p class="legacy-hint">${t("ei.returnHint")}</p>
                    <select id="ei-return-select">
                        <option value="">${t("ei.returnPh")}</option>
                        ${items.map((it, k) => `<option value="${k}">${it.obj.customName || `${it.obj.rarity} ${it.obj.category || ""}`} · Lv.${it.obj.lvl || 1}</option>`).join("")}
                    </select>
                    <button id="ei-return-btn">${t("ei.returnBtn")}</button>
                    <p id="ei-return-msg"></p>`;
                document.querySelector('#ei-return-btn').onclick = function () {
                    const sel = document.querySelector('#ei-return-select');
                    const k = sel.value === "" ? NaN : Number(sel.value);
                    const it = items[k];
                    const msg = document.querySelector('#ei-return-msg');
                    if (!it) { sfxDeny.play(); return; }
                    navigator.clipboard.writeText(it.raw).catch(() => {});
                    if (it.src === "inv") player.inventory.equipment.splice(it.idx, 1);
                    else player.equipped.splice(it.idx, 1);
                    playerLoadStats();
                    saveData();
                    showInventory();
                    sfxConfirm.play();
                    msg.textContent = t("ei.returnDone");
                    renderReturnGift();
                };
            };
            itemImport.onclick = function () {
                const ok = importItemData(itemImportInput.value);
                if (ok) {
                    sfxConfirm.play();
                    itemImportMsg.textContent = t("ei.itemOk");
                    itemImportInput.value = "";
                    showInventory();
                    if (noReturnBox.checked) {
                        const box = document.querySelector('#ei-return');
                        if (box) box.innerHTML = "";
                    } else {
                        renderReturnGift();
                    }
                } else {
                    sfxDeny.play();
                    itemImportMsg.textContent = t("ei.itemFail");
                }
            };
            eiClose.onclick = function () {
                sfxDecline.play();
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                menuModalElement.style.display = "flex";
            };
        };

        cloudBtn.onclick = function () {
            sfxOpen.play();
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            const showCloudPanel = (msg) => {
                defaultModalElement.innerHTML = `
                <div class="content" id="cloud-tab">
                    <div class="content-head">
                        <h3>${t("cloud.title")}</h3>
                        <p id="cloud-close"><i class="fa fa-xmark"></i></p>
                    </div>
                    <p id="cloud-status" class="legacy-hint">${msg || ""}</p>
                    <div class="button-container">
                        <button id="cloud-save">${t("cloud.save")}</button>
                        <button id="cloud-load">${t("cloud.load")}</button>
                    </div>
                </div>`;
                document.querySelector('#cloud-close').onclick = function () {
                    sfxDecline.play();
                    defaultModalElement.style.display = "none";
                    defaultModalElement.innerHTML = "";
                    menuModalElement.style.display = "flex";
                };
                document.querySelector('#cloud-save').onclick = async function () {
                    sfxConfirm.play();
                    try {
                        await cloudSave();
                        showCloudPanel(t("cloud.saved"));
                    } catch (e) {
                        showCloudPanel(t("cloud.fail"));
                    }
                };
                document.querySelector('#cloud-load').onclick = async function () {
                    const status = document.querySelector('#cloud-status');
                    status.textContent = t("cloud.confirm");
                    const btns = document.querySelector('#cloud-tab .button-container');
                    btns.innerHTML = `
                        <button id="cloud-yes">${t("common.confirm")}</button>
                        <button id="cloud-no">${t("common.cancel")}</button>`;
                    document.querySelector('#cloud-no').onclick = () => showCloudPanel("");
                    document.querySelector('#cloud-yes').onclick = async () => {
                        try {
                            status.textContent = t("cloud.loading");
                            const found = await cloudLoad();
                            if (!found) { showCloudPanel(t("cloud.none")); return; }
                            status.textContent = t("cloud.loaded");
                            setTimeout(() => location.reload(), 800);
                        } catch (e) {
                            showCloudPanel(t("cloud.fail"));
                        }
                    };
                };
            };
            showCloudPanel("");
        };

        // Close menu
        close.onclick = function () {
            sfxDecline.play();
            continueExploring();
            menuModalElement.style.display = "none";
            menuModalElement.innerHTML = "";
            dimDungeon.style.filter = "brightness(100%)";
        };
    });
});

// Loading Screen
const runLoad = (id, display) => {
    let loader = document.querySelector("#loading");
    loader.style.display = "flex";
    setTimeout(async () => {
        loader.style.display = "none";
        document.querySelector(`#${id}`).style.display = `${display}`;
    }, 1000);
}

// Start the game
const enterDungeon = () => {
    sfxConfirm.play();
    document.querySelector("#title-screen").style.display = "none";
    runLoad("dungeon-main", "flex");
    // Load the dungeon BEFORE restoring combat: startCombat writes
    // dungeon.status.event, which must land on the freshly loaded object —
    // and a dead-on-arrival save must reset before any combat restore.
    initialDungeonLoad();
    // hp==0 means died-and-reloaded; hp==null is a fresh character whose stats
    // aren't computed until after enterDungeon — null <= 0 is true in JS, so
    // the != null guard is required or new runs would wipe themselves.
    if (player.stats && player.stats.hp != null && player.stats.hp <= 0) {
        // Died and reloaded before clicking through: stash warded gear first
        // so progressReset doesn't drop it
        stashWardedItems();
        progressReset();
        loadDungeonProgress();
    }
    // Apply the start floor / floor-replay chosen at run setup (saved dungeon
    // was just loaded, so these writes persist via saveData below)
    if (player.pendingStartFloor != null) {
        const sf = Math.floor(Number(player.pendingStartFloor));
        const rf = Math.floor(Number(player.pendingReplayFloor)) || 0;
        delete player.pendingStartFloor;
        delete player.pendingReplayFloor;
        if (Number.isFinite(sf)) {
            dungeon.replayFloor = Math.min(Math.max(rf, 0), dungeon.progress.floorLimit);
            dungeon.progress.floor = Math.min(Math.max(sf, 1), dungeon.progress.floorLimit);
            dungeon.progress.room = 1;
            dungeon.progress.floorLimit = Math.max(1, ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 200);
            dungeon.curseBand = undefined;
            dungeon.settings.enemyScaling = bandCurseScaling(diffTierOfFloor(dungeon.progress.floor));
            dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
            saveData();
        }
        loadDungeonProgress();
        updateReplayButton();
    }
    if (player.inCombat) {
        // Restore the in-progress enemy, but only if the save actually contains
        // a combat-ready enemy — JSON.parse("null") or a partial object would
        // otherwise null out `enemy` and crash every combat code path.
        let restored = false;
        try {
            const savedEnemy = JSON.parse(localStorage.getItem("enemyData"));
            const es = savedEnemy && savedEnemy.stats;
            const rw = savedEnemy && savedEnemy.rewards;
            if (es && typeof es === "object" && savedEnemy.image && typeof savedEnemy.image === "object"
                && typeof savedEnemy.image.name === "string" && savedEnemy.image.name.length > 0
                && rw && typeof rw === "object"
                && Number.isFinite(es.hp) && Number.isFinite(es.hpMax) && es.hpMax > 0
                && es.atkSpd > 0 && es.atk >= 0 && es.def >= 0
                && Number.isFinite(rw.exp) && Number.isFinite(rw.gold)) {
                es.hpPercent = Math.round((es.hp / es.hpMax) * 100);
                // Backfill dodge/acc for enemies saved before the hit/evasion system
                if (!Number.isFinite(es.dodge)) es.dodge = 0;
                if (!Number.isFinite(es.acc)) es.acc = 0;
                enemy = savedEnemy;
                restored = true;
            }
        } catch (e) {}
        if (restored) {
            showCombatInfo();
            startCombat(bgmBattleMain);
        } else {
            // Corrupt/missing enemy save: don't leave the run stuck inCombat
            player.inCombat = false;
            bgmDungeon.play();
        }
    } else {
        bgmDungeon.play();
    }
    playerLoadStats();
}

// Save all the data into local storage
const saveData = () => {
    // localStorage throws on quota/private-mode — a failed save must not
    // break the game loop (combat, events, level-ups all call this).
    try {
        const playerData = JSON.stringify(player);
        const dungeonData = JSON.stringify(dungeon);
        const enemyData = JSON.stringify(enemy);
        const volumeData = JSON.stringify(volume);
        localStorage.setItem("playerData", playerData);
        localStorage.setItem("dungeonData", dungeonData);
        localStorage.setItem("enemyData", enemyData);
        localStorage.setItem("volumeData", volumeData);
    } catch (e) {}
}

// Persist state when the page is hidden/closed — mobile browsers suspend
// timers, so the throttled periodic save may not run before unload.
document.addEventListener("visibilitychange", () => { if (document.hidden) saveData(); });
window.addEventListener("pagehide", saveData);

// Calculate every player stat
const calculateStats = () => {
    let equipmentAtkSpd = player.baseStats.atkSpd * (player.equippedStats.atkSpd / 100);
    let playerHpBase = player.baseStats.hp;
    let playerAtkBase = player.baseStats.atk;
    let playerDefBase = player.baseStats.def;
    let playerAtkSpdBase = player.baseStats.atkSpd;
    let playerVampBase = player.baseStats.vamp;
    let playerCRateBase = player.baseStats.critRate;
    let playerCDmgBase = player.baseStats.critDmg;

    const eqHpPct = player.equippedStats.hpPct || 0;
    const eqDefPct = player.equippedStats.defPct || 0;
    player.stats.hpMax = Math.round(playerHpBase * (1 + (player.bonusStats.hp + eqHpPct) / 100) + player.equippedStats.hp);
    // Glass Cannon: -25% max HP is baked into baseStats.hp at creation —
    // applying it again here would double-dip (-44%).
    // Level-up ATK+ raises the ATK stat itself; equipment ATK% stays a combat damage multiplier
    player.stats.atk = Math.round(playerAtkBase * (1 + (player.bonusStats.atk || 0) / 100) + player.equippedStats.atk);
    player.stats.def = Math.round(playerDefBase * (1 + (player.bonusStats.def + eqDefPct) / 100) + player.equippedStats.def);
    player.stats.atkSpd = (playerAtkSpdBase + playerAtkSpdBase * (player.bonusStats.atkSpd / 100)) + equipmentAtkSpd;
    player.stats.vamp = Math.max(0, playerVampBase + player.bonusStats.vamp + player.equippedStats.vamp);
    player.stats.critRate = Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 75), Math.max(0, playerCRateBase + player.bonusStats.critRate + player.equippedStats.critRate));
    // critDmg capped so crits stay the "big hit" layer (~x5 on the 8% hit
    // band) instead of an unbounded one-shot multiplier
    player.stats.critDmg = Math.min((((typeof BAL !== "undefined" && BAL.misc) || {}).critDmgCap ?? 400), Math.max(0, playerCDmgBase + player.bonusStats.critDmg + player.equippedStats.critDmg));
    // Dodge/accuracy: subtractive hit model — dodgeChance = dodge - attacker.acc,
    // clamped at the roll site (75%), so the raw stat stays unbounded here.
    player.stats.dodge = Math.max(0, (player.baseStats.dodge || 0) + (player.bonusStats.dodge || 0) + (player.equippedStats.dodge || 0));
    player.stats.acc = Math.max(0, (player.baseStats.acc || 0) + (player.bonusStats.acc || 0) + (player.equippedStats.acc || 0));
    // Devastator: attack speed penalty (balance.js: skills.devastator)
    if ((player.skills || []).includes("Devastator")) player.stats.atkSpd = player.stats.atkSpd * (1 - (((typeof BAL !== "undefined" && BAL.skills) || {}).devastator?.spd ?? 30) / 100);

    // Caps attack speed to 3; floors keep corrupted saves from producing
    // non-positive attack intervals (1000/atkSpd -> negative/Infinity timeout)
    const _pAtkSpd = ((typeof BAL !== "undefined" && BAL.playerAtkSpd) || {});
    if (player.stats.atkSpd > (_pAtkSpd.cap ?? 3)) {
        player.stats.atkSpd = (_pAtkSpd.cap ?? 3);
    }
    player.stats.atkSpd = Math.max(Math.max(0.01, _pAtkSpd.floor ?? 0.1), player.stats.atkSpd);
    // Non-negative floors for stats feeding damage/heal formulas
    player.stats.hpMax = Math.max(1, player.stats.hpMax || 0);
    player.stats.atk = Math.max(0, player.stats.atk || 0);
    player.stats.def = Math.max(0, player.stats.def || 0);
    // hp isn't derived here — but a missing/corrupt value must not stay NaN
    if (!Number.isFinite(player.stats.hp)) player.stats.hp = player.stats.hpMax;
}

// Resets the progress back to start
const progressReset = () => {
    // Unwind Rampager ATK stacks if quitting mid-combat (endCombat never ran)
    if (player.tempStats && player.tempStats.atk) {
        player.baseStats.atk = (player.baseStats.atk || 0) - player.tempStats.atk;
    }
    player.tempStats = { atk: 0, atkSpd: 0 };
    player.lvl = 1;
    player.blessing = 1;
    player.exp = {
        expCurr: 0,
        expMax: 100,
        expCurrLvl: 0,
        expMaxLvl: 100,
        lvlGained: 0
    };
    player.bonusStats = {
        hp: 0,
        atk: 0,
        def: 0,
        atkSpd: 0,
        vamp: 0,
        critRate: 0,
        critDmg: 0,
        nAtk: 0
    };
    player.skills = [];
    player.abilityCharges = {};
    player.abilityCds = {};
    player.combatBuffs = [];
    player.shield = 0;
    player.inCombat = false;
    // Supporter runtime combat state is battle-scoped — the chosen id stays
    delete player.supporter;
    // Crystal Ward stash: warded gear returns to the inventory at run start
    player.wardedItems = player.wardedItems || [];
    player.reviveUsedBands = {};
    player.inventory.equipment = [];
    player.equipped = [];
    // Crystal Ward: warded gear returns to the inventory at the start of the next run
    player.inventory.equipment = (player.wardedItems || []).splice(0);
    applyEquipmentStats();
    player.stats.hp = player.stats.hpMax;
    // NG+ cycle count is per-run: a new run starts back at NORMAL+ progression
    player.ngPlus = 0;
    // New run starts at the selected difficulty's band head (NORMAL=1 ... OMEGA=181)
    dungeon.progress.floor = diffStartFloor(playerDiffTier());
    dungeon.progress.floorLimit = Math.max(1, ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 200);
    dungeon.progress.room = 1;
    dungeon.replayFloor = 0;
    delete dungeon.preReplayFloor;
    dungeon.loopCycle = 0;
    dungeon.statistics.kills = 0;
    dungeon.statistics.items = 0;
    dungeon.statistics.goldEarned = 0;
    dungeon.statistics.damageTaken = 0;
    dungeon.status = {
        exploring: false,
        paused: true,
        event: false,
    };
    dungeon.settings = {
        enemyBaseLvl: 1,
        enemyLvlGap: 5,
        enemyBaseStats: 1,
        enemyScaling: bandCurseScaling(playerDiffTier()),
    };
    delete dungeon.enemyMultipliers;
    dungeon.curseBand = diffTierOfFloor(dungeon.progress.floor);
    dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
    delete player.allocated;
    dungeon.backlog.length = 0;
    dungeon.action = 0;
    dungeon.statistics.runtime = 0;
    combatBacklog.length = 0;
    // Quit/import can reach here without endCombat — stop live combat timers
    // and clear phase flags so nothing leaks into the next run.
    if (typeof stopCombatTimers === "function") stopCombatTimers();
    enemyDead = false;
    playerDead = false;
    endCombatAction = null;
    saveData();
}

// Snapshot the current run's stats before progressReset wipes them (death only)
const captureRunResult = () => {
    const floor = dungeon.progress.floor;
    player.lastRunResult = {
        floor: floor,
        tier: (typeof diffTierOfFloor === "function") ? diffTierOfFloor(floor) : 0,
        kills: dungeon.statistics.kills || 0,
        items: dungeon.statistics.items || 0,
        gold: dungeon.statistics.goldEarned || 0,
        damage: Math.round(dungeon.statistics.damageTaken || 0),
        time: dungeon.statistics.runtime || 0,
    };
};

// Show the death-run result modal on the title screen
const showDeathResult = () => {
    const r = player.lastRunResult;
    if (!r) return;
    player.lastRunResult = null;
    saveData();
    const runTime = new Date((r.time || 0) * 1000).toISOString().slice(11, 19);
    const tierLabel = (typeof diffTierLabel === "function") ? diffTierLabel(r.tier) : "";
    defaultModalElement.style.display = "flex";
    defaultModalElement.innerHTML = `
    <div class="content" id="death-result-tab">
        <div class="content-head">
            <h3>${t("death.title")}</h3>
            <p id="death-close"><i class="fa fa-xmark"></i></p>
        </div>
        <p>${t("dgn.floor")} ${nFormatter(r.floor)}${tierLabel ? ` [${tierLabel}]` : ""}</p>
        <p>${t("run.kills")} ${nFormatter(r.kills)}</p>
        <p>${t("death.items")} ${nFormatter(r.items)}</p>
        <p>${t("death.gold")} ${nFormatter(r.gold)}</p>
        <p>${t("death.dmg")} ${nFormatter(r.damage)}</p>
        <p>${t("run.runtime")} ${runTime}</p>
    </div>`;
    document.querySelector('#death-result-tab').style.width = "15rem";
    document.querySelector('#death-close').onclick = function () {
        sfxDecline.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
    };
};

// Export and Import Save Data
// UTF-8 safe base64: btoa/atob alone throw on non-Latin1 chars (e.g. Japanese names)
const encodeSaveData = (obj) => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
};
const decodeSaveData = (data) => {
    const bin = atob(data.trim());
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
};

const exportData = () => {
    // v2 format: player + dungeon (clearedTiers/clearedFloors/progress live on dungeon)
    return encodeSaveData({ player, dungeon });
}

const importData = (importedData) => {
    try {
        let decoded = decodeSaveData(importedData);
        // Legacy exports contain the player object directly; v2 wraps it
        let playerImport = decoded.player || decoded;
        let dungeonImport = decoded.dungeon || null;
        if (playerImport.inventory !== undefined) {
            sfxOpen.play();
            defaultModalElement.style.display = "none";
            confirmationModalElement.style.display = "flex";
            confirmationModalElement.innerHTML = `
            <div class="content">
                <p>${t("import.warn")}</p>
                <div class="button-container">
                    <button id="import-btn">${t("ei.doImport")}</button>
                    <button id="cancel-btn">${t("common.cancel")}</button>
                </div>
            </div>`;
            let confirm = document.querySelector("#import-btn");
            let cancel = document.querySelector("#cancel-btn");
            confirm.onclick = function () {
                sfxConfirm.play();
                player = playerImport;
                // v2 exports carry dungeon meta (clearedTiers, clearedFloors, etc.)
                // — legacy player-only imports keep the existing dungeon
                if (dungeonImport && typeof dungeonImport === "object") {
                    dungeon = dungeonImport;
                }
                if (typeof enforceEquipRules === "function") enforceEquipRules();
                saveData();
                bgmDungeon.stop();
                let dimDungeon = document.querySelector('#dungeon-main');
                dimDungeon.style.filter = "brightness(100%)";
                dimDungeon.style.display = "none";
                menuModalElement.style.display = "none";
                menuModalElement.innerHTML = "";
                confirmationModalElement.style.display = "none";
                confirmationModalElement.innerHTML = "";
                defaultModalElement.style.display = "none";
                defaultModalElement.innerHTML = "";
                runLoad("title-screen", "flex");
                clearInterval(dungeonTimer);
                clearInterval(playTimer);
                // Fresh run after import: keep warded gear like a normal run start
                stashWardedItems();
                progressReset();
            }
            cancel.onclick = function () {
                sfxDecline.play();
                confirmationModalElement.style.display = "none";
                confirmationModalElement.innerHTML = "";
                defaultModalElement.style.display = "flex";
            }
        } else {
            sfxDeny.play();
        }
    } catch (err) {
        sfxDeny.play();
    }
}

// Player Stat Allocation
const allocationPopup = () => {
    let allocation = {
        hp: 5,
        atk: 5,
        def: 5,
        atkSpd: 5
    }
    const _init = ((typeof BAL !== "undefined" && BAL.init) || {});
    const updateStats = () => {
        stats = {
            hp: (_init.hpPer ?? 50) * allocation.hp,
            atk: (_init.atkPer ?? 10) * allocation.atk,
            def: (_init.defPer ?? 10) * allocation.def,
            atkSpd: (_init.atkSpdBase ?? 0.4) + ((_init.atkSpdPer ?? 0.02) * allocation.atkSpd)
        }
    }
    updateStats();
    let points = _init.points ?? 20;
    const loadContent = function () {
        defaultModalElement.innerHTML = `
        <div class="content" id="allocate-stats">
            <div class="content-head">
                <h3>${t("cc.alloc")}</h3>
                <p id="allocate-close"><i class="fa fa-xmark"></i></p>
            </div>
            <div class="row">
                <p><i class="fas fa-heart"></i><span id="hpDisplay">HP: ${stats.hp}</span></p>
                <div class="row">
                    <button id="hpMin">-</button>
                    <span id="hpAllo">${allocation.hp}</span>
                    <button id="hpAdd">+</button>
                </div>
            </div>
            <div class="row">
                <p><i class="ra ra-sword"></i><span id="atkDisplay">ATK: ${stats.atk}</span></p>
                <div class="row">
                    <button id="atkMin">-</button>
                    <span id="atkAllo">${allocation.atk}</span>
                    <button id="atkAdd">+</button>
                </div>
            </div>
            <div class="row">
                <p><i class="ra ra-round-shield"></i><span id="defDisplay">DEF: ${stats.def}</span></p>
                <div class="row">
                    <button id="defMin">-</button>
                    <span id="defAllo">${allocation.def}</span>
                    <button id="defAdd">+</button>
                </div>
            </div>
            <div class="row">
                <p><i class="ra ra-plain-dagger"></i><span id="atkSpdDisplay">ATK.SPD: ${stats.atkSpd}</span></p>
                <div class="row">
                    <button id="atkSpdMin">-</button>
                    <span id="atkSpdAllo">${allocation.atkSpd}</span>
                    <button id="atkSpdAdd">+</button>
                </div>
            </div>
            <div class="row">
                <p id="alloPts">${tParams("cc.statPoints", { p: points })}</p>
                <button id="allocate-reset">${t("common.reset")}</button>
            </div>
            <div class="row">
                <p>${t("cc.class")}</p>
                <select id="select-class">
                    <option value="warrior">Warrior</option>
                    <option value="mage">Mage</option>
                    <option value="rogue">Rogue</option>
                    <option value="lancer">Lancer</option>
                    <option value="paladin">Paladin</option>
                </select>
            </div>
            <div class="row primary-panel pad">
                <p id="class-desc">${t("cc.classdesc.warrior")}</p>
            </div>
            <div class="row">
                <p>${t("cc.passive")}</p>
                <select id="select-skill">
                    <option value="Remnant Razor">Remnant Razor</option>
                    <option value="Titan's Will">Titan's Will</option>
                    <option value="Devastator">Devastator</option>
                    <option value="Blade Dance">Blade Dance</option>
                    <option value="Paladin's Heart">Paladin's Heart</option>
                    <option value="Aegis Thorns">Aegis Thorns</option>
                    <option value="Blood Tithe">Blood Tithe</option>
                    <option value="Second Wind">Second Wind</option>
                    <option value="Adrenaline">Adrenaline</option>
                    <option value="Executioner">Executioner</option>
                    <option value="Glass Cannon">Glass Cannon</option>
                    <option value="Iron Will">Iron Will</option>
                    <option value="Momentum">Momentum</option>
                    <option value="Leech Lord">Leech Lord</option>
                </select>
            </div>
            <div class="row primary-panel pad">
                <p id="skill-desc">${skillDescText("Remnant Razor")}</p>
            </div>
            <div class="row">
                <p>${t("cc.supporter")}</p>
                <select id="select-supporter">
                    <option value="none">${t("sup.none")}</option>
                    ${typeof SUPPORTERS !== "undefined" ? Object.keys(SUPPORTERS).map(k =>
                        `<option value="${k}">${t("sup." + k)}</option>`).join("") : ""}
                </select>
            </div>
            <div class="row primary-panel pad">
                <p id="supporter-desc">${t("cc.supdesc.none")}</p>
            </div>
            <div class="row">
                <p>${t("cc.difficulty")}</p>
                <select id="select-difficulty">
                    ${DIFFICULTY_TIERS.map((d, i) => i <= maxDiffTier() ? `<option value="${d.key}">${diffTierLabel(i)}</option>` : "").join("")}
                </select>
            </div>
            <div class="row primary-panel pad">
                <p id="diff-desc">${diffDescText("normal")}</p>
            </div>
            <div class="row">
                <p>${t("run.replay")}</p>
                <select id="select-replay">
                    <option value="0">${t("run.replayOff")}</option>
                    ${(() => {
                        // dungeon isn't loaded from the save until enterDungeon —
                        // read cleared floors straight from localStorage here
                        let cleared = {};
                        try { cleared = (JSON.parse(localStorage.getItem("dungeonData") || "null") || {}).clearedFloors || {}; } catch (e) {}
                        return Object.keys(cleared).map(Number).sort((a, b) => a - b)
                            .map(f => `<option value="${f}">${t("dgn.floor")} ${f}</option>`).join("");
                    })()}
                </select>
            </div>
            <button id="allocate-confirm">${t("common.confirm")}</button>
        </div>`;
    }
    defaultModalElement.style.display = "flex";
    document.querySelector("#title-screen").style.filter = "brightness(50%)";
    loadContent();

    // Stat Allocation
    const handleStatButtons = (e) => {
        let rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
        if (e.includes("Add")) {
            let stat = e.split("Add")[0];
            if (points > 0) {
                sfxConfirm.play();
                allocation[stat]++;
                points--;
                updateStats();
                document.querySelector(`#${stat}Display`).innerHTML = `${stat.replace(/([A-Z])/g, ' $1').trim().replace(/ /g, '.').toUpperCase()}: ${stats[stat].toFixed(2).replace(rx, "$1")}`;
                document.querySelector(`#${stat}Allo`).innerHTML = allocation[stat];
                document.querySelector(`#alloPts`).innerHTML = tParams("cc.statPoints", { p: points });
            } else {
                sfxDeny.play();
            }
        } else if (e.includes("Min")) {
            let stat = e.split("Min")[0];
            if (allocation[stat] > 0) {
                sfxConfirm.play();
                allocation[stat]--;
                points++;
                updateStats();
                document.querySelector(`#${stat}Display`).innerHTML = `${stat.replace(/([A-Z])/g, ' $1').trim().replace(/ /g, '.').toUpperCase()}: ${stats[stat].toFixed(2).replace(rx, "$1")}`;
                document.querySelector(`#${stat}Allo`).innerHTML = allocation[stat];
                document.querySelector(`#alloPts`).innerHTML = tParams("cc.statPoints", { p: points });
            } else {
                sfxDeny.play();
            }
        }
    }
    document.querySelector("#hpAdd").onclick = function () {
        handleStatButtons("hpAdd")
    };
    document.querySelector("#hpMin").onclick = function () {
        handleStatButtons("hpMin")
    };
    document.querySelector("#atkAdd").onclick = function () {
        handleStatButtons("atkAdd")
    };
    document.querySelector("#atkMin").onclick = function () {
        handleStatButtons("atkMin")
    };
    document.querySelector("#defAdd").onclick = function () {
        handleStatButtons("defAdd")
    };
    document.querySelector("#defMin").onclick = function () {
        handleStatButtons("defMin")
    };
    document.querySelector("#atkSpdAdd").onclick = function () {
        handleStatButtons("atkSpdAdd")
    };
    document.querySelector("#atkSpdMin").onclick = function () {
        handleStatButtons("atkSpdMin")
    };

    // Passive skills
    let selectSkill = document.querySelector("#select-skill");
    let skillDesc = document.querySelector("#skill-desc");
    selectSkill.onclick = function () {
        sfxConfirm.play();
    }
    selectSkill.onchange = function () {
        skillDesc.innerHTML = skillDescText(selectSkill.value);
    }
    let selectClass = document.querySelector("#select-class");
    let classDesc = document.querySelector("#class-desc");
    selectClass.onchange = function () {
        sfxConfirm.play();
        classDesc.innerHTML = t(`cc.classdesc.${selectClass.value}`);
    }
    let selectSup = document.querySelector("#select-supporter");
    let supDesc = document.querySelector("#supporter-desc");
    if (selectSup && supDesc) {
        selectSup.value = (typeof SUPPORTERS !== "undefined" && SUPPORTERS[player.supporterId]) ? player.supporterId : "none";
        supDesc.innerHTML = t(`cc.supdesc.${selectSup.value}`);
        selectSup.onchange = function () {
            sfxConfirm.play();
            supDesc.innerHTML = t(`cc.supdesc.${selectSup.value}`);
        }
    }
    let selectDiff = document.querySelector("#select-difficulty");
    let diffDesc = document.querySelector("#diff-desc");
    if (selectDiff && diffDesc) {
        const unlocked = DIFFICULTY_TIERS.filter((d, i) => i <= maxDiffTier());
        const curKey = DIFFICULTY_TIERS[playerDiffTier()] ? player.difficulty : "normal";
        selectDiff.value = unlocked.some(d => d.key === curKey) ? curKey : unlocked[unlocked.length - 1].key;
        diffDesc.innerHTML = diffDescText(selectDiff.value);
        selectDiff.onchange = function () {
            sfxConfirm.play();
            diffDesc.innerHTML = diffDescText(selectDiff.value);
        };
    }

    // Floor replay locks the difficulty to the replayed floor's tier.
    // The lock is display-only: the player's own difficulty is kept in
    // dataset.home so confirming a replay run doesn't overwrite it.
    const selectReplay = document.querySelector("#select-replay");
    if (selectReplay && selectDiff && diffDesc) {
        const homeKey = () => {
            const unlocked = DIFFICULTY_TIERS.filter((d, i) => i <= maxDiffTier());
            const curKey = DIFFICULTY_TIERS[playerDiffTier()] ? player.difficulty : "normal";
            return unlocked.some(d => d.key === curKey) ? curKey : unlocked[unlocked.length - 1].key;
        };
        const syncReplayDiff = () => {
            const f = Number(selectReplay.value) || 0;
            if (f > 0) {
                if (!selectDiff.dataset.home) selectDiff.dataset.home = homeKey();
                const key = DIFFICULTY_TIERS[diffTierOfFloor(f)] && DIFFICULTY_TIERS[diffTierOfFloor(f)].key;
                if (key && [...selectDiff.options].some(o => o.value === key)) selectDiff.value = key;
                selectDiff.disabled = true;
            } else {
                selectDiff.disabled = false;
                const home = selectDiff.dataset.home;
                delete selectDiff.dataset.home;
                const unlocked = DIFFICULTY_TIERS.filter((d, i) => i <= maxDiffTier());
                const curKey = home || (DIFFICULTY_TIERS[playerDiffTier()] ? player.difficulty : "normal");
                selectDiff.value = unlocked.some(d => d.key === curKey) ? curKey : unlocked[unlocked.length - 1].key;
            }
            diffDesc.innerHTML = diffDescText(selectDiff.value);
        };
        selectReplay.onchange = () => { sfxConfirm.play(); syncReplayDiff(); };
        syncReplayDiff();
    }

    // Operation Buttons
    let confirm = document.querySelector("#allocate-confirm");
    let reset = document.querySelector("#allocate-reset");
    let close = document.querySelector("#allocate-close");
    confirm.onclick = function () {
        // Set player class
        const clsKey = document.querySelector("#select-class").value;
        const clsDef = CLASSES[clsKey] || CLASSES.warrior;

        // Set allocated stats to player base stats
        player.baseStats = {
            hp: stats.hp,
            atk: stats.atk,
            def: stats.def,
            pen: 0,
            atkSpd: stats.atkSpd,
            vamp: 0,
            critRate: clsDef.add.critRate || 0,
            critDmg: 50 + (clsDef.add.critDmg || 0)
        }

        player.cls = clsKey;
        stats.hp = Math.round(stats.hp * clsDef.mult.hp);
        stats.atk = Math.round(stats.atk * clsDef.mult.atk);
        stats.def = Math.round(stats.def * clsDef.mult.def);
        stats.atkSpd = Number((stats.atkSpd * clsDef.mult.atkSpd).toFixed(3));
        // Class multiplier must apply to baseStats (calculateStats reads from it)
        player.baseStats.hp = Math.round(player.baseStats.hp * clsDef.mult.hp);
        player.baseStats.atk = Math.round(player.baseStats.atk * clsDef.mult.atk);
        player.baseStats.def = Math.round(player.baseStats.def * clsDef.mult.def);
        player.baseStats.atkSpd = Number((player.baseStats.atkSpd * clsDef.mult.atkSpd).toFixed(3));

        // Set difficulty mode — a floor replay keeps the player's own
        // difficulty (the replayed floor's band governs the run via floor stats)
        const replayVal0 = Number(document.querySelector("#select-replay")?.value) || 0;
        player.difficulty = replayVal0 > 0
            ? (document.querySelector("#select-difficulty")?.dataset.home || document.querySelector("#select-difficulty").value)
            : document.querySelector("#select-difficulty").value;

        // New run always starts at the selected difficulty's band head —
        // previously the floor was only reset on death/quit, so picking a
        // different difficulty here left you on the old floor (e.g. HARD -> floor 1).
        // NOTE: dungeon isn't loaded from the save until enterDungeon, so the
        // start floor/replay choice is stashed on player and applied there.
        const replayVal = replayVal0;
        player.pendingReplayFloor = replayVal;
        player.pendingStartFloor = replayVal > 0 ? replayVal : diffStartFloor(playerDiffTier());

        // Supporter choice (party member for this run). "none" clears the slot.
        const supVal = selectSup ? selectSup.value : "none";
        if (supVal !== "none" && typeof SUPPORTERS !== "undefined" && SUPPORTERS[supVal]) {
            player.supporterId = supVal;
        } else {
            delete player.supporterId;
        }

        // Set player skill
        objectValidation();
        if (selectSkill.value == "Remnant Razor") {
            player.skills.push("Remnant Razor");
        }
        if (selectSkill.value == "Titan's Will") {
            player.skills.push("Titan's Will");
        }
        if (selectSkill.value == "Devastator") {
            player.skills.push("Devastator");
            // -30% ATK.SPD is applied in calculateStats (single source)
        }
        if (selectSkill.value == "Rampager") {
            player.skills.push("Rampager");
        }
        if (selectSkill.value == "Blade Dance") {
            player.skills.push("Blade Dance");
        }
        if (selectSkill.value == "Paladin's Heart") {
            player.skills.push("Paladin's Heart");
        }
        if (selectSkill.value == "Aegis Thorns") {
            player.skills.push("Aegis Thorns");
        }
        if (selectSkill.value == "Blood Tithe") {
            player.skills.push("Blood Tithe");
        }
        if (selectSkill.value == "Second Wind") {
            player.skills.push("Second Wind");
        }
        if (selectSkill.value == "Adrenaline") {
            player.skills.push("Adrenaline");
        }
        if (selectSkill.value == "Executioner") {
            player.skills.push("Executioner");
        }
        if (selectSkill.value == "Glass Cannon") {
            player.skills.push("Glass Cannon");
            player.baseStats.hp = Math.round(player.baseStats.hp * (1 - (((typeof BAL !== "undefined" && BAL.skills) || {}).glassCannon?.hp ?? 25) / 100));
        }
        if (selectSkill.value == "Iron Will") {
            player.skills.push("Iron Will");
        }
        if (selectSkill.value == "Momentum") {
            player.skills.push("Momentum");
        }
        if (selectSkill.value == "Leech Lord") {
            player.skills.push("Leech Lord");
        }

        // Proceed to dungeon
        player.allocated = true;
        enterDungeon();
        player.stats.hp = player.stats.hpMax;
        playerLoadStats();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        document.querySelector("#title-screen").style.filter = "brightness(100%)";
    }
    reset.onclick = function () {
        sfxDecline.play();
        allocation = {
            hp: 5,
            atk: 5,
            def: 5,
            atkSpd: 5
        };
        points = 20;
        updateStats();

        // Display Reset
        document.querySelector(`#hpDisplay`).innerHTML = `HP: ${stats.hp}`;
        document.querySelector(`#atkDisplay`).innerHTML = `ATK: ${stats.atk}`;
        document.querySelector(`#defDisplay`).innerHTML = `DEF: ${stats.def}`;
        document.querySelector(`#atkSpdDisplay`).innerHTML = `ATK.SPD: ${stats.atkSpd}`;
        document.querySelector(`#hpAllo`).innerHTML = allocation.hp;
        document.querySelector(`#atkAllo`).innerHTML = allocation.atk;
        document.querySelector(`#defAllo`).innerHTML = allocation.def;
        document.querySelector(`#atkSpdAllo`).innerHTML = allocation.atkSpd;
        document.querySelector(`#alloPts`).innerHTML = tParams("cc.statPoints", { p: points });
    }
    close.onclick = function () {
        sfxDecline.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        document.querySelector("#title-screen").style.filter = "brightness(100%)";
    }
}

const objectValidation = (persist = true) => {
    if (player.skills == undefined) {
        player.skills = [];
    }
    if (player.ngPlus == undefined) {
        player.ngPlus = 0;
    }
    player.levelCapUpgrades = Number(player.levelCapUpgrades) || 0;
    if (!player.salvage || typeof player.salvage !== "object") {
        player.salvage = { rarityMax: 0, keepAffixes: [], keepLvl: 0, sellAffixes: [] };
    }
    if (player.tempStats == undefined || typeof player.tempStats !== "object") {
        player.tempStats = {};
    }
    player.tempStats.atk = player.tempStats.atk || 0;
    player.tempStats.atkSpd = player.tempStats.atkSpd || 0;
    // Defaults for fields dereferenced unconditionally elsewhere (old/imported saves)
    if (!player.bonusStats || typeof player.bonusStats !== "object") {
        player.bonusStats = { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 0, dodge: 0, acc: 0 };
    }
    // Partial bonusStats (old saves) would NaN-poison stats on the next level-up
    for (const k of ["hp", "atk", "def", "atkSpd", "vamp", "critRate", "critDmg", "thorns", "nAtk", "dodge", "acc"]) {
        if (!Number.isFinite(player.bonusStats[k])) player.bonusStats[k] = 0;
    }
    if (!player.exp || typeof player.exp !== "object") {
        player.exp = { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 };
    }
    for (const k of ["expCurr", "expMax", "expCurrLvl", "expMaxLvl", "lvlGained"]) {
        if (!Number.isFinite(player.exp[k])) player.exp[k] = (k === "expMax" || k === "expMaxLvl") ? 100 : 0;
    }
    if (player.exp.expMax <= 0) player.exp.expMax = 100;
    if (player.exp.expMaxLvl <= 0) player.exp.expMaxLvl = 100;
    if (!player.baseStats || typeof player.baseStats !== "object") {
        player.baseStats = { hp: 100, atk: 10, def: 5, atkSpd: 1, critRate: 5, critDmg: 150, vamp: 0, dodge: 0, acc: 0 };
    }
    for (const k of ["dodge", "acc"]) {
        if (!Number.isFinite(player.baseStats[k])) player.baseStats[k] = 0;
    }
    if (!player.stats || typeof player.stats !== "object") {
        player.stats = {};
    }
    if (!player.inventory || typeof player.inventory !== "object") {
        player.inventory = { equipment: [] };
    }
    if (!Array.isArray(player.inventory.equipment)) {
        player.inventory.equipment = [];
    }
    if (!Array.isArray(player.equipped)) {
        player.equipped = [];
    }
    if (!Array.isArray(player.wardedItems)) {
        player.wardedItems = [];
    }
    if (player.difficulty == undefined) {
        player.difficulty = "normal";
    }
    if (player.cls == undefined) {
        player.cls = "warrior";
    }
    // Supporter: keep only a known string id — the combat state object can
    // leak into mid-combat saves, so validate its shape before combat reuses it
    if (player.supporterId != undefined && (typeof player.supporterId !== "string" || typeof SUPPORTERS === "undefined" || !SUPPORTERS[player.supporterId])) {
        delete player.supporterId;
    }
    if (player.supporter != undefined && (typeof player.supporter !== "object" || typeof player.supporter.stats !== "object" || typeof player.supporter.abilityCds !== "object")) {
        delete player.supporter;
    }
    // Numeric fields that NaN-poison on old/imported saves
    player.playtime = Number(player.playtime) || 0;
    player.gold = Math.max(0, Number(player.gold) || 0);
    // Combat-scoped hate — saved mid-battle; reset at each startCombat anyway
    player.hate = Math.max(0, Number.isFinite(player.hate) ? player.hate : (hateCfg().base ?? 0));
    player.crystals = Math.max(0, Number(player.crystals) || 0);
    player.lvl = Math.max(1, Math.floor(Number(player.lvl) || 1));
    // persist=false for per-tick combat callers: they run several times a
    // second and a full localStorage write each time thrashes mobile main threads.
    if (persist) saveData();
}
