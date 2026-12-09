// mirror-core.js — 実コードミラーリング基盤（汎用・依存ゼロ）
//
// ゲームの実スクリプトを Node で eval し、時間と乱数だけを制御下に置く。
// 再実装は必ず実態とズレる（dcrpg レビューで採掘ミス3件の教訓）——
// この基盤は「実コードをそのまま回す」ことでズレを構造的に排除する。
//
// 構成:
//   VirtualClock        — setTimeout/setInterval/Date.now/performance.now/rAF を
//                         一本の仮想時間軸に統一。runFor(ms) で高速巻き取り
//   installSeededRandom — Math.random を mulberry32 で決定化（戦利品・敵生成・
//                         ダメージ分散・クリット全てが seed 再現可能になる）
//   makeDomStubs        — DOM/localStorage/Howl のスタブ群
//   evalGameScripts     — ファイル連結 eval（prelude/epilogue 注入つき）
//
// 設計原則:
//   - ゲームコードには一切手を入れない。環境だけを偽装する
//   - グローバル汚染は install/restore ペアで管理。同時に動かすゲームは1つ
//   - fail-fast: 不正な引数は即 throw。静かに腐らない

"use strict";

// ========== 決定的乱数 ==========

// mulberry32 — 32bit seed の軽量PRNG。再現性が全てなので暗号強度は不要
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Math.random を決定的に置き換える。戻り値の restore() で元に戻す
function installSeededRandom(seed) {
    if (!Number.isInteger(seed)) throw new Error("installSeededRandom: seed must be an integer");
    const original = Math.random;
    Math.random = mulberry32(seed);
    return { restore() { Math.random = original; } };
}

// ========== 仮想時計 ==========
//
// ゲームの戦闘は setTimeout 再帰チェーン + Date.now() 直読み（combatNow）の
// ハイブリッドで駆動される。両方を同じ仮想時間軸に乗せないと、
// 「タイマーは進んだのに時刻が進まない」不整合で動作が変わる。
// このクラスは両者を完全に同期させる。

class VirtualClock {
    constructor(startNow = 1_000_000_000) {
        if (!Number.isFinite(startNow)) throw new Error("VirtualClock: startNow must be finite");
        this._now = startNow;
        this._queue = [];      // 二分ヒープ不要: 実ゲームの同時生存タイマーはごく少数
        this._nextId = 1;
        this._seq = 0;         // 同刻タスクのFIFO順保証
        this._timersFired = 0; // 統計用
    }

    now() { return this._now; }

    setTimeout(fn, ms, ...args) {
        if (typeof fn !== "function") throw new Error("VirtualClock.setTimeout: fn must be a function");
        const delay = Number.isFinite(ms) ? Math.max(0, ms) : 0;
        const task = {
            id: this._nextId++,
            time: this._now + delay,
            seq: this._seq++,
            fn, args,
            interval: 0,
            cancelled: false,
        };
        this._queue.push(task);
        return task.id;
    }

    setInterval(fn, ms, ...args) {
        if (typeof fn !== "function") throw new Error("VirtualClock.setInterval: fn must be a function");
        const delay = Number.isFinite(ms) && ms > 0 ? ms : 1;
        const task = {
            id: this._nextId++,
            time: this._now + delay,
            seq: this._seq++,
            fn, args,
            interval: delay,
            cancelled: false,
        };
        this._queue.push(task);
        return task.id;
    }

    clearTimeout(id) {
        const task = this._queue.find(t => t.id === id);
        if (task) task.cancelled = true;
    }
    clearInterval(id) { this.clearTimeout(id); }

    // 次に発火するタスクの時刻。なければ null
    peekTime() {
        this._compact();
        if (!this._queue.length) return null;
        let min = Infinity;
        for (const t of this._queue) min = Math.min(min, t.time);
        return min;
    }

    pendingCount() {
        this._compact();
        return this._queue.length;
    }

    _compact() {
        if (this._queue.length > 64) this._queue = this._queue.filter(t => !t.cancelled);
    }

    // 次のタスクを1件取り出す（時刻順・同刻はFIFO）
    _pop() {
        let bestIdx = -1;
        for (let i = 0; i < this._queue.length; i++) {
            const t = this._queue[i];
            if (t.cancelled) continue;
            if (bestIdx === -1 || t.time < this._queue[bestIdx].time ||
                (t.time === this._queue[bestIdx].time && t.seq < this._queue[bestIdx].seq)) {
                bestIdx = i;
            }
        }
        if (bestIdx === -1) return null;
        const task = this._queue[bestIdx];
        this._queue.splice(bestIdx, 1);
        return task;
    }

    // 仮想時間を ms だけ進め、その間に発火するタスクを全て実行する。
    // コールバック内で新たに予約されたタスクも、horizon 内なら実行される。
    // onTaskExecuted(task) がセットされていれば各タスク実行後に呼ぶ
    // （hp差分イベント捕捉等の計装フック — ミラーハーネスの観測眼）
    // 戻り値: 発火したタスク数
    runFor(ms) {
        if (!Number.isFinite(ms) || ms < 0) throw new Error("VirtualClock.runFor: ms must be a non-negative finite number");
        const horizon = this._now + ms;
        let fired = 0;
        for (;;) {
            const task = this._pop();
            if (!task || task.time > horizon) {
                if (task) this._queue.push(task); // 取り出しすぎた——戻す
                break;
            }
            this._now = task.time;
            if (task.interval > 0 && !task.cancelled) {
                // interval は発火時刻基準で次回を予約（ドリフトなし）。
                // next は必ず this._now(=task.time) より未来なので取りこぼしは起きない
                this._queue.push({ ...task, time: task.time + task.interval, seq: this._seq++ });
            }
            if (!task.cancelled) {
                task.fn(...task.args);
                this._timersFired++;
                fired++;
                if (this.onTaskExecuted) this.onTaskExecuted(task);
            }
        }
        this._now = horizon;
        return fired;
    }

    // キューが空になるか上限に達するまで回す。戦闘終了待ちに使う。
    // 戻り値: { fired, elapsed, exhausted } — exhausted=true は上限到達（＝戦闘が終わらなかった）
    runUntilIdle(maxMs = 300000) {
        const start = this._now;
        const horizon = start + maxMs;
        let fired = 0;
        for (;;) {
            const task = this._pop();
            if (!task) return { fired, elapsed: this._now - start, exhausted: false };
            if (task.time > horizon) {
                this._queue.push(task);
                this._now = horizon;
                return { fired, elapsed: this._now - start, exhausted: true };
            }
            this._now = task.time;
            if (task.interval > 0 && !task.cancelled) {
                let next = task.time + task.interval;
                while (next <= this._now) next += task.interval;
                this._queue.push({ ...task, time: next, seq: this._seq++ });
            }
            if (!task.cancelled) {
                task.fn(...task.args);
                this._timersFired++;
                fired++;
                if (this.onTaskExecuted) this.onTaskExecuted(task);
            }
        }
    }

    // グローバルに仮装する。Date.now / performance.now / setTimeout / setInterval /
    // clearTimeout / clearInterval / requestAnimationFrame を置き換える。
    // 戻り値の restore() で全て元に戻す。
    installInto(g) {
        const clock = this;
        const orig = {
            setTimeout: g.setTimeout,
            clearTimeout: g.clearTimeout,
            setInterval: g.setInterval,
            clearInterval: g.clearInterval,
            dateNow: Date.now,
            performanceNow: g.performance && g.performance.now,
            raf: g.requestAnimationFrame,
            caf: g.cancelAnimationFrame,
        };
        const boundPerf = orig.performanceNow && g.performance ? orig.performanceNow.bind(g.performance) : null;
        g.setTimeout = (fn, ms, ...args) => clock.setTimeout(fn, ms, ...args);
        g.clearTimeout = (id) => clock.clearTimeout(id);
        g.setInterval = (fn, ms, ...args) => clock.setInterval(fn, ms, ...args);
        g.clearInterval = (id) => clock.clearInterval(id);
        Date.now = () => clock.now();
        if (g.performance) g.performance.now = () => clock.now();
        g.requestAnimationFrame = (fn) => clock.setTimeout(fn, 16);
        g.cancelAnimationFrame = (id) => clock.clearTimeout(id);
        return {
            restore() {
                g.setTimeout = orig.setTimeout;
                g.clearTimeout = orig.clearTimeout;
                g.setInterval = orig.setInterval;
                g.clearInterval = orig.clearInterval;
                Date.now = orig.dateNow;
                if (g.performance && boundPerf) g.performance.now = boundPerf;
                if (orig.raf !== undefined) g.requestAnimationFrame = orig.raf;
                if (orig.caf !== undefined) g.cancelAnimationFrame = orig.caf;
            },
        };
    }
}

// ========== DOM / 環境スタブ ==========

// ゲームが触れる全てのDOM操作を飲み込む偽要素。
// 実際のレイアウトは存在しないので、全て no-op / 空値を返す。
function fakeEl() {
    return {
        innerHTML: "", textContent: "", className: "", style: {},
        dataset: {}, value: "", disabled: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        appendChild() {}, remove() {}, addEventListener() {},
        querySelector: () => fakeEl(), querySelectorAll: () => [],
        scrollTop: 0, scrollHeight: 0, parentNode: null,
        onclick: null, isConnected: false,
        closest: () => null,
        getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }),
    };
}

// DOM・localStorage・Howl スタブをグローバルにinstallする。
// 戻り値: { restore, elements } — elements はセレクタ→偽要素のMapで、
// innerHTML の書き込み内容を検査できる（ログ解析・状態確認用）
function makeDomStubs(g) {
    const elements = new Map();
    const getEl = (sel) => {
        if (!elements.has(sel)) elements.set(sel, fakeEl());
        return elements.get(sel);
    };
    const orig = {
        document: g.document,
        localStorage: g.localStorage,
        window: g.window,
        performance: g.performance,
        Howl: g.Howl,
        Image: g.Image,
        fetch: g.fetch,
        addEventListener: g.addEventListener,
        removeEventListener: g.removeEventListener,
        dispatchEvent: g.dispatchEvent,
    };
    g.document = {
        querySelector: (s) => getEl(s),
        querySelectorAll: () => [],
        getElementById: (s) => getEl("#" + s),
        createElement: () => fakeEl(),
        body: fakeEl(),
        addEventListener() {},
        hidden: false,
        visibilityState: "visible",
    };
    g.localStorage = {
        _d: {},
        getItem(k) { return this._d[k] ?? null; },
        setItem(k, v) { this._d[k] = String(v); },
        removeItem(k) { delete this._d[k]; },
    };
    g.window = g;
    // window.addEventListener — main.js の boot は load イベント内にある。
    // no-op にすることで boot が発火せず、ハーネスが初期化を完全制御できる
    g.addEventListener = () => {};
    g.removeEventListener = () => {};
    g.dispatchEvent = () => false;
    if (!g.performance) g.performance = { now: () => Date.now() };
    g.Howl = class {
        constructor() { this._playing = false; }
        play() { this._playing = true; return 0; }
        pause() { this._playing = false; }
        stop() { this._playing = false; }
        unload() {}
        on() {}
        once() {}
        volume() { return this; }
        rate() { return this; }
        seek() { return this; }
        playing() { return this._playing; }
        fade() {}
    };
    g.Image = class { constructor() { this.src = ""; this.onload = null; } };
    g.fetch = () => Promise.reject(new Error("mirror: network is unavailable in simulation"));
    return {
        elements,
        restore() {
            for (const [k, v] of Object.entries(orig)) {
                if (v === undefined) delete g[k];
                else g[k] = v;
            }
        },
    };
}

// ========== eval ローダ ==========

// ゲームスクリプトを1つのスコープに連結 eval する。
//   files:    読み込み済みソース文字列の配列（ロード順 = 依存順）
//   prelude:  eval 先頭に注入するスタブ定義（main.js 代替関数など）
//   epilogue: eval 末尾に注入する公開コード（globalThis.__mirror = {...} 等）
//
// const/let/function は eval スコープ内に閉じるが、epilogue は同じスコープに
// いるので全ての内部シンボルにアクセスできる。これがミラーリングの鍵。
function evalGameScripts(files, { prelude = "", epilogue = "" } = {}) {
    if (!Array.isArray(files) || files.length === 0) throw new Error("evalGameScripts: files must be a non-empty array");
    const combined = prelude + "\n;\n" + files.join("\n;\n") + "\n;\n" + epilogue;
    // 直接 eval: このスコープで実行すると game の function 宣言が衝突しうるので、
    // new Function で独立した関数スコープに閉じ込める
    const runner = new Function(combined);
    runner();
}

module.exports = {
    mulberry32,
    installSeededRandom,
    VirtualClock,
    makeDomStubs,
    evalGameScripts,
};
