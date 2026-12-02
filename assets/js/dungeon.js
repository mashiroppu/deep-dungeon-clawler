const dungeonActivity = document.querySelector("#dungeonActivity");
const dungeonReplayBtn = document.querySelector("#dungeonReplay");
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
        floorLimit: 200,
        roomLimit: 5,
    },
    clearedFloors: {},
    replayFloor: 0,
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
    },
    backlog: [],
    action: 0,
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
const updateReplayButton = () => {
    if (!dungeonReplayBtn) return;
    const rf = dungeon.replayFloor || 0;
    dungeonReplayBtn.textContent = rf > 0 ? `${t("dgn.replayBtn")} ${rf}` : t("dgn.replayBtn");
};

const showReplayModal = () => {
    // Can't switch floors mid-fight or while a decision panel is open
    if (player.inCombat || dungeon.status.event) {
        sfxDeny.play();
        return;
    }
    sfxOpen.play();
    dungeon.status.exploring = false;
    const dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(50%)";
    defaultModalElement.style.display = "flex";

    const curFloor = dungeon.progress.floor;
    const floors = Object.keys(dungeon.clearedFloors || {}).map(Number).filter(f => f !== curFloor).sort((a, b) => a - b);
    defaultModalElement.innerHTML = `
    <div class="content">
        <div class="content-head">
            <h3>${t("dgn.replayTitle")}</h3>
            <p id="replay-close"><i class="fa fa-xmark"></i></p>
        </div>
        <div class="row">
            <p>${t("run.replay")}</p>
            <select id="replay-select">
                <option value="0">${t("run.replayOff")}</option>
                <option value="${curFloor}" ${curFloor === dungeon.replayFloor ? "selected" : ""}>${tParams("dgn.replayCurrent", { floor: curFloor })}</option>
                ${floors.map(f => `<option value="${f}" ${f === dungeon.replayFloor ? "selected" : ""}>${t("dgn.floor")} ${f}</option>`).join("")}
            </select>
        </div>
        <div class="button-container">
            <button id="replay-confirm">${t("common.confirm")}</button>
        </div>
    </div>`;

    const close = () => {
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
        dimDungeon.style.filter = "brightness(100%)";
        continueExploring();
    };
    document.querySelector("#replay-close").onclick = () => { sfxDecline.play(); close(); };
    document.querySelector("#replay-confirm").onclick = () => {
        const v = Number(document.querySelector("#replay-select").value) || 0;
        applyReplayFloor(v);
        close();
    };
};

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
        addDungeonLog(tParams("dgn.log.replayOn", { floor: v }));
    } else {
        dungeon.replayFloor = 0;
        if (dungeon.preReplayFloor != null) {
            dungeon.progress.floor = dungeon.preReplayFloor;
            dungeon.progress.room = 1;
            delete dungeon.preReplayFloor;
            addDungeonLog(tParams("dgn.log.replayOffResume", { floor: dungeon.progress.floor }));
        } else {
            addDungeonLog(t("dgn.log.replayOff"));
        }
    }
    loadDungeonProgress();
    updateReplayButton();
    saveData();
};

dungeonReplayBtn.addEventListener('click', function () {
    showReplayModal();
});

// Sets up the initial dungeon
const initialDungeonLoad = () => {
    if (localStorage.getItem("dungeonData") !== null) {
        try {
            dungeon = JSON.parse(localStorage.getItem("dungeonData"));
        } catch (e) {
            // Corrupt save: keep the default dungeon object and drop the bad key
            try { localStorage.removeItem("dungeonData"); } catch (e2) {}
        }
        // Migration defaults: missing fields would soft-lock progression or NaN stats
        if (!dungeon.progress || typeof dungeon.progress !== "object") {
            dungeon.progress = {};
        }
        // Coerce to finite numbers — imported/corrupt saves could carry strings
        const numOr = (v, dflt) => (typeof v === "number" && isFinite(v)) ? v : dflt;
        dungeon.progress.floor = numOr(dungeon.progress.floor, 1);
        dungeon.progress.floorLimit = numOr(dungeon.progress.floorLimit, 200);
        dungeon.progress.room = numOr(dungeon.progress.room, 1);
        dungeon.progress.roomLimit = numOr(dungeon.progress.roomLimit, 5);
        if (!dungeon.settings || typeof dungeon.settings !== "object") {
            dungeon.settings = {};
        }
        dungeon.settings.enemyScaling = numOr(dungeon.settings.enemyScaling, bandCurseScaling(diffTierOfFloor(dungeon.progress.floor)));
        if (dungeon.clearedFloors == undefined) dungeon.clearedFloors = {};
        if (dungeon.replayFloor == undefined) dungeon.replayFloor = 0;
        // Trim legacy saves whose backlog grew unbounded (see addDungeonLog)
        if (Array.isArray(dungeon.backlog) && dungeon.backlog.length > 300) {
            dungeon.backlog = dungeon.backlog.slice(-300);
        } else if (!Array.isArray(dungeon.backlog)) {
            dungeon.backlog = [];
        }
        if (!dungeon.statistics || typeof dungeon.statistics !== "object") {
            dungeon.statistics = { kills: 0, runtime: 0 };
        }
        // action drives the room/event roulette — NaN here soft-locks progression
        dungeon.action = numOr(dungeon.action, 0);
        dungeon.statistics.runtime = numOr(dungeon.statistics.runtime, 0);
        dungeon.statistics.kills = numOr(dungeon.statistics.kills, 0);
        if (dungeon.status == undefined) dungeon.status = {};
        dungeon.status = {
            exploring: false,
            paused: true,
            event: false,
        };
        updateDungeonLog();
    }
    loadDungeonProgress();
    dungeonTime.innerHTML = new Date(dungeon.statistics.runtime * 1000).toISOString().slice(11, 19);
    dungeonAction.innerHTML = t("dgn.resting");
    dungeonActivity.innerHTML = t("dgn.explore");
    dungeonTime.innerHTML = "00:00:00";
    dungeonTimer = setInterval(dungeonEvent, 667);
    playTimer = setInterval(dungeonCounter, 1000);
}

// Start and Pause Functionality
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
}

// Counts the total time for the current run and total playtime
const dungeonCounter = () => {
    player.playtime++;
    dungeon.statistics.runtime++;
    dungeonTime.innerHTML = new Date(dungeon.statistics.runtime * 1000).toISOString().slice(11, 19);
    // Throttle the full-state save: localStorage writes are synchronous and
    // costly on mobile. Everything else calls saveData() on change anyway.
    if (dungeon.statistics.runtime % 5 === 0) saveData();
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
    // Curse resets to the band's starting stage on difficulty change
    const band = diffTierOfFloor(dungeon.progress.floor);
    const bandBase = bandCurseScaling(band);
    if (dungeon.curseBand === undefined) {
        // First load: adopt the band baseline. Untouched saves sit at the old
        // 1.1 default; anything clearly above the baseline is a totem curse — keep it.
        const untouched = Math.abs(dungeon.settings.enemyScaling - 1.1) < 0.001;
        if (untouched || dungeon.settings.enemyScaling < bandBase) {
            dungeon.settings.enemyScaling = bandBase;
        }
    } else if (dungeon.curseBand !== band) {
        dungeon.settings.enemyScaling = bandBase;
        addDungeonLog(t("dgn.log.curseReset"));
    }
    dungeon.curseBand = band;
    floorCount.innerHTML = `${t("dgn.floor")} ${dungeon.progress.floor}`;
    roomCount.innerHTML = `${t("dgn.room")} ${dungeon.progress.room}`;
    updateReplayButton();
}

// ========== Events in the Dungeon ==========
const dungeonEvent = () => {
    if (dungeon.status.exploring && !dungeon.status.event) {
        // Blacksmith: 3% per action on any floor
        if (blacksmithReady()) { blacksmithEvent(); return; }
        // Challenge Room: 1% per action, never while floor-replaying
        if (challengeReady()) { challengeEvent(); return; }
        dungeon.action++;
        let choices;
        let eventRoll;
        let eventTypes = ["blessing", "curse", "treasure", "enemy", "enemy", "nothing", "nothing", "nothing", "nothing", "monarch"];
        if (dungeon.action > 2 && dungeon.action < 6) {
            eventTypes.push("nextroom");
        } else if (dungeon.action > 5) {
            eventTypes = ["nextroom"];
        }
        const event = eventTypes[Math.floor(Math.random() * eventTypes.length)];

        switch (event) {
            case "nextroom":
                dungeon.status.event = true;
                choices = `
                    <div class="decision-panel">
                        <button id="choice1">${t("dgn.c.enter")}</button>
                        <button id="choice2">${t("dgn.c.ignore")}</button>
                    </div>`;
                if (dungeon.progress.room == dungeon.progress.roomLimit) {
                    addDungeonLog(t("dgn.log.bossDoor"), choices);
                } else {
                    addDungeonLog(t("dgn.log.door"), choices);
                }
                document.querySelector("#choice1").onclick = function () {
                    sfxConfirm.play();
                    if (dungeon.progress.room == dungeon.progress.roomLimit) {
                        guardianBattle();
                    } else {
                        eventRoll = randomizeNum(1, 3);
                        if (eventRoll == 1) {
                            incrementRoom();
                            mimicBattle("door");
                            addDungeonLog(t("dgn.log.advance"));
                        } else if (eventRoll == 2) {
                            incrementRoom();
                            choices = `
                                <div class="decision-panel">
                                    <button id="choice1">${t("dgn.c.openChest")}</button>
                                    <button id="choice2">${t("dgn.c.ignore")}</button>
                                </div>`;
                            addDungeonLog(t("dgn.log.roomChest"), choices);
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
                eventRoll = randomizeNum(1, 2);
                if (eventRoll == 1) {
                    dungeon.status.event = true;
                    blessingValidation();
                    let cost = player.blessing * (500 * (player.blessing * 0.5)) + 750;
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
            case "curse":
                eventRoll = randomizeNum(1, 3);
                if (eventRoll == 1) {
                    dungeon.status.event = true;
                    let curseLvl = Math.round((dungeon.settings.enemyScaling - 1) * 10);
                    let cost = curseLvl * (10000 * (curseLvl * 0.5)) + 5000;
                    choices = `
                            <div class="decision-panel">
                                <button id="choice1">${t("dgn.c.offer")}</button>
                                <button id="choice2">${t("dgn.c.ignore")}</button>
                            </div>`;
                    addDungeonLog(tParams("dgn.log.curse", { cost: nFormatter(cost), curse: curseLvl }), choices);
                    document.querySelector("#choice1").onclick = function () {
                        if (player.gold < cost) {
                            sfxDeny.play();
                            addDungeonLog(t("dgn.log.noGold"));
                            dungeon.status.event = false;
                            return;
                        }
                        // Warning dialog so a stray click can't accept the curse by accident
                        confirmationModalElement.style.display = "flex";
                        confirmationModalElement.innerHTML = `
                        <div class="content">
                            <p>${tParams("dgn.curse.confirm", { cost: nFormatter(cost) })}</p>
                            <div class="button-container">
                                <button id="curse-confirm">${t("common.confirm")}</button>
                                <button id="curse-cancel">${t("common.cancel")}</button>
                            </div>
                        </div>`;
                        document.querySelector("#curse-confirm").onclick = function () {
                            confirmationModalElement.style.display = "none";
                            confirmationModalElement.innerHTML = "";
                            player.gold -= cost;
                            sfxConfirm.play();
                            cursedTotem(curseLvl);
                            dungeon.status.event = false;
                        };
                        document.querySelector("#curse-cancel").onclick = function () {
                            sfxDecline.play();
                            confirmationModalElement.style.display = "none";
                            confirmationModalElement.innerHTML = "";
                        };
                    }
                    document.querySelector("#choice2").onclick = function () {
                        ignoreEvent();
                    };
                } else {
                    nothingEvent();
                }
                break;
            case "monarch":
                eventRoll = randomizeNum(1, 7);
                if (eventRoll == 1) {
                    dungeon.status.event = true;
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
const blacksmithReady = () => Math.random() < 0.03;
const blacksmithEvent = () => {
    dungeon.status.event = true;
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
    incrementRoom();
    generateRandomEnemy("guardian");
    // Guardian on a band-end floor is the stage boss; NG+ bands past 200 also run 20 floors each
    enemy.stageBoss = dungeon.progress.floor % 20 === 0;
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
const challengeReady = () => !(dungeon.replayFloor > 0) && Math.random() < 0.01;
const challengeEvent = () => {
    dungeon.status.event = true;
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
    // 33% stat boost over a normal monarch (HP/ATK/DEF)
    enemy.stats.hpMax = Math.round(enemy.stats.hpMax * 1.33);
    enemy.stats.hp = enemy.stats.hpMax;
    enemy.stats.atk = Math.round(enemy.stats.atk * 1.33);
    enemy.stats.def = Math.round(enemy.stats.def * 1.33);
    enemy.challengeSkip = 5;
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
    let eventRoll = randomizeNum(1, 4);
    if (eventRoll == 1) {
        mimicBattle("chest");
    } else if (eventRoll == 2) {
        if (dungeon.progress.floor == 1) {
            goldDrop();
        } else {
            createEquipmentPrint("dungeon");
        }
        dungeon.status.event = false;
    } else if (eventRoll == 3) {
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
    let goldValue = randomizeNum(50, 500) * dungeon.progress.floor;
    addDungeonLog(tParams("dgn.log.gold", { g: `<i class="fas fa-coins" style="color: #FFD700;"></i>${nFormatter(goldValue)}` }));
    player.gold += goldValue;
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
    let value;
    switch (buff) {
        case "hp":
            value = 10;
            player.bonusStats.hp += value;
            break;
        case "atk":
            value = 8;
            player.bonusStats.atk += value;
            break;
        case "def":
            value = 8;
            player.bonusStats.def += value;
            break;
        case "atkSpd":
            value = 3;
            player.bonusStats.atkSpd += value;
            break;
        case "vamp":
            value = 0.5;
            player.bonusStats.vamp += value;
            break;
        case "critRate":
            value = 1;
            player.bonusStats.critRate += value;
            break;
        case "critDmg":
            value = 6;
            player.bonusStats.critDmg += value;
            break;
    }
    addDungeonLog(tParams("dgn.log.blessGain", { v: value, s: buff.replace(/([A-Z])/g, ".$1").replace(/crit/g, "c").toUpperCase(), a: player.blessing, b: player.blessing + 1 }));
    blessingUp();
    playerLoadStats();
    saveData();
}

// Cursed totem offering
const cursedTotem = (curseLvl) => {
    sfxBuff.play();
    if (!Number.isFinite(dungeon.settings.enemyScaling)) {
        dungeon.settings.enemyScaling = bandCurseScaling(diffTierOfFloor(dungeon.progress.floor));
    }
    dungeon.settings.enemyScaling += 0.1;
    addDungeonLog(tParams("dgn.log.curseGain", { a: curseLvl, b: curseLvl + 1 }));
    saveData();
}

// Ignore event and proceed exploring
const ignoreEvent = () => {
    sfxConfirm.play();
    dungeon.status.event = false;
    addDungeonLog(t("dgn.log.ignore"));
}

// Increase room or floor accordingly
const incrementRoom = () => {
    dungeon.progress.room++;
    dungeon.action = 0;
    loadDungeonProgress();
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
    }

    // Highlight the newest entry (choices div, if any, is not a <p>)
    const entries = dungeonLog.querySelectorAll("p");
    const latest = entries[entries.length - 1];
    if (latest) latest.classList.add("log-latest");

    dungeonLog.scrollTop = dungeonLog.scrollHeight;
}

// Add a log to the dungeon backlog
const addDungeonLog = (message, choices) => {
    dungeon.backlog.push(message);
    // Bound the backlog: it is serialized into localStorage on every save,
    // so an unbounded log would slow saves down over a long session.
    if (dungeon.backlog.length > 300) dungeon.backlog.splice(0, dungeon.backlog.length - 300);
    updateDungeonLog(choices);
}

