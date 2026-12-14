// Transfer save-recovery link test: full script chain under DOM/localStorage
// stubs with a controllable fetch mock. Covers the link-status contract:
//   1. transferRegister success arms saveLinked + clears stale taken
//   2. network failure / taken never arm saveLinked
//   3. transferRegister is a no-op without a secret (no fetch fired)
//   4. transferClaimId success arms saveLinked in the same call
//   5. transferLinkStatusHtml renders exactly one state (linked/taken/unlinked)
//   6. renderTransferRoot background-relinks only when unlinked AND not taken
//   7. renderTransferTabs embeds the status line in the modal markup
// Run: node test_transfer.js   (part of `npm test`)
const fs = require("fs");
const path = require("path");

function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: { setProperty() {}, removeProperty() {} },
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null,
        onclick: null, onkeydown: null, focus() {}, setSelectionRange() {}, select() {},
    };
}
const elements = new Map();
const getEl = (sel) => {
    if (!elements.has(sel)) elements.set(sel, fakeEl());
    return elements.get(sel);
};
global.document = {
    querySelector: (s) => getEl(s),
    querySelectorAll: () => [],
    getElementById: (s) => getEl("#" + s),
    createElement: () => fakeEl(),
    body: fakeEl(),
    addEventListener() {},
    hidden: false,
};
global.localStorage = {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
};
global.__gameSnapshot = { playerData: null, dungeonData: null, enemyData: null };
const __gameKeys = ["playerData", "dungeonData", "enemyData"];
const _lsGet = global.localStorage.getItem.bind(global.localStorage);
const _lsSet = global.localStorage.setItem.bind(global.localStorage);
const _lsRemove = global.localStorage.removeItem.bind(global.localStorage);
global.localStorage.getItem = (k) => __gameKeys.includes(k) ? (__gameSnapshot[k] ?? null) : _lsGet(k);
global.localStorage.setItem = (k, v) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = String(v); else _lsSet(k, v); };
global.localStorage.removeItem = (k) => { if (__gameKeys.includes(k)) __gameSnapshot[k] = null; else _lsRemove(k); };
global.window = global;
global.__cloudDisabled = true;
global.addEventListener = () => {};
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.navigator = { clipboard: { writeText: async () => {} } };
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
global.Howler = { volume() {} };

// ----- Controllable fetch mock -----
// Records every RPC call; the responder is swapped per test.
let fetchLog = [];
let fetchResponder = async () => ({ ok: true });
global.fetch = async (url, opts) => {
    const m = /\/rpc\/([a-z_]+)/.exec(url);
    const fn = m ? m[1] : "unknown";
    let body = {};
    try { body = JSON.parse(opts.body); } catch (e) {}
    fetchLog.push({ fn, body });
    const r = await fetchResponder(fn, body);
    if (r && r.__throw) throw new Error(r.__throw);
    return {
        ok: true,
        json: async () => r,
    };
};
const resetFetch = (responder) => { fetchLog = []; fetchResponder = responder || (async () => ({ ok: true })); };
const registerCalls = () => fetchLog.filter(c => c.fn === "register_player");

const seedPlayer = () => ({
    name: "Linker", lvl: 50, cls: "warrior", difficulty: "normal",
    stats: { hp: 5000, hpMax: 5000, atk: 500, def: 200, atkSpd: 1.2, vamp: 0, critRate: 10, critDmg: 60, dodge: 0, pen: 0 },
    baseStats: { hp: 5000, atk: 500, def: 200, atkSpd: 1.2, vamp: 0, critRate: 10, critDmg: 60, dodge: 0, pen: 0 },
    bonusStats: { hp: 0, atk: 0, def: 0, atkSpd: 0, vamp: 0, critRate: 0, critDmg: 0, nAtk: 0, dodge: 0 },
    equippedStats: {},
    exp: { expCurr: 0, expMax: 100, expCurrLvl: 0, expMaxLvl: 100, lvlGained: 0 },
    inventory: { consumables: [], equipment: [] }, wardedItems: [], equipped: [],
    gold: 1000, crystals: 500, playtime: 0, kills: 0, deaths: 1, skills: [], ngPlus: 0,
    inCombat: false, abilityRanks: {}, blessing: 1, combatBuffs: [],
});
const seedDungeon = (floor) => ({
    progress: { floor: floor || 1, room: 1, floorLimit: 200, roomLimit: 5, roomKills: 0, roomKillReq: 3 },
    clearedFloors: {},
    clearedTiers: { 0: true },
    replayFloor: 0,
    warhorn: { hp: 0, atk: 0, def: 0 },
    settings: { enemyBaseLvl: 1, enemyLvlGap: 5, enemyBaseStats: 1, enemyScaling: 1.0 },
    status: { exploring: false, paused: true, event: false },
    statistics: { kills: 0, runtime: 0, items: 0, goldEarned: 0, damageTaken: 0 },
    backlog: [], action: 0, curseBand: 0,
});

const loadGame = () => {
    const files = ["balance.js", "balance_override.js", "i18n.js", "cloud_save.js", "utility.js", "elements.js", "music.js", "player.js", "equipment_icons.js", "equipment.js", "classes.js", "supporter.js", "combat.js", "dungeon.js", "enemy.js", "transfer.js", "main.js"];
    let src = files.map(f => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8")).join("\n;\n");
    src += `
;hydratePlayer(); hydrateDungeon();
globalThis.__test = {
    transferRegister, transferClaimId, transferState, transferSecretSet, transferSecret,
    transferLinkStatusHtml, renderTransferRoot, renderTransferTabs, saveData,
    transferBootRetry, objectValidation,
    get player() { return player; },
    setVolume,
};
`;
    eval(src);
    globalThis.__test.setVolume();
    return globalThis.__test;
};

let passed = 0;
const ok = (cond, name, extra) => {
    if (!cond) throw new Error(`FAIL: ${name}${extra !== undefined ? " — got " + extra : ""}`);
    passed++;
    console.log(`  ok - ${name}`);
};
const tick = async () => { await new Promise(r => setTimeout(r, 10)); };

localStorage.setItem("playerData", JSON.stringify(seedPlayer()));
localStorage.setItem("dungeonData", JSON.stringify(seedDungeon(1)));
const T = loadGame();
const P = T.player;

const main = async () => {

// ---------- Test 1: register success arms saveLinked ----------
console.log("Test 1: transferRegister success arms saveLinked + clears taken");
{
    P.transfer = { id: "linktest1", registered: false, taken: true };
    T.transferSecretSet("0123456789abcdef0123456789abcdef");
    resetFetch(async (fn) => ({ ok: true }));
    const r = await T.transferRegister();
    ok(r === true, "register returns true on ok");
    ok(P.transfer.registered === true, "registered flag set");
    ok(P.transfer.saveLinked === true, "saveLinked armed by successful register", P.transfer.saveLinked);
    ok(P.transfer.taken === false, "stale taken cleared on success", P.transfer.taken);
    ok(registerCalls().length === 1, "exactly one register_player call fired", registerCalls().length);
    ok(!!registerCalls()[0].body.p_save_id, "register carries p_save_id");
}

// ---------- Test 2: network failure never arms the link ----------
console.log("Test 2: network failure leaves saveLinked unset");
{
    P.transfer = { id: "linktest1", registered: true };
    resetFetch(async () => ({ __throw: "HTTP 500" }));
    const r = await T.transferRegister();
    ok(r === false, "register returns false on network failure");
    ok(!P.transfer.saveLinked, "saveLinked stays unset on failure", P.transfer.saveLinked);
}

// ---------- Test 3: taken response never arms the link ----------
console.log("Test 3: taken response sets taken, not saveLinked");
{
    P.transfer = { id: "linktest1", registered: true };
    resetFetch(async () => ({ ok: false, error: "taken" }));
    const r = await T.transferRegister();
    ok(r === false, "register returns false on taken");
    ok(P.transfer.taken === true, "taken flag set");
    ok(!P.transfer.saveLinked, "saveLinked stays unset on taken", P.transfer.saveLinked);
}

// ---------- Test 4: no secret → no-op, no network ----------
console.log("Test 4: missing secret short-circuits before any fetch");
{
    P.transfer = { id: "linktest1", registered: true };
    // Wipe the credential slots
    localStorage.removeItem("_kc2");
    delete P.transfer.secret;
    resetFetch(async () => ({ ok: true }));
    const r = await T.transferRegister();
    ok(r === false, "register returns false without a secret");
    ok(fetchLog.length === 0, "no fetch fired at all", fetchLog.length);
    // Restore for later tests
    T.transferSecretSet("0123456789abcdef0123456789abcdef");
}

// ---------- Test 5: claim success arms saveLinked ----------
console.log("Test 5: transferClaimId success arms saveLinked in the same call");
{
    P.transfer = { id: null, registered: false };
    resetFetch(async () => ({ ok: true, id: "freshid1", existing: false }));
    const r = await T.transferClaimId("freshid1");
    ok(r === "ok", "claim returns ok", r);
    ok(P.transfer.saveLinked === true, "claim arms saveLinked", P.transfer.saveLinked);
}

// ---------- Test 6: status line states ----------
console.log("Test 6: transferLinkStatusHtml renders exactly one state each");
{
    const linked = T.transferLinkStatusHtml({ saveLinked: true });
    ok(linked.includes("tr-link-ok"), "linked state uses tr-link-ok class");
    ok(!linked.includes("tr-link-retry"), "linked state has no retry button");
    const taken = T.transferLinkStatusHtml({ taken: true });
    ok(taken.includes("tr-link-bad"), "taken state uses tr-link-bad class");
    ok(!taken.includes("tr-link-retry"), "taken state has no retry button (hopeless)");
    const unlinked = T.transferLinkStatusHtml({});
    ok(unlinked.includes("tr-link-ng"), "unlinked state uses tr-link-ng class");
    ok(unlinked.includes('id="tr-link-retry"'), "unlinked state offers the manual retry button");
}

// ---------- Test 7: modal open background-relinks when unlinked ----------
console.log("Test 7: renderTransferRoot fires background relink when unlinked");
{
    P.transfer = { id: "linktest1", registered: true };
    resetFetch(async () => ({ ok: true }));
    T.renderTransferRoot();
    await tick();
    ok(registerCalls().length === 1, "unlinked modal open fires one background register", registerCalls().length);
    await tick();
    ok(P.transfer.saveLinked === true, "background relink arms saveLinked", P.transfer.saveLinked);
}

// ---------- Test 8: no relink when taken (hopeless) ----------
console.log("Test 8: renderTransferRoot does not relink when taken");
{
    P.transfer = { id: "linktest1", registered: true, taken: true };
    resetFetch(async () => ({ ok: true }));
    T.renderTransferRoot();
    await tick();
    ok(registerCalls().length === 0, "taken state skips the hopeless retry", registerCalls().length);
}

// ---------- Test 9: no relink when already linked ----------
console.log("Test 9: renderTransferRoot does not relink when already linked");
{
    P.transfer = { id: "linktest1", registered: true, saveLinked: true };
    resetFetch(async () => ({ ok: true }));
    T.renderTransferRoot();
    await tick();
    ok(registerCalls().length === 0, "linked state does not waste a register call", registerCalls().length);
}

// ---------- Test 10: tabs markup embeds the status line ----------
console.log("Test 10: renderTransferTabs embeds the correct status line");
{
    P.transfer = { id: "linktest1", registered: true, saveLinked: true };
    T.renderTransferTabs("send");
    const html = document.querySelector("#defaultModal").innerHTML;
    ok(html.includes("tr-link-ok"), "linked modal markup carries tr-link-ok", html.slice(0, 120));
    P.transfer = { id: "linktest1", registered: true };
    T.renderTransferTabs("send");
    const html2 = document.querySelector("#defaultModal").innerHTML;
    ok(html2.includes("tr-link-ng") && html2.includes('id="tr-link-retry"'), "unlinked modal markup carries warning + retry");
}

// ---------- Test 11: objectValidation coerces strict booleans ----------
console.log("Test 11: objectValidation strict-boolean coercion of transfer flags");
{
    P.transfer = { id: "linktest1", registered: true, saveLinked: "yes", taken: 1 };
    T.objectValidation(false);
    ok(P.transfer.saveLinked === false, "truthy non-boolean saveLinked coerced to false", P.transfer.saveLinked);
    ok(P.transfer.taken === false, "truthy non-boolean taken coerced to false", P.transfer.taken);
    P.transfer = { id: "linktest1", registered: true, saveLinked: true, taken: false };
    T.objectValidation(false);
    ok(P.transfer.saveLinked === true, "genuine saveLinked survives validation");
    P.transfer.saveLinked = undefined;
    T.objectValidation(false);
    ok(P.transfer.saveLinked === false, "missing saveLinked becomes explicit false");
}

// ---------- Test 12: boot retry skips taken ----------
console.log("Test 12: transferBootRetry does not fire when taken");
{
    P.transfer = { id: "linktest1", registered: true, taken: true };
    resetFetch(async () => ({ ok: true }));
    T.transferBootRetry();
    await tick();
    ok(registerCalls().length === 0, "boot retry skips the hopeless taken state", registerCalls().length);
    P.transfer = { id: "linktest1", registered: true };
    T.transferBootRetry();
    await tick();
    ok(registerCalls().length === 1, "boot retry fires when unlinked and not taken", registerCalls().length);
}

// ---------- Test 13: no-secret state renders the honest key-lost status ----------
console.log("Test 13: missing secret renders key-lost status, not network blame");
{
    localStorage.removeItem("_kc2");
    delete P.transfer.secret;
    const html = T.transferLinkStatusHtml({});
    ok(html.includes("tr-link-bad"), "no-key state uses the bad class");
    ok(!html.includes("tr-link-retry"), "no-key state offers no retry button (hopeless)");
    T.transferSecretSet("0123456789abcdef0123456789abcdef");
    const html2 = T.transferLinkStatusHtml({});
    ok(html2.includes("tr-link-ng"), "with a secret the unlinked warning returns");
}

// ---------- Test 14: persistence — saveLinked lands in the snapshot ----------
console.log("Test 14: saveLinked persists into the game snapshot");
{
    P.transfer = { id: "linktest1", registered: true };
    resetFetch(async () => ({ ok: true }));
    await T.transferRegister();
    const snap = JSON.parse(global.__gameSnapshot.playerData);
    ok(snap.transfer.saveLinked === true, "saveLinked true in serialized playerData", snap.transfer && snap.transfer.saveLinked);
}

// ---------- Test 15: retry button click drives the full flow ----------
console.log("Test 15: retry button click — disable, register, live re-render");
{
    P.transfer = { id: "linktest1", registered: true };
    resetFetch(async () => ({ ok: true }));
    T.renderTransferTabs("send");
    const btn = document.querySelector("#tr-link-retry");
    ok(typeof btn.onclick === "function", "retry button has a wired handler");
    const p = btn.onclick();
    ok(btn.disabled === true, "button disabled while retry in flight");
    await p;
    await tick();
    ok(P.transfer.saveLinked === true, "retry click arms saveLinked", P.transfer.saveLinked);
    const html = document.querySelector("#defaultModal").innerHTML;
    ok(html.includes("tr-link-ok"), "modal re-rendered to the linked state after retry");
}

// ---------- Test 16: closed modal guard — no re-render when marker gone ----------
console.log("Test 16: background relink does not re-render a closed modal");
{
    P.transfer = { id: "linktest1", registered: true };
    resetFetch(async () => ({ ok: true }));
    T.renderTransferRoot();
    // Simulate the user closing/replacing the modal mid-flight: overwrite
    // the modal content with a sentinel AND make #transfer-tab unfindable,
    // exactly what a real close does. The patch lands synchronously, before
    // the background register's .then can fire.
    const realQS = document.querySelector;
    document.querySelector = (s) => (s === "#transfer-tab" ? null : realQS(s));
    document.querySelector("#defaultModal").innerHTML = "SENTINEL-CLOSED";
    await tick();
    document.querySelector = realQS;
    ok(registerCalls().length >= 1, "background register still fired");
    ok(P.transfer.saveLinked === true, "state armed even without re-render");
    ok(document.querySelector("#defaultModal").innerHTML === "SENTINEL-CLOSED",
        "closed modal NOT re-rendered (sentinel survives)",
        String(document.querySelector("#defaultModal").innerHTML).slice(0, 60));
}

console.log(`\nAll ${passed} transfer link tests passed.`);
};

// The eval'd game modules leave live timers behind (cloudsave/retry polling),
// which would keep the node process alive forever after the assertions finish —
// so exit explicitly once main() settles instead of waiting for handles to drain.
main().then(() => process.exit(0)).catch(e => { console.error(e.message || e); process.exit(1); });
