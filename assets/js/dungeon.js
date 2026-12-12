const dungeonActivity = document.querySelector("#dungeonActivity");
const dungeonSettingsBtn = document.querySelector("#dungeonSettings");
const dungeonAction = document.querySelector("#dungeonAction");
const dungeonTime = document.querySelector("#dungeonTime");
const floorCount = document.querySelector("#floorCount");
const roomCount = document.querySelector("#roomCount");
let dungeonTimer = null;
let playTimer = null;

let dungeon = {
    progress: {
        floor: 1,
        room: 1,
        floorLimit: Math.max(1, ((typeof BAL !== "undefined" && BAL.limits) || {}).floorLimit ?? 100),
        roomLimit: Math.max(1, ((typeof BAL !== "undefined" && BAL.limits) || {}).roomLimit ?? 10),
        // Kill quota gating the door: kill roomKillReq foes to open the way
        // (req 0 = no quota, used by the exempt boss room)
        roomKills: 0,
        roomKillReq: 3,
    },
    clearedFloors: {},
    replayFloor: 0,
    warhorn: { hp: 0, atk: 0, def: 0 },
    settings: {
        enemyBaseLvl: 1,
        enemyLvlGap: 5,
        enemyBaseStats: 1,
        enemyScaling: 1.1,
    },
    status: {
        exploring: false,
        paused: true,
        event: false,
    },
    statistics: {
        kills: 0,
        runtime: 0,
        items: 0,
        goldEarned: 0,
        damageTaken: 0,
    },
    backlog: [],
    action: 0,
};

// Hydrate the save from __gameSnapshot (the in-memory store cloudsave.js
// fills on boot — localStorage no longer holds game state). Called once per
// load before the title screen shows: title-screen actions can legitimately
// call saveData before the run starts, and saving the empty shell would
// erase clearedTiers/clearedFloors.
// Skip when no player exists: corrupt playerData is dropped so a fresh
// character can start over, and that fresh start must not inherit the
// orphaned dungeon progress (the first saveData writes the shell instead).
const hydrateDungeon = () => {
    try {
        const snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
        const savedDungeon = JSON.parse(snap.dungeonData);
        if (player && savedDungeon && typeof savedDungeon === "object" && !Array.isArray(savedDungeon)) {
            dungeon = savedDungeon;
        }
    } catch (e) {}
};

// ===== Dungeon Setup =====
// Enables start and pause on button click
dungeonActivity.addEventListener('click', function () {
    dungeonStartPause();
});

// ========== Floor Replay (mid-run toggle) ==========
// Button next to pause: opens a picker for the floor to loop (or Off).
// Replay state lives on dungeon.replayFloor; preReplayFloor remembers the
// floor you were on when replay was enabled so turning it off can return.
const updateSettingsButton = () => {
    if (!dungeonSettingsBtn) return;
    dungeonSettingsBtn.textContent = t("dgn.settingsBtn");
    const rf = dungeon.replayFloor || 0;
    dungeonSettingsBtn.classList.toggle("on", autoExplore.on || rf > 0);
    // .on shows SOMETHING is active but not what — the title says which
    const parts = [];
    if (rf > 0) parts.push(`${t("run.replay")} ${rf}`);
    if (autoExplore.on) parts.push(t("dgn.autoTitle"));
    dungeonSettingsBtn.title = parts.join(" / ");
};

// Exploration settings: floor replay picker + auto-explore controls, one modal
const showDungeonSettingsModal = () => {
    // Can't switch floors mid-fight. A pending decision panel is allowed:
    // confirming a floor change abandons it (see applyReplayFloor).
    if (player.inCombat) {
        sfxDeny.play();
        return;
    }
    sfxOpen.play();
    dungeon.status.exploring = false;
    const dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(50%)";
    defaultModalElement.style.display = "flex";

    const plans = autoPlans();
    const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const gemIcon = '<i class="fas fa-gem" style="color:#7ec8e3"></i>';
    // Body re-renders after a floor switch so the "current floor" option
    // label and the floor list never go stale
    const render = () => {
        const curFloor = dungeon.progress.floor;
        const floors = Object.keys(dungeon.clearedFloors || {}).map(Number).filter(f => f !== curFloor).sort((a, b) => a - b);
        const pendingLv = (player.exp && player.exp.lvlGained) || 0;
        defaultModalElement.innerHTML = `
    <div class="content">
        <div class="content-head">
            <h3>${t("dgn.settingsTitle")}</h3>
            <p id="dset-close"><i class="fa fa-xmark"></i></p>
        </div>
        <p class="dset-sec">${t("run.replay")}</p>
        <select id="dset-replay" class="dset-sel">
            <option value="0">${t("run.replayOff")}</option>
            <option value="${curFloor}" ${curFloor === dungeon.replayFloor ? "selected" : ""}>${tParams("dgn.replayCurrent", { floor: curFloor })}</option>
            ${floors.map(f => `<option value="${f}" ${f === dungeon.replayFloor ? "selected" : ""}>${t("dgn.floor")} ${f}</option>`).join("")}
        </select>
        <p class="dset-sec">${t("dgn.autoTitle")}</p>
        <p class="legacy-hint">${t("dgn.autoCost")}</p>
        <p class="legacy-hint">${tParams("dgn.autoStatus", { t: fmtSec(autoExplore.credit) })}</p>
        <div class="dset-plans">
            ${plans.map((p, i) => `<button class="dset-buy" data-i="${i}" ${(player.crystals || 0) < p.cost ? "disabled" : ""}>${gemIcon} ${p.cost} — ${tParams("dgn.autoPlan", { min: p.min })}</button>`).join("")}
        </div>
        <div class="row auto-opt-row">
            <p>${t("dgn.autoAbility")}</p>
            <input type="checkbox" id="dset-ability" ${autoExplore.ability !== false ? "checked" : ""}>
        </div>
        ${(() => {
            const ap = player.autoPilot || { armed: false, lastBuy: "" };
            const cost = pilotCfg().cost ?? 50;
            if (ap.armed) return '<div class="row auto-opt-row"><p>' + t("dgn.pilotLabel") + '</p><p class="dset-armed">' + t("dgn.pilotArmed") + '</p></div>';
            const why = ap.lastBuy === todayStr() || (player.crystals || 0) < cost ? "disabled" : "";
            return '<div class="row auto-opt-row"><p>' + t("dgn.pilotLabel") + '</p><button id="dset-pilot" ' + why + '>' + gemIcon + ' ' + cost + '</button></div>';
        })()}
        ${pendingLv > 0 ? `<div class="row auto-opt-row"><p>${tParams("dgn.autoPendingLv", { n: pendingLv })}</p><button id="dset-allocate">${t("dgn.autoAllocate")}</button></div>` : ""}
        <div class="button-container">
            ${autoExplore.on ? `<button id="dset-toggle">${t("dgn.autoStop")}</button>`
                : autoExplore.credit > 0 ? `<button id="dset-toggle">${tParams("dgn.autoStart", { t: fmtSec(autoExplore.credit) })}</button>` : ""}
        </div>
    </div>`;
        document.querySelector("#dset-close").onclick = () => { sfxDecline.play(); close(); };
        document.querySelector("#dset-replay").onchange = function () {
            applyReplayFloor(Number(this.value) || 0);
            render();
        };
        document.querySelector("#dset-ability").onchange = function () {
            autoExplore.ability = this.checked;
            saveAuto();
        };
        const pilotBtn = document.querySelector("#dset-pilot");
        if (pilotBtn) pilotBtn.onclick = () => { if (buyAutoPilot()) { sfxConfirm.play(); render(); } };
        const alloc = document.querySelector("#dset-allocate");
        if (alloc) alloc.onclick = () => { sfxConfirm.play(); close(); lvlupPopup(); };
        document.querySelectorAll(".dset-buy").forEach(b => {
            b.onclick = () => { if (buyAutoPlan(Number(b.dataset.i))) { sfxConfirm.play(); render(); } };
        });
        const tgl = document.querySelector("#dset-toggle");
        if (tgl) tgl.onclick = () => {
            if (setAutoExplore(!autoExplore.on)) { sfxConfirm.play(); close(); }
        };
    };
    const close = () => {
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        // Keep the dim if auto-resolve just engaged a battle (combat owns it)
        dimDungeon.style.filter = player.inCombat ? "brightness(50%)" : "brightness(100%)";
        continueExploring();
    };
    render();
};

dungeonSettingsBtn.addEventListener('click', function () {
    showDungeonSettingsModal();
});

const applyReplayFloor = (v) => {
    const wasReplay = (dungeon.replayFloor || 0) > 0;
    if (v > 0) {
        // Remember where normal progression was before the first replay jump
        if (!wasReplay && dungeon.preReplayFloor == null) {
            dungeon.preReplayFloor = dungeon.progress.floor;
        }
        dungeon.replayFloor = v;
        dungeon.progress.floor = v;
        dungeon.progress.room = 1;
        resetRoomKillQuota();
        addDungeonLog(tParams("dgn.log.replayOn", { floor: v }));
    } else {
        dungeon.replayFloor = 0;
        if (dungeon.preReplayFloor != null) {
            dungeon.progress.floor = dungeon.preReplayFloor;
            dungeon.progress.room = 1;
            resetRoomKillQuota();
            delete dungeon.preReplayFloor;
            addDungeonLog(tParams("dgn.log.replayOffResume", { floor: dungeon.progress.floor }));
        } else {
            addDungeonLog(t("dgn.log.replayOff"));
        }
    }
    // The replayOn/replayOff log above re-rendered the dungeon log, which
    // stripped any pending decision panel — so the event must be abandoned
    // even when floor/replay ended up unchanged, or it would soft-lock.
    if (dungeon.status.event) {
        dungeon.status.event = false;
        dungeon.action = 0;
        autoChoice = null;
        autoChoiceAt = 0;
    }
    loadDungeonProgress();
    updateSettingsButton();
    saveData();
};

// ========== Auto-explore (prepaid crystal time) ==========
// autoExplore is a SETTINGS blob (localStorage "autoExplore", like
// battleSpeed) — never part of the validated save. Cost model: plan packs
// buy minutes of ACTIVE exploring upfront (credit = remaining paid secs).
// Pausing (exploring=false) pauses the meter; at 0 credit auto stops.
let autoExplore = { on: false, credit: 0, ability: true };
// Which live button auto would press on the pending decision panel —
// set by each event branch; consumed once then cleared.
let autoChoice = null;
// When the pending choice was created — the auto press waits at least
// BAL.auto.pressDelayMs so the panel is visible before it resolves.
let autoChoiceAt = 0;
const setAutoChoice = (sel) => { autoChoice = sel; autoChoiceAt = Date.now(); };
const autoCfg = () => ((typeof BAL !== "undefined" && BAL.auto) || {});
const AUTO_LS_KEY = "autoExplore";
const saveAuto = () => {
    try { localStorage.setItem(AUTO_LS_KEY, JSON.stringify({ on: autoExplore.on, credit: autoExplore.credit, ability: autoExplore.ability !== false })); } catch (e) {}
};
const loadAuto = () => {
    try {
        const v = JSON.parse(localStorage.getItem(AUTO_LS_KEY));
        if (v && typeof v === "object") {
            autoExplore.on = !!v.on;
            // Older metered saves carried `secs` = elapsed toward the next
            // hourly charge — their already-paid remainder (hour - secs)
            // converts to credit so no purchased time is lost. Old shape
            // read hourSec from BAL.auto, so honor a stale override here too.
            if (v.credit != null) autoExplore.credit = Math.max(0, Math.floor(Number(v.credit) || 0));
            else if (v.secs != null) {
                const hour = Math.max(1, autoCfg().hourSec ?? 3600);
                autoExplore.credit = Math.max(0, hour - Math.floor(Number(v.secs) || 0));
            }
            autoExplore.ability = v.ability !== false;
            // No paid time left = nothing to auto-run with
            if (autoExplore.on && autoExplore.credit <= 0) autoExplore.on = false;
        }
    } catch (e) {}
};
const AUTO_PLANS_FALLBACK = [ { min: 10, cost: 10 }, { min: 30, cost: 25 }, { min: 60, cost: 50 }, { min: 120, cost: 100 } ];
const autoPlans = () => {
    const p = autoCfg().plans;
    if (!Array.isArray(p)) return AUTO_PLANS_FALLBACK;
    const clean = p.map(x => ({ min: Math.floor(Number(x && x.min)), cost: Math.floor(Number(x && x.cost)) }))
        .filter(x => x.min > 0 && x.cost > 0);
    return clean.length ? clean : AUTO_PLANS_FALLBACK;
};
// Buy a prepaid plan: adds min*60 to credit. Purchase only adds time —
// starting/stopping stays on the toggle. True when the buy went through.
const buyAutoPlan = (i) => {
    const plan = autoPlans()[i];
    if (!plan) return false;
    if ((player.crystals || 0) < plan.cost) { sfxDeny.play(); return false; }
    player.crystals -= plan.cost;
    autoExplore.credit += plan.min * 60;
    addDungeonLog(tParams("dgn.autoBought", { min: plan.min, n: plan.cost }));
    saveAuto();
    saveData();
    return true;
};

// ========== Auto-pilot: paid rescue + auto-gear (one arm per day) ==========
// Arm with crystals; while armed the auto pilot re-equips the best gear on a
// timer and, if HP drops below the flee threshold mid-combat, force-flees
// (ignoring the 60s gate), retreats one floor and KEEPS auto-exploring.
// The rescue consumes the arm — re-arming is gated to one purchase per day.
const pilotCfg = () => ((typeof BAL !== "undefined" && BAL.autoPilot) || {});
const todayStr = () => {
    const dt = new Date();
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
};
const buyAutoPilot = () => {
    const cost = pilotCfg().cost ?? 50;
    const ap = player.autoPilot;
    if (!ap || ap.armed || ap.lastBuy === todayStr() || (player.crystals || 0) < cost) { sfxDeny.play(); return false; }
    player.crystals -= cost;
    ap.armed = true;
    ap.lastBuy = todayStr();
    ap.equipIn = pilotCfg().equipSec ?? 60;
    addDungeonLog(tParams("dgn.pilotBought", { c: cost }));
    saveData();
    return true;
};
const autoPilotRescueCheck = () => {
    const ap = player && player.autoPilot;
    if (!ap || !ap.armed) return;
    if (typeof autoExplore === "undefined" || !autoExplore.on) return;
    if (!player.inCombat || enemyDead || playerDead) return;
    if (combatSpeed() <= 0) return;
    if (ap.noRescueUntil && Date.now() < ap.noRescueUntil) return;
    const hpMax = Math.max(1, player.stats.hpMax || 1);
    if ((player.stats.hp || 0) / hpMax * 100 >= (pilotCfg().fleeHpPct ?? 30)) return;
    // FIRE — consume first so nothing can double-trigger the rescue
    ap.armed = false;
    const fledName = (enemy && enemy.name) || "?";
    fleeCombat();
    if (dungeon.progress.floor > 1) {
        dungeon.progress.floor--;
        if (dungeon.replayFloor > 0) dungeon.replayFloor = dungeon.progress.floor;
        dungeon.progress.room = 1;
        resetRoomKillQuota();
        dungeon.status.event = false;
        dungeon.action = 0;
        autoChoice = null;
        autoChoiceAt = 0;
        loadDungeonProgress();
    }
    addDungeonLog(tParams("dgn.pilotRescue", { name: fledName, floor: dungeon.progress.floor }));
    saveData();
};
// Fast dedicated timer (mirrors autoCast) — a 1s tick can be slower than a
// lethal hit, so the threshold watch must react in combat time
setInterval(autoPilotRescueCheck, pilotCfg().checkMs ?? 250);
// Action line: while auto runs it owns the label (plus pending Lv picks);
// otherwise restore the normal exploring/resting label.
const updateAutoLabel = () => {
    if (!dungeonAction) return;
    if (autoExplore.on && dungeon.status.exploring) {
        const pending = (player && player.exp && player.exp.lvlGained) || 0;
        dungeonAction.innerHTML = t("dgn.autoRunning")
            + (pending > 0 ? ` <span class="auto-lv">${tParams("dgn.autoPendingLv", { n: pending })}</span>` : "");
    } else {
        dungeonAction.innerHTML = dungeon.status.exploring ? t("dgn.exploring") : t("dgn.resting");
    }
};
// Consume a pending decision panel via its stored policy. The inCombat and
// endCombatAction guards matter: status.event stays true through combat AND
// through the post-kill victory-pending window, and clicking/ignoring there
// would open the event gate mid-fight or orphan the claim button.
const autoResolvePending = () => {
    if (!(dungeon.status.event && autoChoice && !player.inCombat && !endCombatAction)) return;
    // Minimum visible time before the auto press. No timers involved — the
    // 1s autoTick re-validates everything, so death/pause mid-wait is safe.
    const wait = Math.max(0, Number(autoCfg().pressDelayMs) || 0);
    if (autoChoiceAt && Date.now() - autoChoiceAt < wait) return;
    const sel = autoChoice;
    autoChoice = null;
    autoChoiceAt = 0;
    const b = document.querySelector(sel);
    if (b && typeof b.onclick === "function") b.onclick();
    else ignoreEvent(); // panel already re-rendered away — abandon safely
};
const setAutoExplore = (on) => {
    if (on) {
        // Starting spends prepaid credit only — buy a plan pack first.
        if (autoExplore.credit <= 0) { sfxDeny.play(); return false; }
        autoExplore.on = true;
        // Resolve a pending panel via policy BEFORE the log line — the
        // addDungeonLog re-render would orphan its buttons
        autoResolvePending();
        addDungeonLog(t("dgn.autoOn"));
    } else {
        if (!autoExplore.on) return true;
        autoExplore.on = false;
        // Abandon a pending decision the same way applyReplayFloor does —
        // logging below re-renders and would soft-lock the orphaned panel
        if (dungeon.status.event && !player.inCombat && !endCombatAction) {
            dungeon.status.event = false;
            dungeon.action = 0;
        }
        autoChoice = null;
        autoChoiceAt = 0;
        addDungeonLog(t("dgn.autoOff"));
        // Level-up picks deferred during auto are offered as one batch now —
        // mid-combat they stay deferred and the next exp gain re-triggers it
        if (player && (player.exp.lvlGained || 0) > 0 && !player.inCombat) lvlupPopup();
    }
    saveAuto();
    saveData();
    updateSettingsButton();
    updateAutoLabel();
    return true;
};
// Runs inside the 1s dungeonCounter tick — state is re-validated every call,
// so no timers can outlive death/pause (quality gate a).
const autoTick = () => {
    if (!autoExplore.on) return;
    if (dungeon.status.exploring && !dungeon.status.paused && !playerDead) {
        autoExplore.credit--;
        if (autoExplore.credit <= 0) {
            autoExplore.credit = 0;
            // Paid time used up — stop rather than auto-charging the wallet
            addDungeonLog(t("dgn.autoExpired"));
            setAutoExplore(false);
            return;
        }
        // persist — same 5s cadence as the throttled saveData above, so a reload loses at most a few seconds of meter
        if (autoExplore.credit % 5 === 0) saveAuto();
        // Auto-pilot gear refresh — counts active exploring seconds only, so
        // pause/death freeze the timer with everything else (quality gate a)
        const _ap = player.autoPilot;
        // Countdown freezes in combat — gear swaps are an exploring-phase
        // activity, so they can neither execute nor charge up mid-fight
        if (_ap && _ap.armed && !player.inCombat) {
            _ap.equipIn = (_ap.equipIn || 60) - 1;
            if (_ap.equipIn <= 0) {
                _ap.equipIn = pilotCfg().equipSec ?? 60;
                if (typeof equipBest === "function") {
                    equipBest(true);
                    // Grace: playerLoadStats clamps hp into a possibly smaller
                    // hpMax — that drop is a gear swap, not a deadly hit, so
                    // the rescue must ignore the threshold briefly
                    _ap.noRescueUntil = Date.now() + 2000;
                }
            }
        }
        // Auto-claim combat victory FIRST — its status.event=true must not
        // trip the panel resolver (the death button stays manual so the
        // player sees the kill log before the run ends)
        if (endCombatAction && !playerDead) {
            const a = endCombatAction;
            endCombatAction = null;
            a();
        }
        autoResolvePending();
    }
    updateAutoLabel();
};

// Sets up the initial dungeon
const initialDungeonLoad = () => {
    // Never stack event timers: a second call would orphan the previous
    // intervals and double the event roll / runtime counter.
    if (dungeonTimer) { clearInterval(dungeonTimer); dungeonTimer = null; }
    if (playTimer) { clearInterval(playTimer); playTimer = null; }
    const _snap = (typeof __gameSnapshot !== "undefined" && __gameSnapshot) || {};
    if (_snap.dungeonData != null) {
        try {
            dungeon = JSON.parse(_snap.dungeonData);
        } catch (e) {
            // Corrupt save: keep the default dungeon object and drop the bad key
            _snap.dungeonData = null;
        }
        // JSON.parse can yield non-objects ("null", 5, "...") — those have no
        // fields to migrate, so start from an empty shell the guards below fill.
        if (!dungeon || typeof dungeon !== "object" || Array.isArray(dungeon)) {
            dungeon = {};
        }
        // Migration defaults: missing fields would soft-lock progression or NaN stats
        if (!dungeon.progress || typeof dungeon.progress !== "object") {
            dungeon.progress = {};
        }
        // Coerce to finite numbers — imported/corrupt saves could carry strings
        const numOr = (v, dflt) => (typeof v === "number" && isFinite(v)) ? v : dflt;
        dungeon.progress.floor = Math.max(1, Math.floor(numOr(dungeon.progress.floor, 1)));
        // floorLimit migrates stale caps: the pre-change 200 default (a save
        // can only hold it before any NG+ kill — each one extends the cap, so
        // ngPlus>0 with a saved 200 is a legit grown cap), or corrupt/misaligned
        // values. The cap must stay aligned to bossEvery boundaries or the
        // cap-boss check floor===floorLimit can never fire (permanent stall).
        const savedFloorLimit = Math.floor(numOr(dungeon.progress.floorLimit, (limitsCfg().floorLimit ?? 100)));
        const _be = Math.max(1, limitsCfg().bossEvery ?? 10);
        // During replay progress.floor is pinned to the replayed floor —
        // base the cap on the real floor kept in preReplayFloor
        const capFloor = Math.max(dungeon.progress.floor, Math.floor(numOr(dungeon.preReplayFloor, 0)));
        const boundaryCap = Math.max(limitsCfg().floorLimit ?? 100, Math.ceil(capFloor / _be) * _be);
        const ngPlus = (typeof player !== "undefined" && player) ? (player.ngPlus || 0) : 0;
        const staleCap = (savedFloorLimit === 200 && ngPlus === 0) || savedFloorLimit < (limitsCfg().floorLimit ?? 100) || savedFloorLimit % _be !== 0;
        dungeon.progress.floorLimit = staleCap ? boundaryCap : Math.max(savedFloorLimit, boundaryCap);
        // roomLimit follows the live balance value (it never changes mid-run)
        dungeon.progress.roomLimit = Math.max(1, Math.floor(numOr(limitsCfg().roomLimit, 10)));
        dungeon.progress.room = Math.min(dungeon.progress.roomLimit, Math.max(1, Math.floor(numOr(dungeon.progress.room, 1))));
        dungeon.warhornCd = Math.max(0, Math.floor(numOr(dungeon.warhornCd, 0)));
        // Kill quota per room (added later — absent in older saves). 0 is only
        // legitimate on the exempt boss room; anything else gets a fresh roll.
        let _killReq = Math.floor(numOr(dungeon.progress.roomKillReq, 0));
        if (dungeon.progress.room >= dungeon.progress.roomLimit) {
            _killReq = 0;
        } else if (_killReq <= 0 || _killReq > 99) {
            _killReq = rollRoomKillReq();
        }
        dungeon.progress.roomKillReq = _killReq;
        dungeon.progress.roomKills = Math.max(0, Math.floor(numOr(dungeon.progress.roomKills, 0)));
        if (_killReq > 0) dungeon.progress.roomKills = Math.min(dungeon.progress.roomKills, _killReq);
        if (!dungeon.settings || typeof dungeon.settings !== "object") {
            dungeon.settings = {};
        }
        dungeon.settings.enemyBaseLvl = Math.max(1, numOr(dungeon.settings.enemyBaseLvl, 1));
        dungeon.settings.enemyLvlGap = Math.max(1, numOr(dungeon.settings.enemyLvlGap, 5));
        dungeon.settings.enemyBaseStats = Math.max(0, numOr(dungeon.settings.enemyBaseStats, 1));
        dungeon.settings.enemyScaling = numOr(dungeon.settings.enemyScaling, bandCurseScaling(diffTierOfFloor(dungeon.progress.floor)));
        if (!dungeon.clearedFloors || typeof dungeon.clearedFloors !== "object" || Array.isArray(dungeon.clearedFloors)) dungeon.clearedFloors = {};
        if (!dungeon.clearedTiers || typeof dungeon.clearedTiers !== "object" || Array.isArray(dungeon.clearedTiers)) dungeon.clearedTiers = {};
        if (dungeon.replayFloor == undefined) dungeon.replayFloor = 0;
        dungeon.replayFloor = Math.max(0, Math.floor(numOr(dungeon.replayFloor, 0)));
        // enemyMultipliers multiplies every enemy stat — corrupt values could
        // produce unkillable (NaN) or free-kill (0) enemies, so clamp to a
        // sane positive band. Absent/legacy saves keep the lazy default in
        // enemy.js (it re-creates the object when undefined).
        if (dungeon.enemyMultipliers != undefined) {
            if (typeof dungeon.enemyMultipliers !== "object" || Array.isArray(dungeon.enemyMultipliers) || dungeon.enemyMultipliers === null) {
                dungeon.enemyMultipliers = undefined;
            } else {
                const _emKeys = ["hp", "atk", "def", "atkSpd", "vamp", "critRate", "critDmg"];
                for (const _k of _emKeys) {
                    const _v = dungeon.enemyMultipliers[_k];
                    dungeon.enemyMultipliers[_k] = (typeof _v === "number" && isFinite(_v)) ? Math.min(100, Math.max(0.1, _v)) : 1;
                }
            }
        }
        // warhorn stat bonuses: additive fractions — finite non-negative, capped
        if (!dungeon.warhorn || typeof dungeon.warhorn !== "object" || Array.isArray(dungeon.warhorn)) {
            dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
        } else {
            for (const _k of ["hp", "atk", "def"]) {
                dungeon.warhorn[_k] = Math.min(10, Math.max(0, numOr(dungeon.warhorn[_k], 0)));
            }
        }
        // Trim legacy saves whose backlog grew unbounded (see addDungeonLog)
        if (Array.isArray(dungeon.backlog) && dungeon.backlog.length > 300) {
            dungeon.backlog = dungeon.backlog.slice(-300);
        } else if (!Array.isArray(dungeon.backlog)) {
            dungeon.backlog = [];
        }
        if (!dungeon.statistics || typeof dungeon.statistics !== "object") {
            dungeon.statistics = {};
        }
        // action drives the room/event roulette — NaN here soft-locks progression
        dungeon.action = numOr(dungeon.action, 0);
        dungeon.statistics.runtime = numOr(dungeon.statistics.runtime, 0);
        dungeon.statistics.kills = numOr(dungeon.statistics.kills, 0);
        dungeon.statistics.items = numOr(dungeon.statistics.items, 0);
        dungeon.statistics.goldEarned = numOr(dungeon.statistics.goldEarned, 0);
        dungeon.statistics.damageTaken = numOr(dungeon.statistics.damageTaken, 0);
        if (dungeon.status == undefined) dungeon.status = {};
        dungeon.status = {
            exploring: false,
            paused: true,
            event: false,
        };
        updateDungeonLog();
    }
    loadDungeonProgress();
    // Auto-explore is a persisted setting (like battleSpeed): the meter and
    // ON state survive reloads, pending choice tokens never do
    autoChoice = null;
    autoChoiceAt = 0;
    loadAuto();
    updateSettingsButton();
    dungeonAction.innerHTML = t("dgn.resting");
    dungeonActivity.innerHTML = t("dgn.explore");
    syncDungeonActivityGlow();
    dungeonTime.innerHTML = formatDayTime(dungeon.statistics.runtime);
    dungeonTimer = setInterval(dungeonEvent, (((typeof BAL !== "undefined" && BAL.tick) || {}).eventMs ?? 667));
    playTimer = setInterval(dungeonCounter, (((typeof BAL !== "undefined" && BAL.tick) || {}).counterMs ?? 1000));
}

// Start and Pause Functionality
const syncDungeonActivityGlow = () => {
    dungeonActivity.classList.toggle("exploring-glow", !dungeon.status.paused);
};
const dungeonStartPause = () => {
    if (!dungeon.status.paused) {
        sfxPause.play();

        dungeonAction.innerHTML = t("dgn.resting");
        dungeonActivity.innerHTML = t("dgn.explore");
        dungeon.status.exploring = false;
        dungeon.status.paused = true;
    } else {
        sfxUnpause.play();

        dungeonAction.innerHTML = t("dgn.exploring");
        dungeonActivity.innerHTML = t("dgn.pause");
        dungeon.status.exploring = true;
        dungeon.status.paused = false;
    }
    syncDungeonActivityGlow();
}

// Counts the total time for the current run and total playtime
const dungeonCounter = () => {
    player.playtime++;
    dungeon.statistics.runtime++;
    dungeonTime.innerHTML = formatDayTime(dungeon.statistics.runtime);
    // Throttle the full-state save: snapshot serializes are cheap but the
    // debounced cloud push they arm isn't free. Everything else calls
    // saveData() on change anyway.
    if (dungeon.statistics.runtime % 5 === 0) saveData();
    autoTick();
}

// Loads the floor and room count
const loadDungeonProgress = () => {
    if (dungeon.progress.room > dungeon.progress.roomLimit) {
        dungeon.progress.room = 1;
        const rf = dungeon.replayFloor || 0;
        if (rf > 0) {
            // Floor replay: loop the chosen cleared floor forever
            dungeon.progress.floor = rf;
            dungeon.loopCycle = (dungeon.loopCycle || 0) + 1;
        } else if (dungeon.progress.floor < dungeon.progress.floorLimit) {
            dungeon.clearedFloors = dungeon.clearedFloors || {};
            dungeon.clearedFloors[dungeon.progress.floor] = true;
            dungeon.progress.floor++;
        } else {
            // On the cap floor without the boss down (e.g. fled the fight):
            // the floor cannot advance — floorLimit only extends on a
            // cap-boss kill (NG+), so this floor is retried.
            dungeon.loopCycle = (dungeon.loopCycle || 0) + 1;
        }
    }
    // Curse is always clamped to the band baseline. The old totem mechanic that
    // could raise enemyScaling mid-run no longer exists, so anything above the
    // baseline is legacy/corrupt state rather than a curse worth preserving.
    const band = diffTierOfFloor(dungeon.progress.floor);
    const bandBase = bandCurseScaling(band);
    if (dungeon.curseBand !== undefined && dungeon.curseBand !== band) {
        dungeon.warhorn = { hp: 0, atk: 0, def: 0 };
        addDungeonLog(t("dgn.log.curseReset"));
    }
    dungeon.settings.enemyScaling = bandBase;
    dungeon.curseBand = band;
    floorCount.innerHTML = `${t("dgn.floor")} ${dungeon.progress.floor}`;
    updateRoomKillLabel();
    updateSettingsButton();
}

// ========== Events in the Dungeon ==========
const dungeonEvent = () => {
    if (dungeon.status.exploring && !dungeon.status.event) {
        // Blacksmith: 3% per action on any floor
        if (blacksmithReady()) { blacksmithEvent(); return; }
        // Treasure Goblin: rare independent roll — a fleeing prize, not a fight you pick
        if (goblinReady()) { goblinEvent(); return; }
        // Challenge Room: 1% per action, never while floor-replaying
        if (challengeReady()) { challengeEvent(); return; }
        dungeon.action++;
        let choices;
        let eventRoll;
        const _evW = (dungeonEventsCfg().weights) || {};
        const _evDefaults = { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1 };
        let eventTypes = [];
        for (const k in _evDefaults) {
            if (k === "warhorn" && warhornCooling()) continue; // fired recently — cooling off
            const n = Math.max(0, Math.round(_evW[k] ?? _evDefaults[k]));
            for (let i = 0; i < n; i++) eventTypes.push(k);
        }
        warhornTickCooldown(); // one roll passes — burn a cooldown charge AFTER the exclusion check
        if (!eventTypes.length) eventTypes.push("nothing");
        // The door only comes after the room's kill quota is met — the boss
        // room (req 0) is exempt. If the pool can't produce a kill at all
        // (event weights misconfigured), open anyway instead of soft-locking.
        const _killable = eventTypes.includes("enemy") || eventTypes.includes("monarch");
        const _req = dungeon.progress.roomKillReq || 0;
        const _doorReady = _req <= 0 || !_killable || (dungeon.progress.roomKills || 0) >= _req;
        if (_doorReady && dungeon.action > 5) {
            eventTypes = ["nextroom"];
        } else if (_doorReady && dungeon.action > 2) {
            eventTypes.push("nextroom");
        }
        const event = eventTypes[Math.floor(Math.random() * eventTypes.length)];

        switch (event) {
            case "nextroom":
                dungeon.status.event = true;
                setAutoChoice("#choice1"); // auto: always enter (mimic/chest/empty roll inside)
                choices = `
                    <div class="decision-panel">
                        <button id="choice1">${t("dgn.c.enter")}</button>
                        <button id="choice2">${t("dgn.c.ignore")}</button>
                    </div>`;
                // The door at the cap room is the boss door; anything else is
                // a normal door (mimic / chest / empty)
                const bossReady = dungeon.progress.room == dungeon.progress.roomLimit;
                if (bossReady) {
                    addDungeonLog(t("dgn.log.bossDoor"), choices);
                } else {
                    addDungeonLog(t("dgn.log.door"), choices);
                }
                document.querySelector("#choice1").onclick = function () {
                    sfxConfirm.play();
                    if (bossReady) {
                        guardianBattle();
                    } else {
                        const _door = (dungeonEventsCfg().door) || {};
                        const _doorPool = [["mimic", _door.mimic ?? 1], ["chest", _door.chest ?? 1], ["empty", _door.empty ?? 1]];
                        const _doorTotal = _doorPool.reduce((s, d) => s + Math.max(0, d[1]), 0);
                        let _dr = Math.random() * _doorTotal;
                        eventRoll = "empty";
                        if (_doorTotal > 0) {
                            for (const d of _doorPool) { _dr -= Math.max(0, d[1]); if (_dr <= 0) { eventRoll = d[0]; break; } }
                        }
                        if (eventRoll == "mimic") {
                            incrementRoom();
                            mimicBattle("door");
                            addDungeonLog(t("dgn.log.advance"));
                        } else if (eventRoll == "chest") {
                            incrementRoom();
                            choices = `
                                <div class="decision-panel">
                                    <button id="choice1">${t("dgn.c.openChest")}</button>
                                    <button id="choice2">${t("dgn.c.ignore")}</button>
                                </div>`;
                            addDungeonLog(t("dgn.log.roomChest"), choices);
                            setAutoChoice("#choice1"); // auto: open the room chest too
                            document.querySelector("#choice1").onclick = function () {
                                chestEvent();
                            }
                            document.querySelector("#choice2").onclick = function () {
                                dungeon.action = 0;
                                ignoreEvent();
                            };
                        } else {
                            dungeon.status.event = false;
                            incrementRoom();
                            addDungeonLog(t("dgn.log.nextRoom"));
                        }
                    }
                };
                document.querySelector("#choice2").onclick = function () {
                    dungeon.action = 0;
                    ignoreEvent();
                };
                break;
            case "treasure":
                dungeon.status.event = true;
                setAutoChoice("#choice1"); // auto: open chests
                choices = `
                    <div class="decision-panel">
                        <button id="choice1">${t("dgn.c.openChest")}</button>
                        <button id="choice2">${t("dgn.c.ignore")}</button>
                    </div>`;
                addDungeonLog(t("dgn.log.chestRoom"), choices);
                document.querySelector("#choice1").onclick = function () {
                    chestEvent();
                }
                document.querySelector("#choice2").onclick = function () {
                    ignoreEvent();
                };
                break;
            case "nothing":
                nothingEvent();
                break;
            case "enemy":
                dungeon.status.event = true;
                setAutoChoice("#choice1"); // auto: always engage
                choices = `
                    <div class="decision-panel">
                        <button id="choice1">${t("dgn.c.engage")}</button>
                        <button id="choice2">${t("dgn.c.flee")}</button>
                    </div>`;
                generateRandomEnemy();
                addDungeonLog(tParams("dgn.log.encounter", { name: enemy.name + enemyModLabel(" omen") }), choices);
                document.querySelector("#choice1").onclick = function () {
                    engageBattle();
                }
                document.querySelector("#choice2").onclick = function () {
                    fleeBattle();
                }
                break;
            case "blessing":
                const _bs = ((typeof BAL !== "undefined" && BAL.blessingSplit) || {});
                const _bsPool = [];
                for (let _i = 0; _i < Math.max(0, Math.round(_bs.offer ?? 1)); _i++) _bsPool.push("offer");
                for (let _i = 0; _i < Math.max(0, Math.round(_bs.nothing ?? 1)); _i++) _bsPool.push("nothing");
                eventRoll = _bsPool.length ? _bsPool[Math.floor(Math.random() * _bsPool.length)] : "nothing";
                if (eventRoll === "offer") {
                    dungeon.status.event = true;
                    setAutoChoice("#choice2"); // auto: never spend gold on blessings silently
                    blessingValidation();
                    const _bl = blessingCfg();
                    let cost = player.blessing * ((_bl.costScale ?? 500) * (player.blessing * (_bl.costRate ?? 0.5))) + (_bl.costBase ?? 750);
                    choices = `
                        <div class="decision-panel">
                            <button id="choice1">${t("dgn.c.offer")}</button>
                            <button id="choice2">${t("dgn.c.ignore")}</button>
                        </div>`;
                    addDungeonLog(tParams("dgn.log.blessing", { cost: nFormatter(cost), blessing: player.blessing }), choices);
                    document.querySelector("#choice1").onclick = function () {
                        if (player.gold < cost) {
                            sfxDeny.play();
                            addDungeonLog(t("dgn.log.noGold"));
                        } else {
                            player.gold -= cost;
                            sfxConfirm.play();
                            statBlessing();
                        }
                        dungeon.status.event = false;
                    }
                    document.querySelector("#choice2").onclick = function () {
                        ignoreEvent();
                    };
                } else {
                    nothingEvent();
                }
                break;
            case "warhorn":
                if (["hp", "atk", "def"].some(s => warhornNext(s) > 0)) warhornEvent();
                else nothingEvent();
                break;
            case "monarch":
                eventRoll = randomizeNum(1, 7);
                if (eventRoll == 1) {
                    dungeon.status.event = true;
                    setAutoChoice("#choice1"); // auto: enter the mysterious boss (user chose both-enter)
                    choices = `
                            <div class="decision-panel">
                                <button id="choice1">${t("dgn.c.enter")}</button>
                                <button id="choice2">${t("dgn.c.ignore")}</button>
                            </div>`;
                    addDungeonLog(t("dgn.log.mysterious"), choices);
                    document.querySelector("#choice1").onclick = function () {
                        specialBossBattle();
                    }
                    document.querySelector("#choice2").onclick = function () {
                        ignoreEvent();
                    };
                } else {
                    nothingEvent();
                }
        }
    }
}

// ========== Blacksmith (3% per action, any floor) ==========
// balance.js section accessors — {} when balance.js is missing so `??` fallbacks fire
const dungeonEventsCfg = () => ((typeof BAL !== "undefined" && BAL.dungeonEvents) || {});
const goblinCfg = () => ((typeof BAL !== "undefined" && BAL.goblin) || {});
const limitsCfg = () => ((typeof BAL !== "undefined" && BAL.limits) || {});
const blessingCfg = () => ((typeof BAL !== "undefined" && BAL.blessing) || {});
const chestCfg = () => ((typeof BAL !== "undefined" && BAL.chest) || {});
const challengeCfg = () => ((typeof BAL !== "undefined" && BAL.challenge) || {});
const blacksmithReady = () => Math.random() < (dungeonEventsCfg().blacksmithChance ?? 0.03);
const blacksmithEvent = () => {
    dungeon.status.event = true;
    setAutoChoice("#choice2"); // auto: skip the shop (it needs interactive input anyway)
    const choices = `
        <div class="decision-panel">
            <button id="choice1">${t("dgn.c.visit")}</button>
            <button id="choice2">${t("dgn.c.ignore")}</button>
        </div>`;
    addDungeonLog(t("dgn.log.blacksmith"), choices);
    document.querySelector("#choice1").onclick = function () {
        showBlacksmithModal(() => { dungeon.status.event = false; });
    };
    document.querySelector("#choice2").onclick = function () {
        ignoreEvent();
    };
};

// ========= Dungeon Choice Events ==========
// Starts the battle
const engageBattle = () => {
    showCombatInfo();
    startCombat(bgmBattleMain);
    addCombatLog(tParams("dgn.log.encounter", { name: enemy.name }));
    updateDungeonLog();
}

// Mimic encounter
const mimicBattle = (type) => {
    generateRandomEnemy(type);
    showCombatInfo();
    startCombat(bgmBattleMain);
    addCombatLog(tParams("dgn.log.encounter", { name: enemy.name }));
    addDungeonLog(tParams("dgn.log.encounter", { name: enemy.name + enemyModLabel(" omen") }));
}

// Guardian boss fight
const guardianBattle = () => {
    // incrementRoom advances the floor counter BEFORE the fight, so the
    // guardian's own floor must be captured first — otherwise the stage-boss
    // check runs one floor late (floor 9's exit guardian would count as the
    // floor-10 band boss).
    const guardFloor = dungeon.progress.floor;
    // Capture pre-increment position so fleeing the guardian can rewind it —
    // otherwise flight counts as a clear and the boss can be skipped entirely.
    const guardRewind = { floor: dungeon.progress.floor, room: dungeon.progress.room };
    incrementRoom();
    generateRandomEnemy("guardian");
    enemy.guardRewind = guardRewind;
    // Guardian on a band-end floor is the stage boss; NG+ bands past the cap also run 10 floors each
    enemy.stageBoss = guardFloor % Math.max(1, limitsCfg().bossEvery ?? 10) === 0;
    enemy.guardFloor = guardFloor;
    showCombatInfo();
    startCombat(bgmBattleGuardian);
    addCombatLog(tParams("dgn.log.guardian", { name: enemy.name }));
    addDungeonLog(t("dgn.log.advance"));
}

// Guardian boss fight
const specialBossBattle = () => {
    generateRandomEnemy("sboss");
    showCombatInfo();
    startCombat(bgmBattleBoss);
    addCombatLog(tParams("dgn.log.monarch", { name: enemy.name }));
    addDungeonLog(tParams("dgn.log.monarch", { name: enemy.name }));
}

// ========= Challenge Room (1% per action, skipped during floor replay) ==========
const challengeReady = () => !(dungeon.replayFloor > 0) && Math.random() < (dungeonEventsCfg().challengeChance ?? 0.01);
const challengeEvent = () => {
    dungeon.status.event = true;
    setAutoChoice("#choice1"); // auto: enter the challenge room (user chose both-enter)
    const choices = `
        <div class="decision-panel">
            <button id="choice1">${t("dgn.c.enter")}</button>
            <button id="choice2">${t("dgn.c.ignore")}</button>
        </div>`;
    addDungeonLog(t("dgn.log.challenge"), choices);
    document.querySelector("#choice1").onclick = function () {
        challengeBossBattle();
    };
    document.querySelector("#choice2").onclick = function () {
        ignoreEvent();
    };
};
const challengeBossBattle = () => {
    generateRandomEnemy("sboss");
    // Stat boost over a normal monarch (HP/ATK/DEF)
    const _cb = challengeCfg().statBoost ?? 1.33;
    enemy.stats.hpMax = Math.round(enemy.stats.hpMax * _cb);
    enemy.stats.hp = enemy.stats.hpMax;
    enemy.stats.atk = Math.round(enemy.stats.atk * _cb);
    enemy.stats.def = Math.round(enemy.stats.def * _cb);
    enemy.challengeSkip = challengeCfg().skip ?? 5;
    showCombatInfo();
    startCombat(bgmBattleBoss);
    addCombatLog(tParams("dgn.log.monarch", { name: enemy.name }));
    addDungeonLog(tParams("dgn.log.monarch", { name: enemy.name }));
};

// Flee from the monster
const fleeBattle = () => {
    let eventRoll = randomizeNum(1, 2);
    if (eventRoll == 1) {
        sfxConfirm.play();
        addDungeonLog(t("dgn.log.fleeOk"));
        player.inCombat = false;
        dungeon.status.event = false;
    } else {
        addDungeonLog(t("dgn.log.fleeFail"));
        showCombatInfo();
        startCombat(bgmBattleMain);
        addCombatLog(tParams("dgn.log.encounter", { name: enemy.name }));
        addCombatLog(t("dgn.log.fleeFail"));
    }
}

// Chest event randomizer
const chestEvent = () => {
    sfxConfirm.play();
    const _ch = chestCfg();
    const _chestPool = [["mimic", _ch.mimic ?? 1], ["equip", _ch.equip ?? 1], ["gold", _ch.gold ?? 1], ["empty", _ch.empty ?? 1]];
    const _chestTotal = _chestPool.reduce((s, d) => s + Math.max(0, d[1]), 0);
    let _cr = Math.random() * _chestTotal;
    let eventRoll = "empty";
    if (_chestTotal > 0) {
        for (const d of _chestPool) { _cr -= Math.max(0, d[1]); if (_cr <= 0) { eventRoll = d[0]; break; } }
    }
    if (eventRoll == "mimic") {
        mimicBattle("chest");
    } else if (eventRoll == "equip") {
        if (dungeon.progress.floor == 1) {
            goldDrop();
        } else {
            createEquipmentPrint("dungeon");
        }
        dungeon.status.event = false;
    } else if (eventRoll == "gold") {
        goldDrop();
        dungeon.status.event = false;
    } else {
        addDungeonLog(t("dgn.log.chestEmpty"));
        dungeon.status.event = false;
    }
}

// Calculates Gold Drop
const goldDrop = () => {
    sfxSell.play();
    const _ch = chestCfg();
    let goldValue = randomizeNum((_ch.goldMin ?? 50), (_ch.goldMax ?? 500)) * dungeon.progress.floor;
    addDungeonLog(tParams("dgn.log.gold", { g: `<i class="fas fa-coins" style="color: #FFD700;"></i>${nFormatter(goldValue)}` }));
    player.gold += goldValue;
    dungeon.statistics.goldEarned = (dungeon.statistics.goldEarned || 0) + goldValue;
    playerLoadStats();
}

// Non choices dungeon event messages
const nothingEvent = () => {
    let eventRoll = randomizeNum(1, 5);
    if (eventRoll == 1) {
        addDungeonLog(t("dgn.log.nothing1"));
    } else if (eventRoll == 2) {
        addDungeonLog(t("dgn.log.nothing2"));
    } else if (eventRoll == 3) {
        addDungeonLog(t("dgn.log.nothing3"));
    } else if (eventRoll == 4) {
        addDungeonLog(t("dgn.log.nothing4"));
    } else if (eventRoll == 5) {
        addDungeonLog(t("dgn.log.nothing5"));
    }
}

// Random stat buff
const statBlessing = () => {
    sfxBuff.play();
    let stats = ["hp", "atk", "def", "atkSpd", "vamp", "critRate", "critDmg"];
    let buff = stats[Math.floor(Math.random() * stats.length)];
    const _gains = blessingCfg().gains || {};
    const _gDefaults = { hp: 10, atk: 8, def: 8, atkSpd: 3, vamp: 0.5, critRate: 1, critDmg: 6 };
    let value = _gains[buff] ?? _gDefaults[buff];
    player.bonusStats[buff] += value;
    addDungeonLog(tParams("dgn.log.blessGain", { v: value, s: buff.replace(/([A-Z])/g, ".$1").replace(/crit/g, "c").toUpperCase(), a: player.blessing, b: player.blessing + 1 }));
    blessingUp();
    playerLoadStats();
    saveData();
}

// Warhorn cooldown: once a horn fires it leaves the event pool for
// cooldownActions event rolls, so back-to-back horns can't spike the floor.
// Implemented as a COUNTDOWN, not an action-timestamp diff — dungeon.action
// resets to 0 on every room transition, so a diff would freeze the cooldown
// forever whenever the player keeps moving rooms. warhornCd lives OUTSIDE
// dungeon.warhorn — that object resets on a curse-band change and would
// silently clear the cooldown with it.
const warhornCooling = () => ((dungeon && dungeon.warhornCd) || 0) > 0;
// Called once per event roll where the pool is built: burns one cooldown
// charge per roll AFTER the exclusion check, so exactly cooldownActions
// rolls are blocked before the horn re-enters the lottery.
const warhornTickCooldown = () => {
    if ((dungeon.warhornCd || 0) > 0) dungeon.warhornCd--;
};

// Warhorn event: empower one enemy stat — harder foes, better loot.
// Picks are permanent until the difficulty band changes.
const warhornEvent = () => {
    dungeon.status.event = true;
    setAutoChoice("#wh-ignore"); // auto: never buff enemies silently
    dungeon.warhornCd = Math.max(0, Math.floor(((typeof BAL !== "undefined" && BAL.warhorn) || {}).cooldownActions ?? 5));
    dungeon.warhorn = dungeon.warhorn || { hp: 0, atk: 0, def: 0 };
    const labels = { hp: "HP", atk: "ATK", def: "DEF" };
    const rewardPct = Math.round((warhornRewardMult() - 1) * 100);
    const buttons = ["hp", "atk", "def"].map(s => {
        const next = warhornNext(s);
        return next
            ? `<button id="wh-${s}">${labels[s]} +${next}%</button>`
            : `<button id="wh-${s}" disabled>${labels[s]} MAX</button>`;
    }).join("");
    addDungeonLog(tParams("dgn.log.warhorn", {
        hp: warhornPct("hp"), atk: warhornPct("atk"), def: warhornPct("def"), r: rewardPct
    }), `<div class="decision-panel">${buttons}<button id="wh-ignore">${t("dgn.c.ignore")}</button></div>`);
    ["hp", "atk", "def"].forEach(s => {
        if (!warhornNext(s)) return;
        document.querySelector(`#wh-${s}`).onclick = () => warhornGain(s);
    });
    document.querySelector("#wh-ignore").onclick = () => ignoreEvent();
};

const warhornGain = (stat) => {
    sfxBuff.play();
    const w = dungeon.warhorn || (dungeon.warhorn = { hp: 0, atk: 0, def: 0 });
    w[stat] = Math.min(warhornPicks(stat) + 1, warhornMaxPicks(stat));
    const labels = { hp: "HP", atk: "ATK", def: "DEF" };
    addDungeonLog(tParams("dgn.log.warhornGain", {
        s: labels[stat], n: warhornPct(stat), r: Math.round((warhornRewardMult() - 1) * 100)
    }));
    dungeon.status.event = false;
    saveData();
};

// Treasure Goblin: a rare passive prize enemy — kill it before it flees.
const goblinReady = () => {
    if (dungeon.progress.room == dungeon.progress.roomLimit) return false; // not in the boss room
    return Math.random() < (goblinCfg().chance ?? 0.005);
};

const goblinEvent = () => {
    const g = goblinCfg();
    generateRandomEnemy("goblin");
    enemy.isGoblin = true;
    enemy.passive = true;
    enemy.escapeIn = Math.max(2, Math.round(g.escapeSec ?? 8));
    enemy.mods = [];
    enemy.combatDebuffs = [];
    delete enemy.regenPerSec; // rolled mods apply effects before mods[] is cleared — regenerating would silently self-heal
    enemy.name = "Treasure Goblin";
    enemy.image = { name: "goblin", type: ".png", size: null };
    enemy.stats.hp = Math.round(enemy.stats.hp * (g.hpMult ?? 6));
    enemy.stats.hpMax = enemy.stats.hp;
    enemy.stats.def = Math.round(enemy.stats.def * (g.defMult ?? 2));
    enemy.stats.atk = 0;
    enemy.stats.atkSpd = 0.01;
    enemy.stats.vamp = 0;
    enemy.stats.critRate = 0;
    enemy.rewards.exp = Math.round(enemy.rewards.exp * (g.expMult ?? 5));
    enemy.rewards.gold = Math.round(enemy.rewards.gold * (g.goldMult ?? 10));
    enemy.rewards.drop = true;
    enemy.crystalDrop = true;
    engageBattle();
    addCombatLog(tParams("dgn.log.goblinSpot", { n: enemy.escapeIn }));
};

// Ignore event and proceed exploring
const ignoreEvent = () => {
    sfxConfirm.play();
    dungeon.status.event = false;
    autoChoice = null;
    autoChoiceAt = 0;
    addDungeonLog(t("dgn.log.ignore"));
}

// Header room label with the kill quota (no suffix on the exempt boss room)
const updateRoomKillLabel = () => {
    const _kReq = dungeon.progress.roomKillReq || 0;
    roomCount.innerHTML = `${t("dgn.room")} ${dungeon.progress.room}`
        + (_kReq > 0 ? ` (${tParams("dgn.killReq", { k: Math.min(dungeon.progress.roomKills || 0, _kReq), n: _kReq })})` : "");
};

// Per-room kill quota (door unlock condition, balance.js: dungeonEvents.killReq).
// Rolled fresh on every room transition; the boss room (roomLimit) is exempt.
const rollRoomKillReq = () => {
    const w = dungeonEventsCfg().killReq || { 3: 30, 4: 50, 5: 20 };
    let total = 0;
    for (const k in w) total += Math.max(0, Number(w[k]) || 0);
    if (total <= 0) return 3;
    let r = Math.random() * total;
    for (const k in w) { r -= Math.max(0, Number(w[k]) || 0); if (r <= 0) return Math.max(1, Math.floor(Number(k) || 3)); }
    return 3;
};
const resetRoomKillQuota = () => {
    dungeon.progress.roomKills = 0;
    dungeon.progress.roomKillReq = dungeon.progress.room >= dungeon.progress.roomLimit ? 0 : rollRoomKillReq();
    updateRoomKillLabel();
};

// Increase room or floor accordingly
const incrementRoom = () => {
    const roomBefore = dungeon.progress.room;
    dungeon.progress.room++;
    dungeon.action = 0;
    loadDungeonProgress();
    // Roll AFTER the floor/room wrap inside loadDungeonProgress, so the quota
    // is judged against the room actually landed on
    resetRoomKillQuota();
    restartCssAnim(roomCount, "room-pop");
    if (dungeon.progress.room === 1 && roomBefore > 1) {
        restartCssAnim(document.querySelector('#dungeon-main'), "floor-flash");
        restartCssAnim(floorCount, "floor-pop");
    }
}

// Increases player total blessing
const blessingUp = () => {
    blessingValidation();
    player.blessing++;
}

// Validates whether blessing exists or not
const blessingValidation = () => {
    if (!Number.isFinite(player.blessing) || player.blessing < 1) {
        player.blessing = 1;
    }
}

// ========= Dungeon Backlog ==========
// Displays every dungeon activity
const updateDungeonLog = (choices) => {
    let dungeonLog = document.querySelector("#dungeonLog");
    if (!dungeonLog) return;
    // A log line arriving while a decision is pending (transfer inbox notice,
    // auto-plan purchase, ...) must not destroy the choice buttons: the event
    // stays unresolved (status.event=true) but its panel would be wiped,
    // permanently soft-locking exploration. Detach the live panel before the
    // wipe and re-append it after the rebuild — node identity preserves the
    // click handlers attached when the event fired.
    let pendingPanel = null;
    if (typeof choices === 'undefined' && dungeon.status && dungeon.status.event) {
        pendingPanel = dungeonLog.querySelector(".decision-panel");
        if (pendingPanel) pendingPanel.remove();
    }
    dungeonLog.innerHTML = "";

    // Display the recent 50 dungeon logs
    for (let message of dungeon.backlog.slice(-50)) {
        let logElement = document.createElement("p");
        logElement.innerHTML = message;
        dungeonLog.appendChild(logElement);
    }

    // If the event has choices, display it
    if (typeof choices !== 'undefined') {
        let eventChoices = document.createElement("div");
        eventChoices.innerHTML = choices;
        dungeonLog.appendChild(eventChoices);
    } else if (pendingPanel) {
        dungeonLog.appendChild(pendingPanel);
    }

    // Highlight the newest entry (choices div, if any, is not a <p>)
    const entries = dungeonLog.querySelectorAll("p");
    entries.forEach((p, i) => {
        if (i !== entries.length - 1) p.querySelectorAll(".loot-drop-panel").forEach(el => el.classList.add("loot-static"));
    });
    const latest = entries[entries.length - 1];
    if (latest) {
        latest.classList.add("log-latest");
        if (/class="(?:Rare|Epic|Legendary|Heirloom)/.test(latest.innerHTML)) latest.classList.add("log-rare-flash");
    }

    dungeonLog.scrollTop = dungeonLog.scrollHeight;
}

// Add a log to the dungeon backlog
const addDungeonLog = (message, choices) => {
    dungeon.backlog.push(message);
    // Bound the backlog: it is serialized into the cloud save on every push,
    // so an unbounded log would slow saves down over a long session.
    if (dungeon.backlog.length > 300) dungeon.backlog.splice(0, dungeon.backlog.length - 300);
    updateDungeonLog(choices);
}

