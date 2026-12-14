// Display settings (brightness)
let settings = { brightness: 100 };
try { settings = JSON.parse(localStorage.getItem("settingsData")) || settings; } catch (e) {}
const applyBrightness = () => {
    document.body.style.filter = settings.brightness === 100 ? "" : `brightness(${settings.brightness / 100})`;
};
const saveSettings = () => localStorage.setItem("settingsData", JSON.stringify(settings));
applyBrightness();

// ===== Daily login bonus =====
// Local-device date based: one claim per calendar day. Missing a day resets
// the streak to 1; the streak bonus fires only when the streak exactly reaches
// the configured milestone (continuing to day 14 does not re-trigger it).
const loginBonusCfg = () => ((typeof BAL !== "undefined" && BAL.loginBonus) || {});
const localDateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const cfgNum = (v, dflt) => Number.isFinite(Number(v)) ? Number(v) : dflt;
const normalizeLoginBonus = () => {
    if (!player || typeof player !== "object") return { lastClaim: null, streak: 0 };
    if (!player.loginBonus || typeof player.loginBonus !== "object" || Array.isArray(player.loginBonus)) {
        player.loginBonus = { lastClaim: null, streak: 0 };
    }
    if (typeof player.loginBonus.lastClaim !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(player.loginBonus.lastClaim)) {
        player.loginBonus.lastClaim = null;
    }
    player.loginBonus.streak = Math.max(0, Math.floor(Number(player.loginBonus.streak) || 0));
    return player.loginBonus;
};
const claimDailyLoginBonus = (now = new Date()) => {
    if (!player || typeof player !== "object") return null;
    const cfg = loginBonusCfg();
    const state = normalizeLoginBonus();
    const today = localDateKey(now);
    if (state.lastClaim === today) {
        return { claimed: false, alreadyClaimed: true, streak: state.streak, amount: 0, daily: 0, bonus: 0 };
    }
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const nextStreak = state.lastClaim === localDateKey(yesterday) ? state.streak + 1 : 1;
    const daily = Math.max(0, Math.floor(cfgNum(cfg.dailyCrystals, 50)));
    const streakDays = Math.max(1, Math.floor(cfgNum(cfg.streakDays, 7)));
    const streakBonus = Math.max(0, Math.floor(cfgNum(cfg.streakBonusCrystals, 100)));
    const hitMilestone = nextStreak === streakDays;
    const bonus = hitMilestone ? streakBonus : 0;
    const amount = daily + bonus;
    addCrystals(amount);
    player.loginBonus.lastClaim = today;
    player.loginBonus.streak = nextStreak;
    saveData();
    return { claimed: true, alreadyClaimed: false, streak: nextStreak, amount, daily, bonus, streakDays, milestoneBonus: streakBonus, hitMilestone };
};
const showLoginBonusModal = (reward) => {
    if (!reward || !reward.claimed || !defaultModalElement) return;
    sfxItem.play();
    const dimTarget = document.querySelector("#title-screen");
    if (dimTarget) dimTarget.style.filter = "brightness(50%)";
    // Stamp card: one cell per streak day, cycling each streakDays run.
    // Today's cell is the claimed stamp; earlier cells are stamped, later
    // cells dimmed; the last cell carries the milestone gift. Once the
    // milestone is passed (streak > days) the card renders fully stamped —
    // the bonus only fires on the exact milestone day, so a dimmed gift on
    // a fresh-looking card would promise a reward that can't be claimed.
    const days = Math.max(1, Math.floor(Number(reward.streakDays) || 7));
    const complete = reward.streak > days;
    const pos = ((Math.max(1, reward.streak) - 1) % days) + 1;
    let cells = "";
    for (let i = 1; i <= days; i++) {
        const isBonus = i === days;
        const state = complete || i < pos ? "lb-done" : i === pos ? "lb-today" : "lb-future";
        const icon = complete ? (isBonus ? "fa-gift" : "fa-check") : (i < pos ? "fa-check" : isBonus ? "fa-gift" : "fa-gem");
        cells += `<div class="lb-cell ${state}${isBonus ? " lb-bonus" : ""}"><i class="fa ${icon} lb-mark"></i><span class="lb-num">${i}</span>${!complete && i === pos ? `<span class="lb-tag">${t("login.today")}</span>` : ""}</div>`;
    }
    defaultModalElement.style.display = "flex";
    defaultModalElement.innerHTML = `
    <div class="content" id="login-bonus-tab">
        <div class="content-head">
            <h3><i class="fas fa-gem" style="color:#7ec8e3"></i> ${t("login.title")}</h3>
        </div>
        <p class="lb-streak${complete ? " lb-flare" : ""}"><i class="fa fa-fire"></i> ${tParams("login.streak", { n: reward.streak, s: reward.streak === 1 ? "" : "s" })}</p>
        <div class="lb-grid">${cells}</div>
        ${reward.bonus > 0
            ? `<p class="lb-bonus-line"><i class="fa fa-gift"></i> ${tParams("login.streakBonus", { days: reward.streakDays, n: reward.bonus })}</p>`
            : complete
                ? `<p class="legacy-hint">${tParams("login.daily", { n: reward.daily })}</p>`
                : `<p class="legacy-hint">${tParams("login.next", { days: reward.streakDays, n: reward.milestoneBonus })}</p>`}
        <p class="lb-total">${tParams("login.total", { n: reward.amount })}</p>
        <div class="button-container">
            <button id="login-bonus-close">${t("common.close")}</button>
        </div>
    </div>`;
    const tab = document.querySelector("#login-bonus-tab");
    if (tab) tab.style.width = "19rem";
    document.querySelector("#login-bonus-close").onclick = () => {
        sfxConfirm.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        if (dimTarget) dimTarget.style.filter = "brightness(100%)";
    };
};
const checkDailyLoginBonus = () => {
    const reward = claimDailyLoginBonus();
    if (reward && reward.claimed) showLoginBonusModal(reward);
    return reward;
};

window.addEventListener("load", function () {
    // ----- Boot sequence -----
    // Game state lives only in the cloud: the page cannot start until the
    // save (or its confirmed absence) has been fetched and hydrated. A
    // network failure gets a retry screen — there is no offline fallback,
    // since a local copy would just re-open the tamper path we removed.

    // Audio must not wait for the first title click: boot-time paths (the
    // login-bonus modal, the boot-retry button) play sfx before that click
    // can happen, and every sfx object is undefined until setVolume() runs —
    // a hard crash that once killed the rest of boot on the first login of
    // a day. Creating Howls never autoplays anything (html5 Audio elements
    // may prefetch, which is harmless), so this is safe here. Audio failure
    // itself must never block boot.
    try { if (typeof setVolume === "function") setVolume(); } catch (e) {}

    // Title Screen Validation — registered OUTSIDE proceed() so a failure
    // in any boot-time decoration (login bonus, inbox, transfer retry) can
    // never leave the title screen dead. The handler reads `player` at
    // click time, so it stays correct regardless of boot outcome.
    const titleScreenEl = document.querySelector("#title-screen");
    if (titleScreenEl) {
        titleScreenEl.addEventListener("click", function () {
            if (player && player.allocated) {
                enterDungeon();
            } else if (player) {
                allocationPopup();
            }
        });
    } else {
        console.error("boot wiring: #title-screen missing — title navigation cannot work");
    }

    const proceed = () => {
    const bootEl = document.querySelector("#boot-screen");
    if (bootEl) bootEl.style.display = "none";
    if (player && typeof enforceEquipRules === "function") enforceEquipRules();
    if (player === null) {
        runLoad("character-creation", "flex");
    } else {
        let target = document.querySelector("#title-screen");
        target.style.display = "flex";
    }
    applyStaticI18n();
    if (player) {
        objectValidation();
        // Boot-time decorations. Each is isolated: a failure in one must
        // neither skip the others nor abort proceed() — the title click
        // handler is already registered outside, but proceed also wires up
        // every menu/modal handler below.
        try { checkDailyLoginBonus(); } catch (e) { console.error("login bonus failed", e); }
        // Retry a pending transfer-ID registration now that the cloud save
        // has been hydrated — the transfer.js load listener ran too early
        // (player is still null when window.load fires).
        try { if (typeof transferBootRetry === "function") transferBootRetry(); } catch (e) { console.error("transfer retry failed", e); }
        try { if (typeof bootInboxNotice === "function") bootInboxNotice(); } catch (e) { console.error("inbox notice failed", e); }
    }

    // Prevent double-click zooming on mobile devices
    document.ondblclick = function (e) {
        e.preventDefault();
    }

    // ID login (save recovery): resolves the typed ID to its cloud-save
    // credentials, writes them locally and reboots — the normal boot path
    // then loads the recovered save. No password by design (owner's call):
    // the ID alone is the key.
    let loginBusy = false;
    const loginBtn = document.querySelector("#login-submit");
    if (loginBtn) loginBtn.addEventListener("click", async function () {
        if (loginBusy) return;
        const idInput = document.querySelector("#login-id-input");
        const alertEl = document.querySelector("#login-alert") || document.querySelector("#alert");
        const id = idInput ? idInput.value.trim().toLowerCase() : "";
        if (typeof transferIdValid === "function" && !transferIdValid(id)) {
            if (alertEl) alertEl.innerHTML = t("tr.errInvalid");
            return;
        }
        loginBusy = true;
        loginBtn.disabled = true;
        if (alertEl) alertEl.innerHTML = t("cc.loginChecking");
        try {
            const r = await cloudLoginWithId(id);
            if (r && r.ok) {
                if (alertEl) alertEl.innerHTML = t("cc.loginOk");
                // Reload instead of manual hydration: boot then runs the full
                // normal path (cloud load, hydrate, decorations) with zero
                // duplicated boot logic to drift out of sync
                setTimeout(() => location.reload(), 600);
                return;
            }
            const key = { invalid: "tr.errInvalid", not_found: "cc.loginNotFound", no_save: "cc.loginNoSave", rate_limited: "cc.loginRate", storage: "cc.loginStorage" }[(r && r.error)] || "cc.loginFail";
            if (alertEl) alertEl.innerHTML = t(key);
        } catch (e) {
            if (alertEl) alertEl.innerHTML = t("cc.loginFail");
        }
        loginBusy = false;
        loginBtn.disabled = false;
    });
    // Enter in the ID field triggers the login button (the input lives in a
    // div, not a form, so it gets no implicit submission)
    const loginInput = document.querySelector("#login-id-input");
    if (loginInput && loginBtn) loginInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); loginBtn.click(); }
    });

    // Submit Name
    let nameSubmitting = false;
    document.querySelector("#name-submit").addEventListener("submit", async function (e) {
        e.preventDefault();
        // The transfer ID registration await inside makes this handler slow —
        // without a guard, double-clicks/Enter-mashes run creation twice
        if (nameSubmitting) return;
        nameSubmitting = true;
        let playerName = document.querySelector("#name-input").value;
        let transferIdInput = document.querySelector("#transfer-id-input").value.trim().toLowerCase();

        var format = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
        if (format.test(playerName)) {
            document.querySelector("#alert").innerHTML = t("name.err.special");
        } else {
            if (playerName.length < 3) {
                document.querySelector("#alert").innerHTML = t("name.err.short");
            } else if (!isValidNameWidth(playerName)) {
                document.querySelector("#alert").innerHTML = tParams("name.err.long", { w: NAME_MAX_WIDTH });
            } else {
                // Optional player ID for item transfer: format errors and
                // already-taken IDs block creation so the player can fix them
                // right away — but a network failure must not stop a new game.
                if (transferIdInput && !transferIdValid(transferIdInput)) {
                    document.querySelector("#alert").innerHTML = t("tr.errInvalid");
                    nameSubmitting = false;
                    return;
                }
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
                        dodge: null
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
                        dodge: 0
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
                        dodge: 0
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
                    loginBonus: { lastClaim: null, streak: 0 },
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
                // Register the transfer ID before first save so it is part of
                // the very first cloud snapshot. "taken"/"invalid" block here;
                // a network failure leaves a pending registration that the
                // boot retry will finish later.
                if (transferIdInput) {
                    document.querySelector("#alert").innerHTML = t("tr.registering");
                    const result = await transferClaimId(transferIdInput);
                    if (result === "taken") {
                        // Roll the half-created character back completely, or
                        // the next reload would resume it without an ID
                        player = null;
                        try {
                            const _snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
                            _snap.playerData = null;
                        } catch (e) {}
                        document.querySelector("#alert").innerHTML = t("tr.errTaken");
                        nameSubmitting = false;
                        return;
                    }
                    document.querySelector("#alert").innerHTML = "";
                }
                saveData();
                document.querySelector("#character-creation").style.display = "none";
                runLoad("title-screen", "flex");
                checkDailyLoginBonus();
            }
        }
        nameSubmitting = false;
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
// Cheat panel: crystal injection + equipment JSON import/export.
// Uses the transfer validator so imported items get the same strict rebuild
// as network-received items — no malformed state enters the inventory.
const showCheatModal = () => {
    dungeon.status.exploring = false;
    let dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(50%)";
    defaultModalElement.style.display = "flex";
    defaultModalElement.innerHTML = `
    <div class="content">
        <div class="content-head">
            <h3><i class="fas fa-terminal"></i> ${t("cheat.title")}</h3>
            <p id="close-cheat"><i class="fa fa-xmark"></i></p>
        </div>
        <button id="cheat-crystals">${t("cheat.addCrystals")}</button>
        <p id="cheat-cry-msg"></p>
        <h4>${t("cheat.exportTitle")}</h4>
        <button id="cheat-export">${t("cheat.exportBtn")}</button>
        <textarea id="cheat-export-box" readonly rows="5" style="width:100%"></textarea>
        <h4>${t("cheat.importTitle")}</h4>
        <textarea id="cheat-import-box" rows="5" style="width:100%"></textarea>
        <div class="button-container">
            <button id="cheat-import">${t("cheat.importBtn")}</button>
        </div>
        <p id="cheat-import-msg"></p>
    </div>`;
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
            <button id="slots-btn">${t("menu.slots")} (${(player.dungeonSlots || []).length}/${RUN_SLOT_MAX})</button>
            <button id="volume-btn">${t("menu.volume")}</button>
            <button id="transfer-btn">${t("menu.transfer")}<span id="tr-badge" class="tr-badge" style="visibility:hidden"></span></button>
            <button id="cheat-btn">${t("menu.cheat")}</button>
            <button id="cloud-btn">${t("menu.cloud")}</button>
            <button id="lang-btn">${t("menu.lang")}: ${LANG === "ja" ? "日本語" : "English"}</button>
            <button id="quit-run">${t("menu.quit")}</button>
        </div>`;

        let close = document.querySelector('#close-menu');
        let playerMenu = document.querySelector('#player-menu');
        let runMenu = document.querySelector('#stats');
        let slotsBtn = document.querySelector('#slots-btn');
        let quitRun = document.querySelector('#quit-run');
        let transferBtn = document.querySelector('#transfer-btn');
        let cloudBtn = document.querySelector('#cloud-btn');
        let volumeSettings = document.querySelector('#volume-btn');
        let langBtn = document.querySelector('#lang-btn');
        let cheatBtn = document.querySelector('#cheat-btn');
        cheatBtn.onclick = function () {
            sfxOpen.play();
            menuModalElement.style.display = "none";
            menuModalElement.innerHTML = "";
            showCheatModal();
        };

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
            let playTime = formatDayTime(player.playtime);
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
                <button id="wipe-btn" style="border-color: #8a2020; color: #ff6b6b;">${t("profile.wipe")}</button>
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
            document.querySelector('#wipe-btn').onclick = function () {
                sfxOpen.play();
                defaultModalElement.innerHTML = `
                <div class="content" id="wipe-tab">
                    <div class="content-head">
                        <h3>${t("profile.wipe")}</h3>
                        <p id="wipe-close"><i class="fa fa-xmark"></i></p>
                    </div>
                    <p>${t("profile.wipeQ")}</p>
                    <div class="button-container">
                        <button id="wipe-confirm" style="border-color: #8a2020; color: #ff6b6b;">${t("profile.wipeGo")}</button>
                        <button id="wipe-cancel">${t("common.cancel")}</button>
                    </div>
                </div>`;
                document.querySelector('#wipe-tab').style.width = "15rem";
                document.querySelector('#wipe-confirm').onclick = function () {
                    this.disabled = true;
                    sfxConfirm.play();
                    wipeAllData();
                };
                const _wipeBack = function () {
                    sfxDecline.play();
                    playerMenu.onclick();
                };
                document.querySelector('#wipe-cancel').onclick = _wipeBack;
                document.querySelector('#wipe-close').onclick = _wipeBack;
            };
        };

        // Parallel run slots: shelve/swap/delete saved runs (max 5)
        slotsBtn.onclick = function () {
            sfxOpen.play();
            showRunSlotsModal();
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

        // Item transfer: player-to-player gifting via Supabase (transfer.js)
        transferBtn.onclick = function () {
            showTransferModal();
        };
        if (typeof updateTransferBadge === "function") updateTransferBadge();

        // Cloud panel: the cloud is the only save store — everything syncs
        // automatically, so this is a status view with a manual push button.
        cloudBtn.onclick = function () {
            sfxOpen.play();
            menuModalElement.style.display = "none";
            defaultModalElement.style.display = "flex";
            const showCloudPanel = (msg) => {
                const lastSync = (typeof __lastCloudSync !== "undefined" && __lastCloudSync)
                    ? new Date(__lastCloudSync).toLocaleTimeString()
                    : t("cloud.never");
                const dirty = (typeof __saveDirty !== "undefined" && __saveDirty);
                defaultModalElement.innerHTML = `
                <div class="content" id="cloud-tab">
                    <div class="content-head">
                        <h3>${t("cloud.title")}</h3>
                        <p id="cloud-close"><i class="fa fa-xmark"></i></p>
                    </div>
                    <p class="legacy-hint">${t("cloud.auto")}</p>
                    <p class="legacy-hint">${tParams("cloud.lastSync", { t: lastSync })}${dirty ? ` · ${t("cloud.dirty")}` : ""}</p>
                    <p id="cloud-status" class="legacy-hint">${msg || ""}</p>
                    <div class="button-container">
                        <button id="cloud-save">${t("cloud.saveNow")}</button>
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
                    saveData();
                    try {
                        await cloudSave();
                        showCloudPanel(t("cloud.saved"));
                    } catch (e) {
                        showCloudPanel(t("cloud.fail"));
                    }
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
    }; // end proceed()

    const bootEl = document.querySelector("#boot-screen");
    const bootMsg = document.querySelector("#boot-msg");
    const bootBtn = document.querySelector("#boot-retry");
    const boot = async () => {
        if (bootEl) bootEl.style.display = "flex";
        if (bootBtn) { bootBtn.style.display = "none"; bootBtn.textContent = t("boot.retry"); }
        if (bootMsg) bootMsg.textContent = t("boot.checking");
        try {
            const found = await cloudLoad();
            if (found) hydrateGameState();
            proceed();
        } catch (e) {
            // proceed() may have hidden the boot screen before throwing —
            // without re-showing it the retry UI exists but stays invisible,
            // leaving a dead title screen with no explanation.
            console.error("boot failed", e);
            if (bootEl) bootEl.style.display = "flex";
            if (bootMsg) bootMsg.textContent = t("boot.fail");
            if (bootBtn) { bootBtn.style.display = ""; bootBtn.onclick = () => { sfxConfirm.play(); boot(); }; }
        }
    };
    if (window.__cloudDisabled) { proceed(); return; }
    boot();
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
            resetRoomKillQuota();
            // Cap derives from position (next bossEvery boundary, min 100) —
            // starting above the NG+ threshold must not stall the floor
            const _lim = ((typeof BAL !== "undefined" && BAL.limits) || {});
            const _be = _lim.bossEvery ?? 10;
            dungeon.progress.floorLimit = Math.max(_lim.floorLimit ?? 100, Math.ceil(dungeon.progress.floor / _be) * _be);
            dungeon.curseBand = undefined;
            dungeon.settings.enemyScaling = bandCurseScaling(diffTierOfFloor(dungeon.progress.floor));
            dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
            dungeon.warhornCd = 0;
            saveData();
        }
        loadDungeonProgress();
        updateSettingsButton();
    }
    if (player.inCombat) {
        // Restore the in-progress enemy, but only if the save actually contains
        // a combat-ready enemy — JSON.parse("null") or a partial object would
        // otherwise null out `enemy` and crash every combat code path.
        let restored = false;
        try {
            const _snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
            const savedEnemy = JSON.parse(_snap.enemyData);
            const es = savedEnemy && savedEnemy.stats;
            const rw = savedEnemy && savedEnemy.rewards;
            if (es && typeof es === "object" && savedEnemy.image && typeof savedEnemy.image === "object"
                && typeof savedEnemy.image.name === "string" && savedEnemy.image.name.length > 0
                && rw && typeof rw === "object"
                && Number.isFinite(es.hp) && es.hp > 0 && Number.isFinite(es.hpMax) && es.hpMax > 0
                && es.atkSpd > 0 && es.atk >= 0 && es.def >= 0
                && Number.isFinite(rw.exp) && Number.isFinite(rw.gold)) {
                es.hpPercent = Math.round((es.hp / es.hpMax) * 100);
                enemy = savedEnemy;
                restored = true;
            }
        } catch (e) {}
        if (restored) {
            // runLoad keeps the loader up for 1s — starting combat immediately
            // would let enemy/ally attack timers fire while the player is
            // still blind. Delay the restore to match the loader reveal.
            setTimeout(() => {
                if (!player.inCombat) return;
                showCombatInfo();
                startCombat(bgmBattleMain);
            }, 1000);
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

// Save all the data into the in-memory snapshot — the cloud (cloud_save.js)
// is the only persistent home for game state; localStorage keeps settings
// and credentials only.
const saveData = () => {
    if (window.__wiping) return;
    // Serialization can throw on hostile/circular state — a failed save must
    // not break the game loop (combat, events, level-ups all call this).
    try {
        if (player && typeof __gameSnapshot !== "undefined" && __gameSnapshot) {
            __gameSnapshot.playerData = JSON.stringify(player);
            __gameSnapshot.dungeonData = JSON.stringify((() => {
                // Strip loot-panel presentation HTML from the persisted copy only:
                // drop panels (stat lines with inline SVG + super-affix dust) exceed
                // the server backlog cap (2000 chars/entry) — every save after a
                // super drop was silently rejected. Live DOM keeps full panels;
                // reloaded logs show the text without the panel (acceptable).
                const cut = (s) => {
                    const i = typeof s === "string" ? s.indexOf('<div class="primary-panel loot-drop-panel') : -1;
                    return i === -1 ? s : s.slice(0, i);
                };
                return Array.isArray(dungeon.backlog) && dungeon.backlog.some(s => typeof s === "string" && s.includes("loot-drop-panel"))
                    ? Object.assign({}, dungeon, { backlog: dungeon.backlog.map(cut) })
                    : dungeon;
            })());
            // Write enemyData only when a real enemy is live — the eval-time
            // placeholder (name null) would clobber the in-combat enemy that
            // enterDungeon restores from the cloud-loaded snapshot.
            if (enemy && enemy.name != null) __gameSnapshot.enemyData = JSON.stringify(enemy);
            if (typeof markSaveDirty === "function") markSaveDirty();
        }
        // Volume is a device preference, not progress — stays local
        localStorage.setItem("volumeData", JSON.stringify(volume));
    } catch (e) {}
}

// Persist state when the page is hidden/closed — mobile browsers suspend
// timers, so the throttled periodic save may not run before unload.
// cloud_save.js owns the keepalive push (it calls saveData itself); this is
// just the local flush.
document.addEventListener("visibilitychange", () => { if (document.hidden) saveData(); });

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
    // MUSCLE HEAD (affix): max HP +X% — the damage bonus lives in dealPlayerDamage
    const _muscleHp = (player.equippedStats && player.equippedStats.muscleHead) || 0;
    if (_muscleHp > 0) player.stats.hpMax = Math.round(player.stats.hpMax * (1 + _muscleHp / 100));
    // Glass Cannon: -25% max HP is baked into baseStats.hp at creation —
    // applying it again here would double-dip (-44%).
    // Level-up ATK+ raises the ATK stat itself; equipment ATK% stays a combat damage multiplier
    player.stats.atk = Math.round(playerAtkBase * (1 + (player.bonusStats.atk || 0) / 100) + player.equippedStats.atk);
    player.stats.def = Math.round(playerDefBase * (1 + (player.bonusStats.def + eqDefPct) / 100) + player.equippedStats.def);
    player.stats.atkSpd = (playerAtkSpdBase + playerAtkSpdBase * (player.bonusStats.atkSpd / 100)) + equipmentAtkSpd;
    player.stats.vamp = Math.max(0, playerVampBase + player.bonusStats.vamp + player.equippedStats.vamp);
    player.stats.critRate = Math.min(((typeof BAL !== "undefined" && BAL.critRateCap) || 100), Math.max(0, playerCRateBase + player.bonusStats.critRate + player.equippedStats.critRate));
    // critDmg capped so crits stay the "big hit" layer
    // instead of an unbounded one-shot multiplier
    player.stats.critDmg = Math.min((((typeof BAL !== "undefined" && BAL.misc) || {}).critDmgCap ?? 400), Math.max(0, playerCDmgBase + player.bonusStats.critDmg + player.equippedStats.critDmg));
    // Dodge: player-only stat — enemies have no dodge/accuracy, so player
    // dodge rolls raw at the roll site (75% cap).
    player.stats.dodge = Math.max(0, (player.baseStats.dodge || 0) + (player.bonusStats.dodge || 0) + (player.equippedStats.dodge || 0));
    // Devastator: attack speed penalty (balance.js: skills.devastator)
    if ((player.skills || []).includes("Devastator")) player.stats.atkSpd = player.stats.atkSpd * (1 - (((typeof BAL !== "undefined" && BAL.skills) || {}).devastator?.spd ?? 30) / 100);

    // Caps attack speed to 3; floors keep corrupted saves from producing
    // non-positive attack intervals (1000/atkSpd -> negative/Infinity timeout)
    const _pAtkSpd = ((typeof BAL !== "undefined" && BAL.playerAtkSpd) || {});
    // OVERDRIVE (super): the attack speed ceiling itself rises by +1 (cap 3 -> 4)
    const _spdCap = (_pAtkSpd.cap ?? 3) + (((player.equippedStats && player.equippedStats.saSpdOver) > 0) ? 1 : 0);
    if (player.stats.atkSpd > _spdCap) {
        player.stats.atkSpd = _spdCap;
    }
    player.stats.atkSpd = Math.max(Math.max(0.01, _pAtkSpd.floor ?? 0.1), player.stats.atkSpd);
    // CANNON (super): attack speed pinned at 0.1 — ability damage +50% is the tradeoff
    if ((player.equippedStats && player.equippedStats.saSlowPower) > 0) player.stats.atkSpd = 0.1;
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
    // Crystal Ward stash: shared across slots — withdrawn manually, never auto-returned
    player.wardedItems = player.wardedItems || [];
    player.reviveUsedBands = {};
    player.inventory.equipment = [];
    player.equipped = [];
    // Crystal Ward: the stash is a shared pool across all dungeon slots —
    // gear stays banked until manually withdrawn from the inventory modal.
    applyEquipmentStats();
    player.stats.hp = player.stats.hpMax;
    // NG+ cycle count is per-run: a new run starts back at NORMAL+ progression
    player.ngPlus = 0;
    // New run starts at the selected difficulty's band head (NORMAL=1 ... OMEGA=91)
    dungeon.progress.floor = diffStartFloor(playerDiffTier());
    const _lim = ((typeof BAL !== "undefined" && BAL.limits) || {});
    const _be = _lim.bossEvery ?? 10;
    dungeon.progress.floorLimit = Math.max(1, _lim.floorLimit ?? 100, Math.ceil(dungeon.progress.floor / _be) * _be);
    dungeon.progress.room = 1;
    dungeon.replayFloor = 0;
    resetRoomKillQuota();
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
    dungeon.warhornCd = 0;
    delete player.allocated;
    dungeon.backlog.length = 0;
    dungeon.action = 0;
    dungeon.statistics.runtime = 0;
    combatBacklog.length = 0;
    // Quit/import can reach here without endCombat — stop live combat timers
    // and clear combat flags so nothing leaks into the next run.
    if (typeof stopCombatTimers === "function") stopCombatTimers();
    enemyDead = false;
    playerDead = false;
    endCombatAction = null;
    if (typeof syncDungeonActivityGlow === "function") syncDungeonActivityGlow();
    if (typeof newItemUids !== "undefined") newItemUids.clear();
    if (typeof _lastHeaderGold !== "undefined") {
        _lastHeaderGold = null;
        _lastHeaderCrystals = null;
        _lastHeaderKey = null;
        _lastCombatExpPct = null;
    }
    saveData();
}

// ===== Parallel run slots (同時探索) =====
// Up to RUN_SLOT_MAX shelved runs live on player.dungeonSlots as
// { dungeon, player, savedAt } and persist inside playerData. Only
// run-scoped player fields travel with a slot — gold/crystals/consumables/
// warded stash stay shared. Swap semantics: the live run takes the freed
// slot position.
const RUN_SLOT_MAX = 5;
const RUN_SLOT_FIELDS = [
    "lvl", "exp", "skills", "stats", "baseStats", "bonusStats", "equipped",
    "abilityCharges", "abilityCds", "combatBuffs", "blessing", "ngPlus",
    "reviveUsedBands", "shield", "tempStats", "allocated", "abilityRanks", "hate",
];
// Combat-scoped fields are stripped on restore — slots only exist outside fights.
const RUN_SLOT_COMBAT_FIELDS = ["supporter", "inCombat", "invulnUntil", "invulnTrueUntil", "openerReady", "hunterStacks", "momentumStacks", "surgeNext", "hot", "adrenalineUsed", "secondWindUsed", "burstStacks", "bladeDanceStacks", "abilityRecs", "chargeBrakeStacks", "chargeBrakeEmpowered", "decoyReady", "durabilityCur", "trenchCur"];

const snapshotRunState = () => {
    const p = {};
    for (const k of RUN_SLOT_FIELDS) {
        if (player[k] !== undefined) p[k] = JSON.parse(JSON.stringify(player[k]));
    }
    p._equipment = JSON.parse(JSON.stringify(player.inventory.equipment || []));
    return p;
};

const restoreRunState = (p) => {
    for (const k of RUN_SLOT_FIELDS) {
        if (p && p[k] !== undefined) player[k] = JSON.parse(JSON.stringify(p[k]));
        else delete player[k];
    }
    player.inventory.equipment = (p && Array.isArray(p._equipment)) ? p._equipment.slice() : [];
    for (const k of RUN_SLOT_COMBAT_FIELDS) delete player[k];
    applyEquipmentStats();
};

// Reward-claim pending (endCombatAction) counts as combat for the same
// reason — a shelved run must never capture a live or half-dead enemy.
const runSlotBlocked = () => !!(player.inCombat || (typeof endCombatAction !== "undefined" && endCombatAction));

// Warded gear in an abandoned slot joins the shared stash — same "warded
// items survive the end of a run" rule as quit/death.
const collectSlotWarded = (sp) => {
    const wards = [];
    for (const it of ((sp && sp.equipped) || [])) if (it && it.warded) wards.push(JSON.stringify(it));
    for (const s of ((sp && sp._equipment) || [])) {
        try { const it = JSON.parse(s); if (it && it.warded) wards.push(s); } catch (e) {}
    }
    player.wardedItems = (player.wardedItems || []).concat(wards);
};

// Swap into slot i: the live run is shelved into position i, the slot's
// dungeon+player state is restored. Snapshot injection reuses
// initialDungeonLoad's full migration path (field normalization + timers +
// dungeon UI refresh). Warded gear joins the shared stash BEFORE the snapshot
// — same rule as stashRunToSlot/death/quit: warded items are account-shared,
// so they must never sit invisible inside a paused run. Legacy pre-fix slots
// self-heal the next time they are shelved.
const swapToSlot = (i) => {
    const slots = player.dungeonSlots;
    const target = slots && slots[i];
    if (!target || runSlotBlocked()) return false;
    stashWardedItems();
    slots[i] = { dungeon: JSON.parse(JSON.stringify(dungeon)), player: snapshotRunState(), savedAt: Date.now() };
    globalThis.__gameSnapshot = globalThis.__gameSnapshot || {};
    __gameSnapshot.dungeonData = JSON.stringify(target.dungeon);
    restoreRunState(target.player);
    initialDungeonLoad();
    playerLoadStats();
    bgmDungeon.play();
    saveData();
    return true;
};

// Shelve the live run and start fresh: Crystal Ward gear joins the shared
// stash BEFORE the snapshot (it belongs to the stash, not the shelved run),
// then progressReset builds the fresh-run state exactly like a quit does.
const stashRunToSlot = () => {
    if (runSlotBlocked() || (player.dungeonSlots || []).length >= RUN_SLOT_MAX) return false;
    stashWardedItems();
    player.dungeonSlots.push({ dungeon: JSON.parse(JSON.stringify(dungeon)), player: snapshotRunState(), savedAt: Date.now() });
    progressReset();
    saveData();
    return true;
};

const deleteRunSlot = (i) => {
    const slots = player.dungeonSlots;
    if (!slots || !slots[i] || runSlotBlocked()) return;
    collectSlotWarded(slots[i].player);
    slots.splice(i, 1);
    saveData();
};

const showRunSlotsModal = () => {
    menuModalElement.style.display = "none";
    defaultModalElement.style.display = "flex";
    const slots = player.dungeonSlots || [];
    const blocked = runSlotBlocked();
    const rows = slots.map((s, i) => {
        const d = (s && s.dungeon) || {};
        const sp = (s && s.player) || {};
        const f = (d.progress && d.progress.floor) || "?";
        const kills = (d.statistics && d.statistics.kills) || 0;
        const rt = (d.statistics && d.statistics.runtime) || 0;
        const when = s.savedAt ? new Date(s.savedAt).toLocaleString() : "";
        return `<div class="slot-row">
            <div class="slot-info">
                <p>${t("slots.slot")} ${i + 1} — ${t("dgn.floor")} ${f} / Lv.${sp.lvl || 1}</p>
                <p class="slot-sub">${t("run.kills")} ${nFormatter(kills)} · ${formatDayTime(rt)}${when ? ` · ${t("slots.savedAt")} ${when}` : ""}</p>
            </div>
            <div class="slot-ops">
                <button class="slot-swap" data-i="${i}" ${blocked ? "disabled" : ""}>${t("slots.swap")}</button>
                <button class="slot-del" data-i="${i}" ${blocked ? "disabled" : ""}>${t("slots.delete")}</button>
            </div>
        </div>`;
    }).join("");
    defaultModalElement.innerHTML = `
    <div class="content" id="slots-tab">
        <div class="content-head">
            <h3>${t("slots.title")}</h3>
            <p id="slots-close"><i class="fa fa-xmark"></i></p>
        </div>
        ${blocked ? `<p class="legacy-hint">${t("slots.inCombat")}</p>` : ""}
        ${rows || `<p class="legacy-hint">${t("slots.empty")}</p>`}
        <p class="legacy-hint">${t("slots.hint")}</p>
        <div class="button-container">
            <button id="slots-new" ${(blocked || slots.length >= RUN_SLOT_MAX) ? "disabled" : ""}>${slots.length >= RUN_SLOT_MAX ? tParams("slots.full", { n: RUN_SLOT_MAX }) : t("slots.new")}</button>
        </div>
    </div>`;
    document.querySelector("#slots-tab").style.width = "20rem";
    document.querySelector("#slots-close").onclick = function () {
        sfxDecline.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        menuModalElement.style.display = "flex";
    };
    defaultModalElement.querySelectorAll(".slot-swap").forEach(el => {
        el.onclick = function () {
            const i = Number(el.dataset.i);
            if (!swapToSlot(i)) { sfxDeny.play(); return; }
            sfxConfirm.play();
            // Fully back to the dungeon: the restored run starts paused, the
            // player resumes via the explore button like any reload.
            defaultModalElement.style.display = "none";
            defaultModalElement.innerHTML = "";
            menuModalElement.innerHTML = "";
            let dimDungeon = document.querySelector('#dungeon-main');
            dimDungeon.style.filter = "brightness(100%)";
        };
    });
    // Delete is a run wipe — two-step confirm inside the row.
    defaultModalElement.querySelectorAll(".slot-del").forEach(el => {
        el.onclick = function () {
            if (el.dataset.armed) {
                sfxConfirm.play();
                deleteRunSlot(Number(el.dataset.i));
                showRunSlotsModal();
            } else {
                sfxOpen.play();
                el.dataset.armed = "1";
                el.textContent = t("slots.delConfirm");
            }
        };
    });
    const newBtn = document.querySelector("#slots-new");
    if (newBtn) newBtn.onclick = function () {
        sfxConfirm.play();
        if (!stashRunToSlot()) return;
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
    };
};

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
                        // dungeon isn't normalized until enterDungeon — read
                        // cleared floors straight from the save snapshot here
                        let cleared = {};
                        try {
                            const _snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
                            cleared = (JSON.parse(_snap.dungeonData || "null") || {}).clearedFloors || {};
                        } catch (e) {}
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
                restartCssAnim(document.getElementById(e), "alloc-bump");
                restartCssAnim(document.querySelector(`#${stat}Allo`), "num-pop");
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
                restartCssAnim(document.getElementById(e), "alloc-bump");
                restartCssAnim(document.querySelector(`#${stat}Allo`), "num-pop");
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
    // player.autoPilot is vestigial (the paid rescue/auto-gear system was
    // removed): old saves may still carry the field — it is simply ignored
    if (player.tempStats == undefined || typeof player.tempStats !== "object") {
        player.tempStats = {};
    }
    player.tempStats.atk = player.tempStats.atk || 0;
    player.tempStats.atkSpd = player.tempStats.atkSpd || 0;
    // Defaults for fields dereferenced unconditionally elsewhere (old/imported saves)
    if (!player.bonusStats || typeof player.bonusStats !== "object") {
        player.bonusStats = { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 0, dodge: 0 };
    }
    // Partial bonusStats (old saves) would NaN-poison stats on the next level-up
    for (const k of ["hp", "atk", "def", "atkSpd", "vamp", "critRate", "critDmg", "thorns", "nAtk", "dodge"]) {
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
        player.baseStats = { hp: 100, atk: 10, def: 5, atkSpd: 1, critRate: 5, critDmg: 150, vamp: 0, dodge: 0 };
    }
    if (!Number.isFinite(player.baseStats.dodge)) player.baseStats.dodge = 0;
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
    // Parallel-run slots: keep only entries with a usable dungeon object and
    // a run-state payload; anything malformed is dropped rather than carried.
    if (!Array.isArray(player.dungeonSlots)) {
        player.dungeonSlots = [];
    } else {
        player.dungeonSlots = player.dungeonSlots.filter(s =>
            s && typeof s === "object"
            && s.dungeon && typeof s.dungeon === "object" && !Array.isArray(s.dungeon)
            && s.dungeon.progress && Number.isFinite(s.dungeon.progress.floor)
            && s.player && typeof s.player === "object"
            && s.player.stats && typeof s.player.stats === "object"
            && s.player.baseStats && typeof s.player.baseStats === "object").slice(0, RUN_SLOT_MAX);
    }
    if (player.difficulty == undefined) {
        player.difficulty = "normal";
    }
    normalizeLoginBonus();
    // Persist the derived difficulty unlock onto the player: saves from before
    // maxDiffTier existed derive it from dungeon.clearedTiers, but the boss
    // kill only writes it when the derivation doesn't already cover the tier —
    // keeping the player-side copy current makes the unlock survive even if
    // the dungeon meta is lost.
    if (!Number.isFinite(player.maxDiffTier)) player.maxDiffTier = 0;
    player.maxDiffTier = Math.max(0, Math.min(DIFFICULTY_TIERS.length - 1, Math.floor(player.maxDiffTier)));
    if (typeof maxDiffTier === "function") {
        const derivedTier = maxDiffTier();
        if (derivedTier > player.maxDiffTier) {
            player.maxDiffTier = derivedTier;
        }
    }
    if (player.cls == undefined) {
        player.cls = "warrior";
    }
    // Transfer ID: the secret is the only proof of ownership, so never wipe
    // the object wholesale — sanitize field by field instead
    if (player.transfer != undefined) {
        if (typeof player.transfer !== "object" || player.transfer === null) {
            delete player.transfer;
        } else {
            if (player.transfer.id != null && (typeof player.transfer.id !== "string" || !/^[a-z0-9_-]{3,16}$/.test(player.transfer.id))) {
                player.transfer.id = null;
                player.transfer.registered = false;
            }
            if (player.transfer.secret != null && typeof player.transfer.secret !== "string") {
                player.transfer.secret = null;
                player.transfer.registered = false;
            }
            player.transfer.registered = player.transfer.registered === true;
            // Strict booleans: a truthy non-boolean saveLinked would display
            // "recovery armed" while suppressing the boot self-heal — the
            // exact failure class the link status exists to prevent
            player.transfer.saveLinked = player.transfer.saveLinked === true;
            player.transfer.taken = player.transfer.taken === true;
        }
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
    { const _cryCap = ((typeof BAL !== "undefined" && BAL.crystals) || {}).cap ?? 9999; if (player.crystals > _cryCap) player.crystals = _cryCap; }
    player.lvl = Math.max(1, Math.floor(Number(player.lvl) || 1));
    // persist=false for per-tick combat callers: they run several times a
    // second and a full snapshot serialize each time thrashes mobile main threads.
    if (persist) saveData();
}
