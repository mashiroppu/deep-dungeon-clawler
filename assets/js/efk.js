// ===== Effekseer (tktk) realtime effect player =====
// Lazily creates a WebGL canvas overlay and plays .efkefc effects converted
// from the tktk01/tktk02 Effekseer projects, via EffekseerForWebGL.
// NOTE: the global effekseer.* API is deprecated — everything goes through
// a EffekseerContext (createContext()). ABILITY_FX uses { efk: "pack/Name" }.

const EFK_WASM = "./assets/js/vendor/effekseer/effekseer.wasm";
const EFK_BASE = "./assets/effects/efk/";

const EfkPlayer = {
    _state: "idle", // idle | loading | ready | failed
    _canvas: null,
    _wrap: null,
    _ctx: null,      // EffekseerContext
    _effects: {},    // url -> EffekseerEffect
    _handles: new Set(),
    _raf: 0,
    _pending: [],

    // Create the overlay canvas + GL context once, then init the wasm runtime.
    // `host` defaults to #enemyPanel; dev pages can pass their own container.
    ensure(host) {
        if (this._state !== "idle") return;
        this._state = "loading";
        const wrap = host || document.querySelector("#enemyPanel");
        if (!wrap || typeof effekseer === "undefined") { this._state = "failed"; return; }
        this._wrap = wrap;
        const canvas = document.createElement("canvas");
        canvas.className = "efk-canvas";
        canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;";
        wrap.appendChild(canvas);
        this._canvas = canvas;
        const gl = canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
        if (!gl) { this._state = "failed"; console.warn("[efk] WebGL unavailable"); return; }
        this._resize();
        effekseer.initRuntime(EFK_WASM, () => {
            try {
                const ctx = effekseer.createContext();
                ctx.init(gl, {});
                this._ctx = ctx;
                this._state = "ready";
                this._applyCamera();
                const q = this._pending; this._pending = [];
                q.forEach(p => this.play(p.path, p.opts));
            } catch (e) {
                this._state = "failed";
                console.warn("[efk] init failed", e);
            }
        }, (err) => {
            this._state = "failed";
            console.warn("[efk] wasm load failed", err);
        });
    },

    _resize() {
        const c = this._canvas, w = this._wrap;
        if (!c || !w) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        c.width = Math.max(1, Math.round(w.clientWidth * dpr));
        c.height = Math.max(1, Math.round(w.clientHeight * dpr));
        if (this._state === "ready") this._applyCamera();
    },

    // Ortho camera: 1 world unit = 1 CSS px, origin at panel center.
    _applyCamera() {
        const w = this._wrap.clientWidth, h = this._wrap.clientHeight;
        this._ctx.setProjectionOrthographic(w, h, 0.1, 100);
        this._ctx.setCameraLookAt(0, 0, 10, 0, 0, 0, 0, 1, 0);
    },

    // Effects stream resources async — ctx.play() returns null until loaded,
    // so queue plays until the effect's onload fires.
    _load(key, url, scale, onPlay) {
        let fx = this._effects[key];
        if (fx && fx.__ready) return onPlay(fx);
        if (!fx) {
            fx = this._ctx.loadEffect(url, scale, () => {
                fx.__ready = true;
                (fx.__waiters || []).splice(0).forEach(w => w());
            }, (reason, path) => {
                console.warn("[efk] load failed", reason, path);
            });
            fx.__waiters = [];
            this._effects[key] = fx;
        }
        fx.__waiters.push(() => onPlay(fx));
    },

    // opts: { scale, dx, dy (CSS px offset from center), speed }
    play(path, opts = {}) {
        if (this._state === "failed") return null;
        if (this._state !== "ready") { this._pending.push({ path, opts }); this.ensure(); return null; }
        if (!this._wrap) this.ensure();
        const url = EFK_BASE + path + ".efkefc";
        const scale = opts.scale ?? 1;
        this._resize();
        this._load(url + "|" + scale, url, scale, (fx) => {
            const h = this._ctx.play(fx, opts.dx || 0, -(opts.dy || 0), 0);
            if (!h) return;
            if (opts.speed) h.setSpeed(opts.speed);
            this._handles.add(h);
            if (!this._raf) this._raf = requestAnimationFrame(() => this._tick());
        });
        return null;
    },

    _tick() {
        this._raf = 0;
        for (const h of this._handles) {
            let alive = true;
            try { alive = h.exists; } catch (e) { alive = false; }
            if (!alive) this._handles.delete(h);
        }
        if (this._handles.size) {
            this._ctx.update();
            this._ctx.draw();
            this._raf = requestAnimationFrame(() => this._tick());
        }
    },

    stopAll() {
        try { this._ctx && this._ctx.stopAll(); } catch (e) {}
        this._handles.clear();
        if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    },
};

// Convenience wrapper used by ABILITY_FX entries: { efk: "tktk02/Tktk02_Fire1", ... }
const playEfkFx = (def) => {
    EfkPlayer.play(def.efk, { scale: def.scale, dx: def.dx, dy: def.dy, speed: def.speed });
};

// Re-fit the ortho camera when the panel is resized.
window.addEventListener("resize", () => { if (EfkPlayer._state === "ready") EfkPlayer._resize(); });
