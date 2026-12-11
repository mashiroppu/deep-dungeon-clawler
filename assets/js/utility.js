// Format large numbers
// Central crystal grant — every acquisition path goes through here.
// Flat amounts only (no affix/difficulty scaling by design) and a hard storage cap.
const addCrystals = (n) => {
    const cap = ((typeof BAL !== "undefined" && BAL.crystals) || {}).cap ?? 9999;
    const add = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    player.crystals = Math.min(cap, Math.max(0, Number(player.crystals) || 0) + add);
};

const nFormatter = (num) => {
    let lookup = [
        { value: 1, symbol: "" },
        { value: 1e3, symbol: "k" },
        { value: 1e6, symbol: "M" },
        { value: 1e9, symbol: "B" },
        { value: 1e12, symbol: "T" },
        { value: 1e15, symbol: "P" },
        { value: 1e18, symbol: "E" }
    ];
    let rx = /\.0+$|(\.[0-9]*[1-9])0+$/;
    let item = lookup.slice().reverse().find(function (item) {
        return num >= item.value;
    });
    return item ? (num / item.value).toFixed(2).replace(rx, "$1") + item.symbol : "0";
}

// Get a randomized number between 2 integers
const randomizeNum = (min, max) => {
    min = Math.ceil(min);
    max = Math.floor(max);
    return Math.round(Math.floor(Math.random() * (max - min + 1)) + min); //The maximum is inclusive and the minimum is inclusive 
}

// Get a randomized decimal between 2 numbers
const randomizeDecimal = (min, max) => {
    return Math.random() * (max - min) + min;
}

// Name display width: ASCII = 1, non-ASCII (e.g. Japanese) = 2. Max allowed width is 16 ('a' x 16)
const NAME_MAX_WIDTH = 16;
const nameWidth = (name) => {
    let w = 0;
    for (const ch of name) {
        w += (ch.codePointAt(0) > 0x7f) ? 2 : 1;
    }
    return w;
}
const isValidNameWidth = (name) => nameWidth(name) <= NAME_MAX_WIDTH;
// Day clock: 1 in-game day = 6000 seconds (100 minutes). Displays as
// "Day N, MM:SS" / "N日 MM:SS" and freezes at day 99.
const DAY_SECONDS = 6000;
const DAY_CAP = 99;
const formatDayTime = (sec) => {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    let day = Math.floor(sec / DAY_SECONDS);
    let rem = sec % DAY_SECONDS;
    if (day >= DAY_CAP) { day = DAY_CAP; rem = DAY_SECONDS - 1; }
    const mm = String(Math.floor(rem / 60)).padStart(2, "0");
    const ss = String(rem % 60).padStart(2, "0");
    return tParams("dgn.dayTime", { d: day, t: `${mm}:${ss}` });
};

// UI micro-animation helpers: restart a one-shot CSS animation without inline
// display hacks, and drive battle bars through scaleX so movement stays on the
// compositor instead of relayouting the width property every frame.
const restartCssAnim = (el, cls) => {
    if (!el) return;
    const readAnimNames = () => {
        const out = new Set();
        if (typeof getComputedStyle !== "function") return out;
        for (const pseudo of [null, "::before", "::after"]) {
            try {
                for (const name of getComputedStyle(el, pseudo).animationName.split(",")) {
                    const trimmed = name.trim();
                    if (trimmed && trimmed !== "none") out.add(trimmed);
                }
            } catch (e) { /* jsdom/test doubles expose no pseudo styles */ }
        }
        return out;
    };
    el.classList.remove(cls);
    void el.offsetWidth;
    const baseNames = readAnimNames();
    const seq = (el._cssAnimSeq || 0) + 1;
    el._cssAnimSeq = seq;
    el.classList.add(cls);
    // Clean up only after this class's own animation finishes. animationend
    // bubbles, so an unfiltered listener would let a child pop truncate a
    // parent screen wipe (and vice versa). A duration fallback covers classes
    // whose keyframes live on a descendant (inventory content shake) or are
    // suppressed by reduced-motion/cascade.
    const names = readAnimNames();
    for (const name of baseNames) names.delete(name);
    const onEnd = (e) => {
        if (el._cssAnimSeq !== seq || !names.has(e.animationName)) return;
        el.removeEventListener("animationend", onEnd);
        el.classList.remove(cls);
    };
    if (names.size) el.addEventListener("animationend", onEnd);
    setTimeout(() => {
        if (el._cssAnimSeq !== seq) return;
        el.removeEventListener("animationend", onEnd);
        el.classList.remove(cls);
    }, 850);
};
const setBarFill = (el, pct) => {
    if (!el) return;
    const v = Math.max(0, Math.min(100, Number(pct) || 0));
    el.style.width = "100%";
    el.style.setProperty("--fill", (v / 100).toFixed(4));
};
// Short count-up/down used by HUD counters. The final value is written first
// by callers as a no-animation fallback; this merely interpolates visibly when
// rAF is available.
const animateNumericText = (el, from, to, format, duration = 360) => {
    if (!el) return;
    const a = Number(from), b = Number(to);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a === b || typeof requestAnimationFrame !== "function") {
        el.textContent = format(b);
        return;
    }
    const start = performance.now();
    const tick = (now = performance.now()) => {
        if (el.isConnected === false) return;
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = format(a + (b - a) * eased);
        if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
};
