// Bundle eval check: evals dist/assets/js/bundle.js (obfuscated build output)
// under the same DOM/localStorage stubs as test_smoke.js to catch top-level
// breakage from obfuscation (renameGlobals). Run: node test_bundle_eval.js
const fs = require("fs");
const path = require("path");

function fakeEl() {
    const style = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}) });
    const base = {
        innerHTML: "", textContent: "", className: "", style,
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null,
        onclick: null,
    };
    return new Proxy(base, {
        get(t, k) {
            if (k in t) return t[k];
            if (typeof k === "string") return () => fakeEl();
            return undefined;
        },
    });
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
    documentElement: fakeEl(),
    addEventListener() {},
    removeEventListener() {},
    createDocumentFragment: () => fakeEl(),
};
global.localStorage = {
    _d: {},
    getItem(k) { return this._d[k] ?? null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
};
global.window = global;
global.window.addEventListener = () => {};
global.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
global.getComputedStyle = () => new Proxy({}, { get: () => "" });
global.performance = { now: () => Date.now() };
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.navigator = { userAgent: "node-test", clipboard: { writeText: async () => {} } };
global.location = { href: "http://localhost/", protocol: "http:" };
global.fetch = async () => ({ ok: true, json: async () => ({}) });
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
global.Howler = { volume() {}, mute() {} };

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "assets/js", f), "utf8");
const bundle = fs.readFileSync(path.join(__dirname, "..", "dist/assets/js/bundle.js"), "utf8");

// disableConsoleOutput replaces console.* with noops inside the bundle, which
// would also silence our own reporting — keep real references
const realLog = console.log.bind(console);
const realErr = console.error.bind(console);

try {
    // Mirror dist/index.html load order: balance -> override -> bundle
    eval(read("balance.js") + "\n;\n" + read("balance_override.js") + "\n;\n" + bundle);
    realLog("ok - bundle eval completed, no top-level exceptions");
    // The 4 buttons that used to be inline onclick must be bound by the bundle
    for (const sel of ["#btn-open-inventory", "#btn-loadout", "#btn-tips", "#btn-close-inventory"]) {
        if (typeof getEl(sel).onclick !== "function") throw new Error(`${sel} not bound`);
    }
    realLog("ok - 4 id-bound button handlers present");
} catch (e) {
    realErr(`FAIL - bundle eval threw: ${e && e.stack ? e.stack.split("\n").slice(0, 4).join("\n") : e}`);
    process.exit(1);
}
// The bundle registers game timers; without this the process never exits
process.exit(0);
