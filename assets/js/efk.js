// ===== Effekseer (tktk) realtime effect player =====
// Lazily creates a WebGL canvas overlay and plays .efkefc effects converted
// from the tktk01/tktk02 Effekseer projects, via EffekseerForWebGL.
// NOTE: the global effekseer.* API is deprecated — everything goes through
// a EffekseerContext (createContext()). ABILITY_FX uses { efk: "pack/Name" }.

const EFK_WASM = "./assets/js/vendor/effekseer/effekseer.wasm";
const EFK_BASE = "./assets/effects/efk/";

// World->camera view matrix, column-major (three.js Matrix4.lookAt layout).
const _lookAtMatrix = (eye, target, up) => {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
        -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
        -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
        1
    ]);
};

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
        // 1 canvas px = 1 world unit = 1 CSS px. No DPR scaling while
        // debugging — keeps viewport math trivially verifiable.
        c.width = Math.max(1, Math.round(w.clientWidth));
        c.height = Math.max(1, Math.round(w.clientHeight));
        if (this._state === "ready") this._applyCamera();
    },

    // Symmetric ortho projection + lookAt view, built as column-major
    // Float32Arrays exactly like three.js Matrix4 (proven convention for
    // this runtime — see EffekseerForWebGL Sample). World origin = screen
    // center, 1 world unit = 1 CSS px.
    _view: "front",
    setView(mode) {
        this._view = mode === "top" ? "top" : "front";
        if (this._state === "ready") this._applyCamera();
    },
    _applyCamera() {
        const w = this._wrap.clientWidth, h = this._wrap.clientHeight;
        // ortho: left=-w/2 right=w/2 bottom=-h/2 top=h/2, near=0.1 far=100
        this._ctx.setProjectionMatrix(new Float32Array([
            2 / w, 0, 0, 0,
            0, 2 / h, 0, 0,
            0, 0, -2 / (100 - 0.1), 0,
            0, 0, -(100 + 0.1) / (100 - 0.1), 1
        ]));
        // front: camera at +Z looking -Z, +Y up. top: camera at +Y looking
        // -Y (ground plane), screen-up = -Z.
        const eye = this._view === "top" ? [0, 10, 0] : [0, 0, 10];
        const up = this._view === "top" ? [0, 0, -1] : [0, 1, 0];
        this._ctx.setCameraMatrix(_lookAtMatrix(eye, [0, 0, 0], up));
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
            // World origin is screen center now (symmetric ortho). dx/dy are
            // CSS px offsets; dy positive = downward on screen.
            let px, py, pz;
            if (this._view === "top") {
                // top camera: screen-right = +X, screen-down = +Z
                px = opts.dx || 0; py = 0; pz = opts.dy || 0;
            } else {
                px = opts.dx || 0; py = -(opts.dy || 0); pz = 0;
            }
            const handle = this._ctx.play(fx, px, py, pz);
            if (!handle) return;
            if (opts.speed) handle.setSpeed(opts.speed);
            this._handles.add(handle);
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
            // Official sample sets camera matrices every frame right before
            // draw() — do the same; setting once at init proved unreliable.
            this._applyCamera();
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
