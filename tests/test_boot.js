// Boot regression test: the title screen must never go dead.
// Regression covered: on the first login of a day the login-bonus modal
// crashed on an uninitialized sfx object, aborting proceed() before the
// title click handler was registered — the title screen rendered but
// clicking it did nothing (music played, no transition).
//
// Loads the REAL scripts (index.html order) under DOM stubs that record
// listeners, boots with a mocked cloud, then clicks #title-screen in two
// scenarios: returning save (first login of day) and fresh character.
// Run: node test_boot.js   (part of `npm test`)
const { spawnSync } = require("child_process");

if (!process.env.BOOT_SCENARIO) {
    // Parent mode: run each scenario in a clean child process (the game
    // scripts use top-level const/let and cannot be eval'd twice).
    let passed = 0, failed = 0;
    const check = (name, cond, detail) => {
        if (cond) { passed++; console.log(`  PASS: ${name}`); }
        else { failed++; console.log(`  FAIL: ${name}${detail ? " — " + detail : ""}`); }
    };
    for (const scenario of ["save", "newsave", "login", "loginfail"]) {
        console.log(`\n===== boot scenario: ${scenario} =====`);
        const r = spawnSync(process.execPath, [__filename], {
            env: { ...process.env, BOOT_SCENARIO: scenario },
            encoding: "utf8",
        });
        const out = (r.stdout || "") + (r.stderr || "");
        const jsonLine = out.split("\n").find(l => l.startsWith("RESULT:"));
        if (!jsonLine) {
            check(`${scenario}: harness produced result`, false, out.slice(-400));
            continue;
        }
        const res = JSON.parse(jsonLine.slice(7));
        check(`${scenario}: boot produced no errors`, res.bootErrors === 0, res.bootErrorsDetail);
        if (scenario === "login") {
            check(`${scenario}: recovery reload triggered`, res.loginReloaded === true);
            check(`${scenario}: save credential written (recovered uuid)`, res.loginCredSaved === "recovered-uuid-1234567890abcdef", `got ${res.loginCredSaved}`);
            check(`${scenario}: no errors during login`, res.loginErrors === 0, res.loginErrorsDetail);
            continue;
        }
        if (scenario === "loginfail") {
            check(`${scenario}: unknown id does NOT reload`, res.loginReloaded === false);
            // boot itself mints a fresh-uuid credential, so the slot is never
            // null — the failure proof is that it was NOT overwritten with
            // the recovered uuid
            check(`${scenario}: credential NOT overwritten with recovered uuid`, res.loginCredSaved !== "recovered-uuid-1234567890abcdef" && res.loginCredSaved !== null, `got ${res.loginCredSaved}`);
            check(`${scenario}: not-found message shown`, res.loginAlertShown === true, `got "${res.loginAlertText}"`);
            check(`${scenario}: no errors during login`, res.loginErrors === 0, res.loginErrorsDetail);
            continue;
        }
        check(`${scenario}: title has 2 click listeners (music + main)`, res.listeners === 2, `got ${res.listeners}`);
        check(`${scenario}: click produced no errors`, res.clickErrors === 0, res.clickErrorsDetail);
        check(`${scenario}: click opens stat allocation`, res.allocShown === true);
        if (scenario === "save") {
            check(`${scenario}: login bonus modal rendered at boot`, res.loginModalShown === true);
        }
        if (scenario === "newsave") {
            check(`${scenario}: character creation shown at boot`, res.charCreateShown === true);
            check(`${scenario}: no errors during character creation`, res.createErrors === 0, res.createErrorsDetail);
        }
    }
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
}

// ----- Child mode: run one scenario -----
const fs = require("fs");
const path = require("path");
const scenario = process.env.BOOT_SCENARIO;

const bootErrors = [];
process.on("unhandledRejection", (e) => { bootErrors.push("unhandledRejection: " + (e && e.stack || e)); });

function fakeEl(tag) {
    const el = {
        tagName: tag || "div",
        innerHTML: "", textContent: "", className: "", style: { setProperty() {}, getPropertyValue: () => "", removeProperty() {} },
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null,
        onclick: null, onsubmit: null,
        listeners: {},
        addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); },
        removeEventListener() {},
        dispatch(type, ev) {
            (this.listeners[type] || []).slice().forEach(fn => {
                try { fn(ev || { preventDefault() {}, target: el }); }
                catch (e) { bootErrors.push("listener " + type + " threw: " + (e && e.stack || e)); }
            });
            if (type === "click" && typeof el.onclick === "function") {
                try { el.onclick(ev || { preventDefault() {}, target: el }); }
                catch (e) { bootErrors.push("onclick threw: " + (e && e.stack || e)); }
            }
        },
    };
    return el;
}
const elements = new Map();
const getEl = (sel) => {
    if (!elements.has(sel)) elements.set(sel, fakeEl());
    return elements.get(sel);
};
const docListeners = {};
global.document = {
    querySelector: (s) => getEl(s),
    querySelectorAll: () => [],
    getElementById: (s) => getEl("#" + s),
    createElement: (t) => fakeEl(t),
    createDocumentFragment: () => fakeEl("fragment"),
    documentElement: fakeEl("html"),
    body: fakeEl("body"),
    hidden: false,
    addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); },
};
global.getComputedStyle = () => ({ getPropertyValue: () => "", display: "none", visibility: "visible" });
global.localStorage = {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
};
global.window = global;
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.location = { reload() {} };
global.navigator = { userAgent: "test", platform: "Win32", maxTouchPoints: 0 };
global.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });

global.Howl = class {
    constructor() { this._playing = false; }
    play() { this._playing = true; return 0; }
    pause() { this._playing = false; }
    stop() { this._playing = false; }
    unload() {}
    on() {}
    volume() { return this; }
    rate() { return this; }
    seek() { return this; }
    playing() { return this._playing; }
};

const winListeners = {};
global.addEventListener = (type, fn) => { (winListeners[type] = winListeners[type] || []).push(fn); };

const validPlayer = {
    name: "Returning", lvl: 5, cls: "warrior", allocated: false,
    stats: { hp: 500, hpMax: 500, atk: 100, def: 50, pen: 0, atkSpd: 0.6, vamp: 0, critRate: 0, critDmg: 50, dodge: 0 },
    baseStats: { hp: 500, atk: 100, def: 50, pen: 0, atkSpd: 0.6, vamp: 0, critRate: 0, critDmg: 50, dodge: 0 },
    equippedStats: {}, bonusStats: {},
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    inventory: { consumables: [], equipment: [] }, wardedItems: [], equipped: [],
    gold: 0, crystals: 0, loginBonus: { lastClaim: null, streak: 0 },
    playtime: 0, kills: 0, deaths: 0, skills: [], ngPlus: 0, inCombat: false, abilityRanks: {},
    maxDiffTier: 0,
};
global.fetch = async (url, opts) => {
    if (url.includes("load_game")) {
        if (scenario === "save") {
            return { ok: true, json: async () => ({ ok: true, data: { playerData: JSON.stringify(validPlayer), dungeonData: null, enemyData: null } }) };
        }
        return { ok: true, json: async () => ({ ok: true, data: null }) };
    }
    if (url.includes("login_player")) {
        if (scenario === "login") {
            return { ok: true, json: async () => ({ ok: true, save_id: "recovered-uuid-1234567890abcdef", secret: "recovered-secret-1234567890" }) };
        }
        return { ok: true, json: async () => ({ ok: false, error: "not_found" }) };
    }
    if (url.includes("save_game")) return { ok: true, json: async () => ({ ok: true }) };
    return { ok: true, json: async () => ({ ok: true, count: 0 }) };
};

const files = ["balance.js", "balance_override.js", "i18n.js", "cloud_save.js", "utility.js", "elements.js", "music.js",
    "player.js", "equipment_icons.js", "equipment.js", "classes.js", "supporter.js", "combat.js", "dungeon.js", "enemy.js",
    "transfer.js", "anti_cheat.js", "main.js", "tips.js", "ambience.js"];
let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");

try {
    eval(src);
} catch (e) {
    console.log("RESULT:" + JSON.stringify({ fatal: "eval: " + e.message }));
    process.exit(0);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
    (winListeners["load"] || []).forEach(fn => { try { fn(); } catch (e) { bootErrors.push("load handler threw: " + (e.stack || e)); } });
    await sleep(1500);

    const result = { bootErrors: bootErrors.length, bootErrorsDetail: bootErrors.join(" | ").slice(0, 300) };
    const titleEl = getEl("#title-screen");
    result.listeners = (titleEl.listeners.click || []).length;
    result.charCreateShown = getEl("#character-creation").style.display === "flex";
    result.loginModalShown = (getEl("#defaultModal").innerHTML || "").includes("login-bonus-tab");

    if (scenario === "newsave") {
        getEl("#name-input").value = "TestPlayer";
        getEl("#name-submit").dispatch("submit", { preventDefault() {} });
        await sleep(1500);
        result.createErrors = bootErrors.length - result.bootErrors;
        result.createErrorsDetail = bootErrors.slice(result.bootErrors).join(" | ").slice(0, 300);
    }

    if (scenario === "login" || scenario === "loginfail") {
        // ID-login recovery flow: type the ID, click Log in, then check the
        // credential write + reload. Positive and negative paths each run
        // their own child process (module-level consts can't eval twice).
        let reloaded = false;
        global.location.reload = () => { reloaded = true; };
        const loginErrBase = bootErrors.length;
        getEl("#login-id-input").value = scenario === "login" ? "friend01" : "unknown999";
        getEl("#login-submit").dispatch("click");
        await sleep(1300); // fetch microtasks + the 600ms reload timer
        result.loginReloaded = reloaded;
        const obf = global.localStorage._d["_kc1"];
        let decoded = null;
        try { decoded = [...atob(obf)].map(c => String.fromCharCode(c.charCodeAt(0) ^ 0x5a)).join(""); } catch (e) {}
        result.loginCredSaved = decoded;
        result.loginAlertText = getEl("#login-alert").innerHTML || "";
        result.loginAlertShown = result.loginAlertText.length > 0;
        result.loginErrors = bootErrors.length - loginErrBase;
        result.loginErrorsDetail = bootErrors.slice(loginErrBase).join(" | ").slice(0, 300);
    }

    const preClickErrors = bootErrors.length;
    titleEl.dispatch("click");
    await sleep(300);
    result.clickErrors = bootErrors.length - preClickErrors;
    result.clickErrorsDetail = bootErrors.slice(preClickErrors).join(" | ").slice(0, 300);
    result.allocShown = (getEl("#defaultModal").innerHTML || "").includes("allocate-stats");

    console.log("RESULT:" + JSON.stringify(result));
    process.exit(0);
})();
