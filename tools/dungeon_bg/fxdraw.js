/* ============================================================
 * FXDraw v2 — プロシージャル・デザイン総合ライブラリ
 * ------------------------------------------------------------
 * Node.js 用（依存ゼロ）: const FXD = require("./fxdraw.js")
 *
 * 8つのデザイン領域を1ファイルでカバーする:
 *   [Glow]    float加算フレームバッファ + 発光プリミティブ + 指数トーンマップ
 *             → mix-blend-mode: screen 前提のエフェクトスプライトシート生成
 *   [Pixel]   パレット索引グリッド + アウトライン自動抽出
 *             → crispEdges なSVGアイコン / PNGプレビュー生成
 *   [Noise]   シード付き Perlin ノイズ + fBm + domain warp（タイル化対応）
 *             → 有機表現の土台
 *   [Organic] 炎・煙・水しぶき — Noise+Glow による有機エフェクト（ループ対応）
 *   [Arc]     雷（midpoint displacement）・魔法陣/シジル — 幾何エフェクト
 *   [Vector]  SVGシーン構築（svgdraw 吸収）— フラットデザイン・アイコン・イラスト
 *   [Raster]  SDFラスタライザ + UI kit + テクスチャ — PNG出力の実用資材
 *
 * 設計思想（重要）:
 *   - screen合成では「暗部は描けない」。黒=透過なので、暗さは明暗対比で表現する
 *   - 発光の重なりは 1-exp(-x) の指数飽和で自然に白へ収束させる（硬いクリップ禁止）
 *   - 2x SSAA がデフォルト。プロシージャル感を消す第一歩はエッジの滑らかさ
 *   - 粒子は「散らす」な「尾を引かせろ」。運動の方向性が読めて初めてエネルギーになる
 *   - 完全な円・直線・一様性は「生成感」の正体。ノイズで必ず崩す
 *
 * 使い方の最小例は examples/ を参照。ワークフロー（生成→目視検証→批評ループ）は
 * 同じディレクトリの SKILL.md を参照。
 * ============================================================ */
"use strict";

const zlib = require("zlib");

// ============================================================
// 乱数・タイムライン・色ユーティリティ
// ============================================================

/** 決定的乱数（再現性が必要なアセット生成に必須） */
function mulberry32(seed) {
    return function () {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** u が [a,b] のどの位置かを 0..1 で。タイムラインの基本 */
const ramp = (u, a, b) => {
    if (a === b) return u < a ? 0 : 1; // 0除算でタイムライン全体がNaN化する事故を防ぐ（ステップに倒す）
    return clamp01((u - a) / (b - a));
};
/** smoothstep イージング */
const smooth = (t) => t * t * (3 - 2 * t);
/** aで立ち上がりbでピーク、cで消える台形パルス（0..1..0）。ワンショット演出の骨格 */
const pulse = (u, a, b, c) => (u < b ? smooth(ramp(u, a, b)) : 1 - smooth(ramp(u, b, c)));

/** "#rrggbb" → [r,g,b] (0..1 float) */
function hexToRgbF(hex) {
    if (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
        throw new Error(`hexToRgbF: "#rrggbb" 形式でない入力（NaN伝播防止のためfail-fast）: ${hex}`);
    }
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
/** [r,g,b] float → "#rrggbb" */
function rgbFToHex(c) {
    return "#" + c.map(v => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0")).join("");
}
/** 色の線形補間。a,b は [r,g,b] float、t=0..1 */
function mixColor(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** [r,g,b] float → [h(0-360), s(0-1), l(0-1)] */
function rgbToHsl(c) {
    const [r, g, b] = c;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn;
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h;
    if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (mx === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
    return [h, s, l];
}
/** [h(0-360), s(0-1), l(0-1)] → [r,g,b] float */
function hslToRgb([h, s, l]) {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) return [l, l, l];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

/**
 * 色彩調和パレット生成。
 * scheme: "analogous"(類似±30°) / "complementary"(補色) / "triadic"(三角±120°)
 *         "split"(分裂補色±150°) / "shades"(同色相の明度階調)
 * @returns ["#rrggbb", ...] 3〜5色
 */
function harmony(baseHex, scheme = "analogous") {
    const [h, s, l] = rgbToHsl(hexToRgbF(baseHex));
    const out = (hh, ss, ll) => rgbFToHex(hslToRgb([hh, ss, ll]));
    switch (scheme) {
        case "complementary": return [out(h, s, l), out(h + 180, s, l)];
        case "triadic": return [out(h, s, l), out(h + 120, s, l), out(h + 240, s, l)];
        case "split": return [out(h, s, l), out(h + 150, s, l), out(h + 210, s, l)];
        case "shades": return [0.2, 0.35, 0.5, 0.65, 0.8].map(ll => out(h, s, ll));
        case "analogous":
        default: return [out(h - 30, s, l), out(h, s, l), out(h + 30, s, l)];
    }
}

/**
 * マルチストップのグラデーションランプ。
 * stops: [[0, "#hex"], [0.5, "#hex"], [1, "#hex"]]、t: 0..1 → [r,g,b] float
 * 炎の色帯・テクスチャの色付けなど「値→色」の変換全般に使う。
 */
function rampColor(stops, t) {
    const cs = stops.map(([pos, hex]) => [pos, hexToRgbF(hex)]);
    t = clamp01(t);
    for (let i = 0; i < cs.length - 1; i++) {
        if (t <= cs[i + 1][0]) {
            const span = cs[i + 1][0] - cs[i][0];
            const lt = span <= 0 ? 0 : (t - cs[i][0]) / span;
            return mixColor(cs[i][1], cs[i + 1][1], lt);
        }
    }
    return cs[cs.length - 1][1].slice();
}

// ============================================================
// PNG エンコーダ（依存ゼロ: zlib + 自前CRC32）
// ============================================================
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();
function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}
function pngChunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
}
/**
 * RGBAバッファ → PNGバッファ。
 * @param width,height px
 * @param rgba Buffer/Uint8Array (width*height*4)
 */
function encodePNG(width, height, rgba) {
    if (!(width > 0) || !(height > 0) || rgba.length !== width * height * 4) {
        throw new Error(`encodePNG: 不正な寸法/バッファ長 width=${width} height=${height} len=${rgba.length} (期待 ${width * height * 4})`);
    }
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; ihdr[9] = 6; // 8bit RGBA
    const raw = Buffer.alloc((width * 4 + 1) * height);
    const src = Buffer.isBuffer(rgba) ? rgba : Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    for (let y = 0; y < height; y++) {
        raw[y * (width * 4 + 1)] = 0; // filter: none
        src.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    }
    const idat = zlib.deflateSync(raw, { level: 9 });
    return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

// ============================================================
// [Glow] 加算発光エンジン
// ============================================================

/**
 * 発光フレームのレンダラー。
 * const g = new FXD.GlowScene(240)           // 正方形 240x240px
 * const g = new FXD.GlowScene(320, 240)      // 横長（斬撃エフェクト等）
 * const g = new FXD.GlowScene(240, { ss: 3 }) // SSAA倍率の変更
 * g.clear()
 * g.glow(cx, cy, r, color, intensity)        // 座標は「出力px単位」で指定（内部でSS倍される）
 * const frame = g.finalize()                 // { width, height, rgba } — composeSheet に直接渡せる
 *
 * 座標系の約束: すべて出力フレームのpx単位。SSAAは内部で隠蔽。
 */
class GlowScene {
    constructor(width, heightOrOpts, maybeOpts) {
        let height = width, opts = {};
        if (typeof heightOrOpts === "number") { height = heightOrOpts; opts = maybeOpts || {}; }
        else if (heightOrOpts) opts = heightOrOpts;
        if (!(width > 0) || !(height > 0)) throw new Error("GlowScene: width/height は正の数が必須: " + width + "x" + height);
        const { ss = 2 } = opts;
        this.w = width;
        this.h = height;
        this.ss = ss;
        this.W = width * ss;
        this.H = height * ss;
        this.buf = new Float32Array(this.W * this.H * 3);
    }
    clear() { this.buf.fill(0); }

    _add(x, y, r, g, b) {
        const W = this.W, H = this.H;
        if (x < 0 || x >= W || y < 0 || y >= H) return;
        const i = (y * W + x) * 3;
        this.buf[i] += r; this.buf[i + 1] += g; this.buf[i + 2] += b;
    }
    _box(cx, cy, rad, fn) {
        const W = this.W, H = this.H;
        const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(W - 1, Math.ceil(cx + rad));
        const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(H - 1, Math.ceil(cy + rad));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(x, y);
    }

    /** 柔らかい放射グロー。power大で急減衰（1.6-2.4が実用域） */
    glow(cx, cy, radius, color, intensity, power = 2.0) {
        if (intensity <= 0 || radius <= 0) return;
        const S = this.ss, x0 = cx * S, y0 = cy * S, rr = radius * S;
        this._box(x0, y0, rr, (x, y) => {
            const dx = x + 0.5 - x0, dy = y + 0.5 - y0;
            const nd = Math.sqrt(dx * dx + dy * dy) / rr;
            if (nd >= 1) return;
            const i = intensity * Math.pow(1 - nd, power);
            this._add(x, y, color[0] * i, color[1] * i, color[2] * i);
        });
    }

    /**
     * 中空オーブ: 殻(72%半径にピーク)+弱い中心。
     * 「重力の井戸」「エネルギー球」の暗い中心を明暗対比で表現する。
     */
    hollowOrb(cx, cy, radius, color, intensity, coreBoost = 0.22) {
        if (intensity <= 0 || radius <= 0) return;
        const S = this.ss, x0 = cx * S, y0 = cy * S, rr = radius * S;
        this._box(x0, y0, rr * 1.15, (x, y) => {
            const dx = x + 0.5 - x0, dy = y + 0.5 - y0;
            const nd = Math.sqrt(dx * dx + dy * dy) / rr;
            if (nd >= 1.15) return;
            const shell = Math.exp(-Math.pow((nd - 0.72) / 0.30, 2));
            const core = coreBoost * Math.exp(-Math.pow(nd / 0.45, 2));
            const edge = nd > 1 ? Math.max(0, 1 - (nd - 1) / 0.15) : 1;
            const i = intensity * (shell + core) * edge;
            this._add(x, y, color[0] * i, color[1] * i, color[2] * i);
        });
    }

    /**
     * 傾斜リング（降着円盤・魔法陣の円）。
     * ryRx: つぶれ率（1=正円、0.45-0.5=円盤らしい傾斜）
     * tilt: 傾斜角rad / spinPhase: 角度明暗の位相（連続変化で回転して見える）
     * arcMod: 0..1 明暗差（大で片側が強く光るドップラー風ビーム）
     */
    ring(cx, cy, rx, ryRx, thickness, color, intensity, tilt = 0, spinPhase = 0, arcMod = 0.55) {
        if (intensity <= 0 || rx <= 0) return;
        if (!(ryRx > 0)) throw new Error("ring: ryRx は正の数が必須（つぶれ率。1=正円）");
        const S = this.ss, x0 = cx * S, y0 = cy * S;
        const rxs = rx * S, ths = thickness * S;
        const ct = Math.cos(-tilt), st = Math.sin(-tilt);
        // バウンディングボックスは楕円の実半径で — 垂直半径は rxs*ryRx なので
        // ryRx>1（縦長）だと正方形ボックス rxs では上下がクリップされる
        this._box(x0, y0, rxs * Math.max(1, ryRx) + ths * 2 + 2, (x, y) => {
            const dx = x + 0.5 - x0, dy = y + 0.5 - y0;
            const ex = dx * ct - dy * st, ey = dx * st + dy * ct;
            const nx = ex, ny = ey / ryRx;
            const d = Math.sqrt(nx * nx + ny * ny);
            const dev = Math.abs(d - rxs);
            if (dev > ths * 2.2) return;
            const prof = Math.exp(-Math.pow(dev / ths, 2));
            const ang = Math.atan2(ey, ex);
            const amod = 1 - arcMod + arcMod * (0.5 + 0.5 * Math.cos(ang - spinPhase));
            const i = intensity * prof * amod;
            this._add(x, y, color[0] * i, color[1] * i, color[2] * i);
        });
    }

    /** 正円の細いリング（衝撃波）。thicknessは半幅の目安 */
    shockwave(cx, cy, radius, thickness, color, intensity) {
        if (intensity <= 0) return;
        const S = this.ss, x0 = cx * S, y0 = cy * S, rr = radius * S, ths = thickness * S;
        this._box(x0, y0, rr + ths * 2 + 2, (x, y) => {
            const dx = x + 0.5 - x0, dy = y + 0.5 - y0;
            const d = Math.sqrt(dx * dx + dy * dy);
            const dev = Math.abs(d - rr);
            if (dev > ths * 2.2) return;
            const i = intensity * Math.exp(-Math.pow(dev / ths, 2));
            this._add(x, y, color[0] * i, color[1] * i, color[2] * i);
        });
    }

    /** 小さな発光点（粒子本体・エンバー） */
    dot(x, y, r, color, intensity) {
        this.glow(x, y, r, color, intensity, 1.8);
    }

    /** 線分状の発光筋（火花・斬撃の軌跡・雷のセグメント）。先端(x1,y1)に向かって減光 */
    streak(x0, y0, x1, y1, width, color, intensity) {
        const len = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(2, Math.ceil(len / (width * 0.5)));
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            this.glow(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width, color, intensity * (1 - t * 0.75), 1.6);
        }
    }

    /**
     * 一様発光の線分（streak と違い減光しない）。雷の本筋など「同じ太さで光る筋」用。
     */
    uniformStreak(x0, y0, x1, y1, width, color, intensity) {
        const len = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(2, Math.ceil(len / (width * 0.5)));
        for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            this.glow(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width, color, intensity, 1.6);
        }
    }

    /** 4点星のキラキラ（ピークの華） */
    sparkle(cx, cy, size, color, intensity) {
        if (intensity <= 0) return;
        const S = this.ss, x0 = cx * S, y0 = cy * S, arm = size * S;
        for (let s = 0; s <= arm; s++) {
            const fall = intensity * (1 - s / arm);
            this._add(Math.round(x0 + s), Math.round(y0), color[0] * fall, color[1] * fall, color[2] * fall);
            this._add(Math.round(x0 - s), Math.round(y0), color[0] * fall, color[1] * fall, color[2] * fall);
            this._add(Math.round(x0), Math.round(y0 + s), color[0] * fall, color[1] * fall, color[2] * fall);
            this._add(Math.round(x0), Math.round(y0 - s), color[0] * fall, color[1] * fall, color[2] * fall);
        }
        this.glow(cx, cy, size * 0.45, color, intensity * 0.9, 2.0);
    }

    /**
     * ピクセル走査で場を描く低レベルAPI（Organic エンジンの出力先）。
     * fn(x, y) は出力px座標を受け [r,g,b] の加算量を返す（null/0なら描かない）。
     * 範囲は出力pxの x0..x1, y0..y1（境界は自動クリップ）。
     */
    field(x0, y0, x1, y1, fn) {
        const S = this.ss;
        const sx0 = Math.max(0, Math.floor(x0 * S)), sx1 = Math.min(this.W - 1, Math.ceil(x1 * S));
        const sy0 = Math.max(0, Math.floor(y0 * S)), sy1 = Math.min(this.H - 1, Math.ceil(y1 * S));
        for (let y = sy0; y <= sy1; y++) {
            for (let x = sx0; x <= sx1; x++) {
                const v = fn((x + 0.5) / S, (y + 0.5) / S);
                if (!v) continue;
                this._add(x, y, v[0], v[1], v[2]);
            }
        }
    }

    /**
     * floatバッファ → 出力RGBA bytes。
     * 指数トーンマップ 1-exp(-x*exposure) で自然な白飽和。
     * アルファは発光強度に追従（screen合成で黒=透過となるよう）。
     */
    finalize({ exposure = 1.15, alphaGain = 1.6 } = {}) {
        const { w, h, ss, W } = this;
        const out = Buffer.alloc(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let r = 0, g = 0, b = 0;
            for (let dy = 0; dy < ss; dy++) for (let dx = 0; dx < ss; dx++) {
                const i = ((y * ss + dy) * W + (x * ss + dx)) * 3;
                r += this.buf[i]; g += this.buf[i + 1]; b += this.buf[i + 2];
            }
            r /= ss * ss; g /= ss * ss; b /= ss * ss;
            const tr = 1 - Math.exp(-r * exposure), tg = 1 - Math.exp(-g * exposure), tb = 1 - Math.exp(-b * exposure);
            const o = (y * w + x) * 4;
            out[o] = Math.round(Math.min(1, tr) * 255);
            out[o + 1] = Math.round(Math.min(1, tg) * 255);
            out[o + 2] = Math.round(Math.min(1, tb) * 255);
            const m = Math.max(r, g, b);
            out[o + 3] = Math.round(Math.min(1, 1 - Math.exp(-m * alphaGain)) * 255);
        }
        return { width: w, height: h, rgba: out };
    }
}

/**
 * スプライトシート組立。frames: finalize() の戻り値 [{width,height,rgba},...] を
 * cols x rows グリッドに並べる。
 * ゲームの background-position ステップ再生は通常「行優先・左→右」読み。
 * グリッドに満たない末尾セルは透明のまま残る（余りセルは再生側の frames 指定で無視される想定）。
 */
function composeSheet(frames, cols, rows) {
    if (!frames.length) throw new Error("composeSheet: frames が空");
    const fw = frames[0].width, fh = frames[0].height;
    if (frames.length > cols * rows) {
        throw new Error(`composeSheet: フレーム数 ${frames.length} がグリッド容量 ${cols}x${rows}=${cols * rows} を超過`);
    }
    const W = fw * cols, H = fh * rows;
    const sheet = Buffer.alloc(W * H * 4);
    frames.forEach((frame, f) => {
        if (frame.width !== fw || frame.height !== fh || frame.rgba.length !== fw * fh * 4) {
            throw new Error(`composeSheet: フレーム${f}のサイズ不一致（${frame.width}x${frame.height}、先頭は${fw}x${fh}）`);
        }
        const c = f % cols, r = Math.floor(f / cols);
        for (let y = 0; y < fh; y++) {
            frame.rgba.copy(sheet, ((r * fh + y) * W + c * fw) * 4, y * fw * 4, (y + 1) * fw * 4);
        }
    });
    return { width: W, height: H, rgba: sheet };
}

// ============================================================
// [Parts] 解析的パーティクル
//   シミュレーションではなく「時刻uから位置を解析的に求める」方式。
//   フレーム間で状態を持たないので再現性があり、任意時刻を直接描ける。
// ============================================================

/**
 * パラメータばらつき付き粒子群を生成。
 * spec: { count, seed, fields: { key: [min,max] | value | fn(rng) } }
 * 注意: 「2要素の数値配列」は範囲指定と解釈される。2要素の色配列を直接値として
 * 渡したい場合は fn(rng) で包むこと。
 */
function makeParticles(count, seed, fields) {
    const rng = mulberry32(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
        const p = {};
        for (const [k, v] of Object.entries(fields)) {
            if (Array.isArray(v) && v.length === 2 && typeof v[0] === "number") p[k] = v[0] + rng() * (v[1] - v[0]);
            else if (typeof v === "function") p[k] = v(rng);
            else p[k] = v;
        }
        out.push(p);
    }
    return out;
}

/**
 * 螺旋流入粒子（重力・吸収系の主役）。
 * 外側から角速度を増しながら中心へ落ち、中心付近で白熱化して吸収される。
 * p: { r0, th0, spin, act, size, col, int, wob }
 * opts: { endU: 吸収完了時刻(0.68), absorbR: 消える半径(7), ghosts: 尾の数(6),
 *         ghostGap: 尾の時間間隔(0.025), heat: 白熱化色（nullなら無し）, scaleR: 半径スケール(1) }
 */
function drawSpiralInflow(scene, cx, cy, p, u, opts = {}) {
    const { endU = 0.68, absorbR = 7, ghosts = 6, ghostGap = 0.025, heat = null, scaleR = 1 } = opts;
    if (u < p.act) return;
    const prog = clamp01((u - p.act) / (endU - p.act));
    if (prog >= 1) return;
    const rOut = p.r0 * (1 - Math.pow(prog, 0.72));
    if (rOut < absorbR) return;
    const fadeIn = smooth(ramp(prog, 0, 0.12));
    const fadeOut = smooth(ramp(rOut / p.r0, 0.06, 0.3));
    const wob = 1 + 0.08 * Math.sin(u * 50 + (p.wob || 0));
    const ii = p.int * fadeIn * fadeOut * (0.65 + 0.5 * prog) * wob;
    if (ii <= 0.01) return;
    let col = p.col;
    if (heat) col = mixColor(p.col, heat, Math.pow(prog, 2.2));
    for (let gho = 0; gho < ghosts; gho++) {
        const gp = Math.max(0, prog - gho * ghostGap);
        const gr = p.r0 * (1 - Math.pow(gp, 0.72));
        const gth = p.th0 + p.spin * gp * (1.0 + gp * 2.2);
        const gi = ii * Math.pow(0.62, gho);
        const gs = (p.size - gho * 0.25);
        if (gs <= 0.3) continue;
        scene.dot(cx + Math.cos(gth) * gr * scaleR, cy + Math.sin(gth) * gr * scaleR, gs, col, gi);
    }
}

/**
 * 爆発火花（ストリーク+白いヘッド）。減速しながら外へ飛ぶ。
 * p: { ang, speed, len, col, int, delay, width? }
 * opts: { startU: 0.68, dur: 0.26, distScale: 1, headColor: null }
 */
function drawBurstSpark(scene, cx, cy, p, u, opts = {}) {
    const { startU = 0.68, dur = 0.26, distScale = 1, headColor = null } = opts;
    const st = startU + (p.delay || 0);
    if (u < st) return;
    const bp = clamp01((u - st) / dur);
    const ease = 1 - Math.pow(1 - bp, 2.4);
    const dist = p.speed * ease * dur * distScale;
    const fade = (1 - bp) * smooth(ramp(bp, 0, 0.06));
    if (fade <= 0.01) return;
    const hx = cx + Math.cos(p.ang) * dist, hy = cy + Math.sin(p.ang) * dist;
    const tl = p.len * (1 - bp * 0.5);
    const w = p.width || 2.4; // width省略時に NaN がバッファへ伝播するのを防ぐ
    scene.streak(hx - Math.cos(p.ang) * tl, hy - Math.sin(p.ang) * tl, hx, hy, w, p.col, p.int * fade);
    if (headColor) scene.dot(hx, hy, w * 1.15, headColor, p.int * fade * 0.9);
}

/**
 * 残光エンバー。ゆっくり外へ漂いながら明滅して消える。
 * p: { ang, r0, drift, size, col, ph }
 * opts: { startU: 0.72, endU: 1.0, int: 1.9 }
 */
function drawEmber(scene, cx, cy, p, u, opts = {}) {
    const { startU = 0.72, endU = 1.0, int = 1.9, distScale = 1 } = opts;
    const ep = ramp(u, startU, endU);
    if (ep <= 0) return;
    const dist = (p.r0 + p.drift * ep) * distScale;
    const fade = (1 - ep * ep) * int;
    const flick = 0.75 + 0.25 * Math.sin(u * 60 + (p.ph || 0));
    scene.dot(cx + Math.cos(p.ang) * dist, cy + Math.sin(p.ang) * dist, p.size, p.col, fade * flick);
}

// ============================================================
// [Pixel] ドット絵エンジン
// ============================================================

/**
 * パレット索引ピクセルグリッド。
 * const px = new FXD.PixelGrid(16, 16, { 1:["outline","#23233d"], ... })
 * px.set(x, y, 1)
 * px.drawMask(mask, 1, 2)   // マスクから outline+fill を一括描画
 * px.toSVG() / px.composite(scale, bg)
 *
 * パレット形式: { 索引: [名前, "#rrggbb"] } — 索引0は透明予約。
 */
class PixelGrid {
    constructor(w, h, palette) {
        this.w = w; this.h = h;
        this.palette = palette;
        this.g = new Uint8Array(w * h);
    }
    set(x, y, c) {
        if (c !== 0 && !this.palette[c]) {
            throw new Error(`PixelGrid.set: パレット未定義の索引 ${c}（出力時に落ちる前にここでfail-fast）`);
        }
        x = Math.round(x); y = Math.round(y);
        if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.g[y * this.w + x] = c;
    }
    get(x, y) {
        return (x >= 0 && x < this.w && y >= 0 && y < this.h) ? this.g[y * this.w + x] : -1;
    }
    fillRect(x0, y0, x1, y1, c) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
    }

    /**
     * 行スパン配列からマスク生成（対称な器形状の定義に便利）。
     * spans: [[x0,x1], ...] — y行ごとの占有x範囲。[0,-1] で空行。
     */
    static maskFromSpans(w, h, spans) {
        const mask = new Uint8Array(w * h);
        for (let y = 0; y < Math.min(h, spans.length); y++) {
            const [x0, x1] = spans[y];
            for (let x = x0; x <= x1; x++) if (x >= 0 && x < w) mask[y * w + x] = 1;
        }
        return mask;
    }

    /**
     * マスクを描画。4近傍のどれかがマスク外ならアウトライン色、さもなくばfill色。
     * ドット絵の「器」作りの定石: 形状をマスクで考え、輪郭は機械的に引く。
     */
    drawMask(mask, outlineC, fillC) {
        const { w, h } = this;
        const mAt = (x, y) => (x >= 0 && x < w && y >= 0 && y < h) ? mask[y * w + x] : 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (!mAt(x, y)) continue;
            const edge = !mAt(x - 1, y) || !mAt(x + 1, y) || !mAt(x, y - 1) || !mAt(x, y + 1);
            this.set(x, y, edge ? outlineC : fillC);
        }
    }

    /** マスク内かつアウトラインでない「内部」判定（液体の充填範囲などに） */
    static interior(mask, w, h, x, y) {
        const mAt = (xx, yy) => (xx >= 0 && xx < w && yy >= 0 && yy < h) ? mask[yy * w + xx] : 0;
        if (!mAt(x, y)) return false;
        return Boolean(mAt(x - 1, y) && mAt(x + 1, y) && mAt(x, y - 1) && mAt(x, y + 1));
    }

    /** 色ごとにpath集約したSVG。crispEdgesで拡大してもドットが滲まない */
    toSVG() {
        const { w, h, g, palette } = this;
        const byColor = new Map();
        for (let y = 0; y < h; y++) {
            let x = 0;
            while (x < w) {
                const c = g[y * w + x];
                if (c === 0) { x++; continue; }
                let len = 1;
                while (x + len < w && g[y * w + x + len] === c) len++;
                if (!byColor.has(c)) byColor.set(c, []);
                byColor.get(c).push([x, y, len]);
                x += len;
            }
        }
        const parts = [];
        for (const [c, runs] of [...byColor.entries()].sort((a, b) => a[0] - b[0])) {
            const d = runs.map(([x, y, len]) => `M${x} ${y}h${len}v1h${-len}z`).join("");
            parts.push(`<path fill="${palette[c][1]}" d="${d}"/>`);
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">\n${parts.join("\n")}\n</svg>\n`;
    }

    /** 背景色に合成してscale倍に拡大したRGBA（プレビュー用） */
    composite(scale, bg = [255, 255, 255]) {
        const { w, h, g, palette } = this;
        const ow = w * scale, oh = h * scale;
        const out = Buffer.alloc(ow * oh * 4);
        const rgb = {};
        for (const k of Object.keys(palette)) rgb[k] = palette[k][1].slice(1).match(/../g).map(v => parseInt(v, 16));
        for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
            const sx = Math.floor(x / scale), sy = Math.floor(y / scale);
            const c = g[sy * w + sx];
            const o = (y * ow + x) * 4;
            if (c === 0) { out[o] = bg[0]; out[o + 1] = bg[1]; out[o + 2] = bg[2]; }
            else { out[o] = rgb[c][0]; out[o + 1] = rgb[c][1]; out[o + 2] = rgb[c][2]; }
            out[o + 3] = 255;
        }
        return { width: ow, height: oh, rgba: out };
    }

    /**
     * 実サイズ確認用ストリップ: 複数スケールを横並び、上段明背景/下段暗背景。
     * 「拡大では良くても実寸で潰れる」事故はこれで防ぐ。
     * scales は整数のみ（非整数だと拡大セルの座標がずれる）。
     */
    sizesStrip(scales = [1, 2, 4, 8], pad = 8, bgs = [[255, 255, 255], [40, 40, 56]]) {
        const { w, h, g, palette } = this;
        const stripW = scales.reduce((a, s) => a + w * s, 0) + pad * (scales.length + 1);
        const rowH = h * Math.max(...scales);
        const stripH = rowH * 2 + pad * 3;
        const out = Buffer.alloc(stripW * stripH * 4);
        const rgb = {};
        for (const k of Object.keys(palette)) rgb[k] = palette[k][1].slice(1).match(/../g).map(v => parseInt(v, 16));
        const paint = (px, py, col) => {
            if (px < 0 || px >= stripW || py < 0 || py >= stripH) return;
            const o = (py * stripW + px) * 4;
            out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = 255;
        };
        for (const [ri, bg] of bgs.entries()) {
            const rowY = pad + ri * (rowH + pad);
            for (let y = rowY - pad; y < rowY + rowH + pad; y++) for (let x = 0; x < stripW; x++) paint(x, y, bg);
            let ox = pad;
            for (const s of scales) {
                for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                    const c = g[y * w + x];
                    if (!c) continue;
                    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) paint(ox + x * s + dx, rowY + y * s + dy, rgb[c]);
                }
                ox += w * s + pad;
            }
        }
        return { width: stripW, height: stripH, rgba: out };
    }
}

// ============================================================
// [Noise] シード付き Perlin ノイズ — 有機表現の土台
// ============================================================

/**
 * 2D Perlin ノイズ（改良版）+ fBm + domain warp。
 * const nz = FXD.makeNoise2D(42)
 * nz.noise(x, y)            // -1..1 程度
 * nz.fbm(x, y, octaves)     // フラクタル合成。-1..1 程度
 * nz.ridged(x, y, octaves)  // 稜線ノイズ（岩の筋・血管状）。0..1
 * nz.warp(x, y, amt, scale) // ドメイン歪み済みの座標で fbm 評価するヘルパ
 *
 * タイル化（ seamless な背景テクスチャ用）:
 * nz.noise(x, y, period) / nz.fbm(x, y, oct, period) — 格子を period で折り返す。
 * x,y を period スケールで評価すれば周期境界で継ぎ目が出ない。
 */
function makeNoise2D(seed) {
    const rng = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    function grad(h, x, y) {
        switch (h & 7) {
            case 0: return x + y; case 1: return x - y;
            case 2: return -x + y; case 3: return -x - y;
            case 4: return x; case 5: return -x;
            case 6: return y; default: return -y;
        }
    }
    // 格子点ハッシュ。period>0 なら格子座標を折り返してタイル化
    function lat(ix, iy, period) {
        if (period > 0) {
            ix %= period; iy %= period;
            if (ix < 0) ix += period;
            if (iy < 0) iy += period;
        }
        return perm[(perm[ix & 255] + iy) & 255];
    }
    function checkPeriod(period) {
        if (period !== 0 && (!Number.isInteger(period) || period < 0))
            throw new Error("noise: period は正の整数か0（非整数だと格子折り返しが静かに壊れる）: " + period);
    }
    function noise(x, y, period = 0) {
        checkPeriod(period);
        const X = Math.floor(x), Y = Math.floor(y);
        const xf = x - X, yf = y - Y;
        const u = fade(xf), v = fade(yf);
        const aa = lat(X, Y, period), ab = lat(X, Y + 1, period);
        const ba = lat(X + 1, Y, period), bb = lat(X + 1, Y + 1, period);
        const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
        const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
        return lerp(x1, x2, v) * 0.708; // だいたい -1..1 に正規化
    }
    function fbm(x, y, octaves = 4, period = 0) {
        checkPeriod(period);
        let sum = 0, amp = 0.5, freq = 1, norm = 0;
        for (let o = 0; o < octaves; o++) {
            sum += noise(x * freq, y * freq, period > 0 ? period * freq : 0) * amp;
            norm += amp;
            amp *= 0.5; freq *= 2;
        }
        return sum / norm;
    }
    function ridged(x, y, octaves = 4, period = 0) {
        let sum = 0, amp = 0.5, freq = 1, norm = 0;
        checkPeriod(period);
        for (let o = 0; o < octaves; o++) {
            sum += (1 - Math.abs(noise(x * freq, y * freq, period > 0 ? period * freq : 0))) * amp;
            norm += amp;
            amp *= 0.5; freq *= 2;
        }
        return sum / norm; // 0..1、稜線で高い
    }
    /**
     * ドメイン歪み fbm: 座標をノイズでずらしてから評価。
     * 「プロシージャル感」を消す最強の一手。amt はずれ量（ノイズ空間の単位）。
     * period を渡すと歪み込みで周期化する（ずれ量が整数ラティス単位で閉じるため）。
     */
    function warp(x, y, amt = 1.5, octaves = 4, period = 0) {
        checkPeriod(period);
        const qx = fbm(x, y, octaves, period);
        const qy = fbm(x + 5.2, y + 1.3, octaves, period);
        return fbm(x + amt * qx, y + amt * qy, octaves, period);
    }
    return { noise, fbm, ridged, warp, perm };
}

// ============================================================
// [Organic] 炎・煙・水 — Noise + Glow による有機エフェクト
//   共通の制約: Glow(加算)出力なので screen 合成前提。暗い煙は描けず、
//   煙は「淡い靄」として表現する。色帯は rampColor で設計する。
// ============================================================

/**
 * 炎のフレームを GlowScene に描く。
 * 縦に流れるノイズ場を炎色帯で加算描画する。
 *
 * ループ: opts.loop=true でクロスフェードループになる。
 *   内部で「ずれ量 u*loopDist の場」と「ずれ量 (u-1)*loopDist の場」を重み u で
 *   ブレンドする。u=0 では前者100%・u→1 で後者（=ずれ0の場）100% となり、
 *   シート末尾→先頭が連続する。格子周期に依存しないので任意のノイズ構成で
 *   正確にループするが、中間フレームは2状態の混合でわずかに二重露光っぽくなる。
 *   ループシートでは u = f/FRAMES（f/(FRAMES-1) ではない）で評価すること。
 *
 * opts:
 *   width/height: 炎の幅と高さ（px。正必須）
 *   scale: ノイズ空間スケール（大きいほど細かいゆらぎ）
 *   u: 時刻 0..1 / loopDist: ノイズ場の流れ距離 / loop: ループ合成
 *   intensity: 全体輝度 / heat: 色帯配列 [[pos,"#hex"],...]（下=根元、上=先端）
 *
 * 使い方:
 *   const nz = FXD.makeNoise2D(seed) を1回作り、全フレームで使い回す。
 */
function flameFrame(scene, nz, cx, baseY, u, opts = {}) {
    const {
        width = 60, height = 110, scale = 0.055, intensity = 1.0,
        loopDist = 8, octaves = 4, rise = 0.0, seedShift = 0, loop = false,
        heat = [[0, "#fff6c8"], [0.25, "#ffd23e"], [0.55, "#ff7a1a"], [0.85, "#c2280e"], [1, "#4a0a02"]],
    } = opts;
    if (!(width > 0) || !(height > 0)) throw new Error("flameFrame: width/height は正の数が必須");
    const x0 = cx - width * 1.1, x1 = cx + width * 1.1;
    const y0 = baseY - height - 14, y1 = baseY + 8;
    const evalAt = (x, y, advect) => {
        const relY = (baseY - y) / height;      // 0=根元 1=先端
        if (relY < -0.08 || relY > 1.15) return null;
        const relX = (x - cx) / (width * 0.5);  // -1..1 横幅
        // 3スケールのノイズ: 大きなうねり(舌の形成)・中(流れ)・細(輪郭の粗さ)
        const nBig = nz.warp(x * scale * 0.55 + seedShift, y * scale * 0.55 - advect * 0.8 + seedShift, 1.6, 3);
        const n = nz.fbm(x * scale + seedShift, y * scale - advect + seedShift, octaves);
        const n2 = nz.fbm(x * scale * 2.3 + 40, y * scale * 2.3 - advect * 1.35, 2);
        // 炎の幅プロファイル: 根元は細く(0.5)、relY~0.3 で最大、上部で絞る。
        // 一様な三角錐にすると「ロウソク」になる — 噴出した炎は中腹が膨らむ
        const root = 0.5 + 0.5 * smooth(clamp01(relY / 0.3));
        const taper = 1 - 0.75 * smooth(clamp01((relY - 0.15) / 0.85));
        const halfW = Math.max(0.1, root * taper);
        // 横揺れは上部ほど大きく、根元はアンカーされる（根本が滑ると地面から浮いて見える）
        const sway = nBig * 0.55 * clamp01(relY / 0.2) * relY;
        const edge = halfW - Math.abs(relX + sway) + nBig * 0.30 * relY + n2 * 0.13;
        if (edge <= 0) return null;
        // 内部の明るさ: 根元が強く、ノイズの筋が上に流れる
        const body = clamp01(edge * 2.2) * clamp01(1.15 - relY * 0.75);
        const streaks = 0.35 + 0.65 * clamp01(n * 0.7 + 0.5);
        // 上部ほどノイズで「穴」を開ける — 連続カーブで入れないと境目に水平線が出る
        const holeAmt = smooth(clamp01((relY - 0.2) / 0.45));
        const holes = 1 - holeAmt * (1 - clamp01((n2 + 0.25) * 2.2));
        // 根元は不規則に侵食し、底辺はなめらかにフェード（硬い水平切断の両方を消す）
        const baseErode = relY < 0.35 ? clamp01(edge * 2.5 + n2 * 0.55) : 1;
        const bottomFade = smooth(clamp01((relY + 0.08) / 0.13));
        let v = body * streaks * holes * baseErode * bottomFade * intensity;
        if (v <= 0.004) return null;
        // 色帯: 温度=相対高さと中心からの距離で決める（中心ほど高温）
        const temp = clamp01(relY * 0.9 + Math.abs(relX) * 0.35 + (1 - streaks) * 0.15);
        const col = rampColor(heat, temp);
        const boost = 1 + rise * relY;
        return [col[0] * v * boost, col[1] * v * boost, col[2] * v * boost];
    };
    const advect = u * loopDist;
    scene.field(x0, y0, x1, y1, (x, y) => {
        const v1 = evalAt(x, y, advect);
        if (!loop) return v1;
        // クロスフェードループ: u=1 で「ずれ0の場」に完全に寄るため末端が先頭に連続
        const v2 = evalAt(x, y, advect - loopDist);
        if (!v1) return v2 ? [v2[0] * u, v2[1] * u, v2[2] * u] : null;
        if (!v2) return [v1[0] * (1 - u), v1[1] * (1 - u), v1[2] * (1 - u)];
        return [
            v1[0] * (1 - u) + v2[0] * u,
            v1[1] * (1 - u) + v2[1] * u,
            v1[2] * (1 - u) + v2[2] * u,
        ];
    });
}

/**
 * 煙/靄のフレーム。screen合成では暗い煙は描けないため「淡い発光の靄」として描く。
 * 上に行くほど広がり薄まる。色は灰青〜薄紫系が無難。
 */
function smokeFrame(scene, nz, cx, baseY, u, opts = {}) {
    const {
        width = 70, height = 130, scale = 0.04, intensity = 0.5,
        loopDist = 5, octaves = 4, color = [0.55, 0.58, 0.72], seedShift = 200, loop = false,
    } = opts;
    if (!(width > 0) || !(height > 0)) throw new Error("smokeFrame: width/height は正の数が必須");
    const x0 = cx - width * 1.2, x1 = cx + width * 1.2;
    const y0 = baseY - height - 16, y1 = baseY;
    const evalAt = (x, y, advect) => {
        const relY = clamp01((baseY - y) / height);
        const relX = (x - cx) / (width * 0.5);
        const spread = 0.5 + relY * 1.1; // 上ほど横に広がる
        const n = nz.fbm(x * scale + seedShift, y * scale - advect + seedShift, octaves);
        const n2 = nz.warp(x * scale * 1.6 + seedShift, y * scale * 1.6 - advect, 1.2, 3);
        const body = clamp01(1 - Math.abs(relX) / spread) * (0.35 + 0.65 * clamp01(n * 0.5 + 0.5)) * clamp01(n2 * 0.5 + 0.5);
        const fade = clamp01(relY * 3) * clamp01((1 - relY) * 1.6); // 上下端で薄める
        const v = body * fade * intensity;
        if (v <= 0.004) return null;
        return [color[0] * v, color[1] * v, color[2] * v];
    };
    const advect = u * loopDist;
    scene.field(x0, y0, x1, y1, (x, y) => {
        const v1 = evalAt(x, y, advect);
        if (!loop) return v1;
        const v2 = evalAt(x, y, advect - loopDist);
        if (!v1) return v2 ? [v2[0] * u, v2[1] * u, v2[2] * u] : null;
        if (!v2) return [v1[0] * (1 - u), v1[1] * (1 - u), v1[2] * (1 - u)];
        return [
            v1[0] * (1 - u) + v2[0] * u,
            v1[1] * (1 - u) + v2[1] * u,
            v1[2] * (1 - u) + v2[2] * u,
        ];
    });
}

/**
 * 水しぶき/波紋。放射状の水滴パーティクル + 扁平な波紋リング。
 * droplets: makeParticles で作る { ang, speed, size, col, int, delay }
 * ang は放出角（上向き中心なら -PI/2 付近に集める）。
 */
function splashFrame(scene, cx, cy, droplets, u, opts = {}) {
    const { startU = 0.05, dur = 0.8, gravity = 240, rippleColor = [0.45, 0.75, 1.0], rippleInt = 1.0 } = opts;
    const rp = clamp01((u - startU) / dur);
    if (rp <= 0) return;
    // 波紋（扁平楕円が広がる）
    const ripI = rippleInt * pulse(u, startU, startU + 0.12, startU + dur);
    if (ripI > 0.01) {
        const rr = 12 + 75 * smooth(rp);
        scene.ring(cx, cy, rr, 0.32, 3.5, rippleColor, ripI, 0, u * 6, 0.35);
        scene.ring(cx, cy, rr * 0.62, 0.32, 2.5, rippleColor, ripI * 0.6, 0, u * 6 + 2, 0.35);
    }
    // 水滴（放物線: 上に射出→重力で落下）
    for (const d of droplets) {
        const st = startU + (d.delay || 0);
        if (u < st) continue;
        const bp = clamp01((u - st) / dur);
        const t = bp * dur * 2.2; // 時間スケール
        const vx = Math.cos(d.ang) * d.speed;
        const vy = Math.sin(d.ang) * d.speed;
        const px = cx + vx * t;
        const py = cy + vy * t + 0.5 * gravity * t * t;
        const fade = (1 - bp) * smooth(ramp(bp, 0, 0.05));
        if (fade <= 0.01) continue;
        // 瞬間速度（水平は一定、垂直は重力で変化）。尾は瞬間速度と逆方向に引く —
        // 初速度方向に固定すると落下後半で尾が実運動とずれて不自然になる
        const ivy = vy + gravity * t;
        const vl = Math.hypot(vx, ivy) || 1;
        // 上昇中は明るく（光を受けた水滴）、落下中は沈む — 水面の跳ねの質感
        const bright = ivy < 0 ? 1.25 : 0.75;
        scene.dot(px, py, d.size, d.col, d.int * fade * bright);
        const tl = d.size * 1.1;
        scene.dot(px - (vx / vl) * tl, py - (ivy / vl) * tl, d.size * 0.6, d.col, d.int * fade * bright * 0.55);
        scene.dot(px - (vx / vl) * tl * 1.9, py - (ivy / vl) * tl * 1.9, d.size * 0.35, d.col, d.int * fade * bright * 0.3);
    }
}

// ============================================================
// [Arc] 雷・魔法陣 — 幾何エフェクト
// ============================================================

/**
 * 雷（midpoint displacement）の形状生成。点列の配列を返す（本筋+分岐）。
 * 形状は seed で決定的。時間変化は描画側で flicker として載せる。
 * @returns { main: [[x,y],...], branches: [[[x,y],...],...] }
 */
function lightningShape(x0, y0, x1, y1, seed, opts = {}) {
    const { detail = 6, jag = 0.28, branchCount = 3, branchLen = 0.4 } = opts;
    const rng = mulberry32(seed);
    function displace(ax, ay, bx, by, depth) {
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy);
        // ゼロ長/極短線分は変位の意味をなさない（0除算でNaNが点列に入りバッファを汚染する）
        if (depth === 0 || len < 1e-6) return [[ax, ay], [bx, by]];
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        // 垂直方向にずらす（線分が長いほど大きく）
        const off = (rng() - 0.5) * len * jag * 2;
        const nx = mx - (dy / len) * off, ny = my + (dx / len) * off;
        const left = displace(ax, ay, nx, ny, depth - 1);
        const right = displace(nx, ny, bx, by, depth - 1);
        return left.concat(right.slice(1));
    }
    const main = displace(x0, y0, x1, y1, detail);
    const branches = [];
    for (let b = 0; b < branchCount; b++) {
        const at = 0.25 + rng() * 0.55;
        const idx = Math.floor(at * (main.length - 1));
        const [sx, sy] = main[idx];
        const bang = Math.atan2(y1 - y0, x1 - x0) + (rng() < 0.5 ? 1 : -1) * (0.5 + rng() * 0.7);
        const blen = Math.hypot(x1 - x0, y1 - y0) * branchLen * (0.5 + rng() * 0.5);
        branches.push(displace(sx, sy, sx + Math.cos(bang) * blen, sy + Math.sin(bang) * blen, Math.max(3, detail - 2)));
    }
    return { main, branches };
}

/**
 * 雷を GlowScene に描画。白熱コア + 紫青の外光の2層。
 * flicker: 0..1 の瞬間輝度（u の関数として呼び出し側で揺らがせる）
 */
function drawLightning(scene, shape, opts = {}) {
    const {
        coreColor = [1, 1, 1], glowColor = [0.55, 0.55, 1.0],
        intensity = 1.0, coreWidth = 1.6, glowWidth = 5.0, branchScale = 0.6,
    } = opts;
    if (intensity <= 0.01) return;
    const drawPoly = (pts, wScale, iScale) => {
        for (let i = 0; i < pts.length - 1; i++) {
            const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
            scene.uniformStreak(ax, ay, bx, by, glowWidth * wScale, glowColor, intensity * 0.55 * iScale);
            scene.uniformStreak(ax, ay, bx, by, coreWidth * wScale, coreColor, intensity * iScale);
        }
    };
    drawPoly(shape.main, 1, 1);
    for (const br of shape.branches) drawPoly(br, branchScale, branchScale);
}

/**
 * 魔法陣/シジルを GlowScene に描く。
 * 同心円・内接多角形・縁の刻印・回転アークを seed で決定的に生成。
 * spin: 回転位相（u * 2PI 等を渡すとシートで回転する）。整数回転で完全ループ。
 *
 * opts: { rings, polygon, ticks, glyphs, color, intensity }
 */
function drawSigil(scene, cx, cy, radius, seed, spin = 0, opts = {}) {
    const {
        color = [0.62, 0.5, 1.0], accent = [0.45, 0.85, 1.0], intensity = 1.0,
        rings = 2, polygonSides = 6, ticks = 24, glyphs = 8, phase = null,
    } = opts;
    // phase: 刻印の輝度を角度方向に波打たせる位相（rad）。
    // 「回転しているだけ」に活気を足す仕掛け — ルーンが順に点灯していくように見える。
    // u*2PI 等を渡すと波が1周する。null なら従来通り一様。
    if (intensity <= 0.01) return;
    const rng = mulberry32(seed);
    const ri = intensity;

    // 外周リング（二重 + 細い内側リング）
    for (let ri2 = 0; ri2 < rings; ri2++) {
        const rr = radius * (1 - ri2 * 0.085);
        scene.ring(cx, cy, rr, 1, 1.6, color, ri * 0.9, 0, spin * (ri2 % 2 ? -1.0 : 1.0), 0.28);
    }
    scene.ring(cx, cy, radius * 0.62, 1, 1.1, accent, ri * 0.55, 0, -spin * 1.35, 0.3);

    // 内接多角形（頂点を結んだ星型/多角形の線）
    const verts = [];
    for (let i = 0; i < polygonSides; i++) {
        const a = spin * 0.5 + (i / polygonSides) * Math.PI * 2;
        verts.push([cx + Math.cos(a) * radius * 0.86, cy + Math.sin(a) * radius * 0.86]);
    }
    // 発光線は「精密な芯 + 広く淡いブルーム」の2層で描く。
    // 硬い細線だけだとCAD的な機械感が出る — 魔法陣はにじむように光る
    const glowLine = (x0, y0, x1, y1, w, col, ii) => {
        scene.uniformStreak(x0, y0, x1, y1, w, col, ii);
        scene.uniformStreak(x0, y0, x1, y1, w * 3.2, col, ii * 0.22);
    };

    // 星形に結ぶ（n/2-1 個飛ばし）
    const skip = Math.max(1, Math.floor(polygonSides / 2) - 1);
    for (let i = 0; i < polygonSides; i++) {
        const a = verts[i], b = verts[(i + skip) % polygonSides];
        glowLine(a[0], a[1], b[0], b[1], 1.3, color, ri * 0.62);
    }

    // 縁の刻印（ルーン風の短いマーク）。
    // 等間隔に均一配置すると「定規の目盛り」になる — 実際のルーン文字は
    // 不規則な間隔・欠け・「単語」のような塊を持つ。乱択でギャップを作り崩す
    const gapCount = 2 + Math.floor(rng() * 3);
    const gaps = [];
    for (let gi = 0; gi < gapCount; gi++) gaps.push([rng(), 0.04 + rng() * 0.08]); // [中心(周率), 幅]
    for (let i = 0; i < ticks; i++) {
        const frac = i / ticks;
        // ギャップ判定は円環上の距離で — 線形距離だと frac≈0/1 の境界をまたぐ
        // ギャップが片側だけの「半分の欠け」になる
        if (gaps.some(([gc, gw]) => {
            const d = Math.abs(frac - gc);
            return Math.min(d, 1 - d) < gw;
        })) continue; // 単語の切れ目
        const a = spin + frac * Math.PI * 2 + rng() * 0.05;
        const r0 = radius * (0.915 + rng() * 0.035);
        const len = radius * (0.03 + rng() * 0.05);
        const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0;
        const x1 = cx + Math.cos(a) * (r0 + len), y1 = cy + Math.sin(a) * (r0 + len);
        const useAccent = rng() < 0.25;
        // 脈動波: 位相に近い角度の刻印ほど強く光る
        const wave = phase == null ? 1 : 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(a - phase), 2);
        glowLine(x0, y0, x1, y1, 1.3, useAccent ? accent : color, ri * (useAccent ? 0.9 : 0.65) * wave);
        // 刻印に小さな横棒を足すとルーンらしさが増す
        if (rng() < 0.5) {
            const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
            const ta = a + Math.PI / 2;
            const tl = len * 0.55;
            scene.uniformStreak(mx - Math.cos(ta) * tl / 2, my - Math.sin(ta) * tl / 2, mx + Math.cos(ta) * tl / 2, my + Math.sin(ta) * tl / 2, 1.0, color, ri * 0.5);
        }
    }

    // 内部グリフ（中央を弱く光らせる放射マーク）
    for (let i = 0; i < glyphs; i++) {
        const a = -spin * 0.8 + (i / glyphs) * Math.PI * 2 + rng() * 0.3;
        const r0 = radius * (0.3 + rng() * 0.22);
        const len = radius * (0.05 + rng() * 0.08);
        const wave = phase == null ? 1 : 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(a - phase), 2);
        scene.uniformStreak(
            cx + Math.cos(a) * r0, cy + Math.sin(a) * r0,
            cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len),
            1.0, color, ri * 0.4 * wave);
    }
    scene.glow(cx, cy, radius * 0.3, color, ri * 0.15, 2.2);
}

// ============================================================
// [Vector] SVGシーン構築（svgdraw 吸収統合）
//   フラットデザイン・アイコン・イラスト・図解のためのSVGコンポジション。
//   原作: dungeon-crawler-rpg-od-main/svgdraw/svgdraw.js — API互換を保ちつつ
//   FXD 名前空間に統合。SVG文字列を出力するためブラウザでも使える表現力。
// ============================================================

const _esc = (s) => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const _num = (n) => (Math.round(n * 100) / 100).toString();
const _attrs = (o = {}) => Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => `${k}="${_esc(v)}"`)
    .join(" ");

let _vuid = 0;
const _uid = (p) => `${p}${++_vuid}`;

/**
 * Vectorシーン。
 * const scene = FXD.createVector(800, 600, { bg: "#0f1117" });
 * scene.circle(400, 300, 100, { fill: "#6ea8fe" });
 * const svg = scene.toSVG();
 *
 * 密度の自己検証: scene.stats() — 要素数・バイト数を返す。
 * 「詳細さが足りない」は数値で検出できる（数十KB規模が目安）。
 */
class VectorScene {
    constructor(width, height, opts = {}) {
        this.width = width;
        this.height = height;
        this.bg = opts.bg ?? "#ffffff";
        this.viewBox = opts.viewBox || `0 0 ${width} ${height}`;
        this.defs = [];
        this.styles = [];
        this.elements = [];
    }

    // ---------- defs ----------
    _addDef(xml) { this.defs.push(xml); return xml.match(/id="([^"]+)"/)?.[1]; }

    /** 線形グラデーション。stops: [[offset(0-1), color], ...] → fill:"url(#id)" で参照 */
    linearGradient(id, stops, geo = {}) {
        const { x1 = 0, y1 = 0, x2 = 1, y2 = 0 } = geo;
        const s = stops.map(([o, c]) => `<stop offset="${o}" stop-color="${_esc(c)}"/>`).join("");
        return this._addDef(`<linearGradient id="${_esc(id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s}</linearGradient>`);
    }
    /** 円形グラデーション */
    radialGradient(id, stops, geo = {}) {
        const { cx = 0.5, cy = 0.5, r = 0.5, fx, fy } = geo;
        const s = stops.map(([o, c]) => `<stop offset="${o}" stop-color="${_esc(c)}"/>`).join("");
        return this._addDef(`<radialGradient id="${_esc(id)}" cx="${cx}" cy="${cy}" r="${r}"${fx !== undefined ? ` fx="${fx}"` : ""}${fy !== undefined ? ` fy="${fy}"` : ""}>${s}</radialGradient>`);
    }
    /** パターン（タイル状の繰り返し）。content: SVG文字列 or (subScene)=>void */
    pattern(id, w, h, content) {
        const inner = typeof content === "function"
            ? (() => { const sub = new VectorScene(w, h); content(sub); return sub.toSVGInner(); })()
            : content;
        return this._addDef(`<pattern id="${_esc(id)}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${inner}</pattern>`);
    }
    /** クリップパス */
    clipPath(id, content) {
        const inner = typeof content === "function"
            ? (() => { const sub = new VectorScene(0, 0); content(sub); return sub.toSVGInner(); })()
            : content;
        return this._addDef(`<clipPath id="${_esc(id)}">${inner}</clipPath>`);
    }

    // ---------- フィルタプリセット ----------
    /** ガウシアンブラー */
    blurFilter(id = _uid("f_blur_"), stdDev = 4) {
        return this._addDef(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${stdDev}"/></filter>`);
    }
    /** 発光（ブラー＋元画像合成） */
    glowFilter(id = _uid("f_glow_"), { color = "#6ea8fe", blur = 6, opacity = 0.9 } = {}) {
        return this._addDef(
            `<filter id="${id}" x="-80%" y="-80%" width="260%" height="260%">` +
            `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="b"/>` +
            `<feFlood flood-color="${_esc(color)}" flood-opacity="${opacity}" result="c"/>` +
            `<feComposite in="c" in2="b" operator="in" result="g"/>` +
            `<feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`);
    }
    /** ドロップシャドウ */
    shadowFilter(id = _uid("f_shdw_"), { color = "#000000", blur = 6, dx = 3, dy = 3, opacity = 0.5 } = {}) {
        return this._addDef(`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="${dx}" dy="${dy}" stdDeviation="${blur}" flood-color="${_esc(color)}" flood-opacity="${opacity}"/></filter>`);
    }
    /** ノイズ（feTurbulence） */
    noiseFilter(id = _uid("f_noise_"), { baseFreq = 0.9, octaves = 2, opacity = 0.15 } = {}) {
        return this._addDef(
            `<filter id="${id}"><feTurbulence type="fractalNoise" baseFrequency="${baseFreq}" numOctaves="${octaves}" result="n"/>` +
            `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${opacity} 0"/></filter>`);
    }
    /** 手描き風のがたつき（feTurbulence + feDisplacementMap） */
    roughenFilter(id = _uid("f_rough_"), { scale = 3, octaves = 3, seed = 1 } = {}) {
        return this._addDef(
            `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">` +
            `<feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="${octaves}" seed="${seed}" result="n"/>` +
            `<feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
    }
    /** 鉛筆/スケッチ風 */
    pencilFilter(id = _uid("f_pencil_"), { scale = 4, blur = 0.6 } = {}) {
        return this._addDef(
            `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">` +
            `<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n"/>` +
            `<feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" result="d"/>` +
            `<feGaussianBlur in="d" stdDeviation="${blur}"/></filter>`);
    }

    // ---------- グループ / レイヤー ----------
    /** グループ。fnの中の this がサブシーンになる。transform/clip/opacity を一括適用 */
    group(opts = {}, fn) {
        const sub = new VectorScene(this.width, this.height);
        // defs/styles は配列参照を共有する — 独立にするとグループ内で
        // style() や gradient を登録しても出力SVGに出ず静かに消える
        sub.defs = this.defs;
        sub.styles = this.styles;
        fn.call(sub);
        const t = this._transform(opts);
        const clip = opts.clip ? ` clip-path="url(#${_esc(opts.clip)})"` : "";
        const opacity = opts.opacity !== undefined ? ` opacity="${opts.opacity}"` : "";
        const cls = opts.cls ? ` class="${_esc(opts.cls)}"` : "";
        const anim = this._animXml(opts);
        this.elements.push(`<g${t}${clip}${opacity}${cls}>${sub.toSVGInner()}${anim}</g>`);
    }

    /** CSSを<style>として埋め込む（cls + keyframesでCSSアニメーション） */
    style(css) { this.styles.push(css); return this; }

    _transform(o = {}) {
        const parts = [];
        if (o.x !== undefined || o.y !== undefined) parts.push(`translate(${_num(o.x || 0)} ${_num(o.y || 0)})`);
        if (o.rotate) parts.push(`rotate(${_num(o.rotate)}${o.rx !== undefined ? ` ${_num(o.rx)} ${_num(o.ry ?? 0)}` : ""})`);
        if (o.scale !== undefined) parts.push(`scale(${_num(o.scale)})`);
        if (o.scaleX !== undefined || o.scaleY !== undefined) parts.push(`scale(${_num(o.scaleX ?? 1)} ${_num(o.scaleY ?? 1)})`);
        return parts.length ? ` transform="${parts.join(" ")}"` : "";
    }

    // ---------- 基本図形 ----------
    // opts共通: fill, stroke, strokeWidth, opacity, filter(url(#id)のid), clip, transform系, cls, anim
    _style(o = {}) {
        const a = {};
        if (o.fill !== undefined) a.fill = o.fill;
        if (o.stroke !== undefined) a.stroke = o.stroke;
        if (o.strokeWidth !== undefined) a["stroke-width"] = o.strokeWidth;
        if (o.opacity !== undefined) a.opacity = o.opacity;
        if (o.filter) a.filter = `url(#${o.filter})`;
        if (o.clip) a["clip-path"] = `url(#${o.clip})`;
        if (o.cls) a.class = o.cls;
        const t = this._transform(o);
        return { a, t };
    }

    // SMILアニメーション指定 → <animate>/<animateTransform> XML
    _animXml(o) {
        const out = [];
        const mk = (tag, m) => {
            const parts = [];
            for (const k of ["attributeName", "type", "from", "to", "values", "by", "dur", "begin", "repeatCount", "fill", "calcMode", "keyTimes", "keySplines"]) {
                if (m[k] !== undefined) parts.push(`${k}="${_esc(m[k])}"`);
            }
            return `<${tag} ${parts.join(" ")}/>`;
        };
        (Array.isArray(o.anim) ? o.anim : o.anim ? [o.anim] : []).forEach(m => out.push(mk("animate", m)));
        (Array.isArray(o.animTransform) ? o.animTransform : o.animTransform ? [o.animTransform] : []).forEach(m => out.push(mk("animateTransform", { attributeName: "transform", type: m.type || "translate", ...m })));
        return out.join("");
    }

    _push(tag, extraAttrs, children = "", opts = {}) {
        const { a, t } = this._style(opts);
        const xml = `<${tag} ${_attrs({ ...a, ...extraAttrs })}${t}>${children}${this._animXml(opts)}</${tag}>`;
        this.elements.push(xml);
        return xml;
    }

    rect(x, y, w, h, opts = {}) {
        const extra = {};
        if (opts.rx !== undefined) extra.rx = opts.rx;
        if (opts.ry !== undefined) extra.ry = opts.ry;
        return this._push("rect", { x: _num(x), y: _num(y), width: _num(w), height: _num(h), ...extra }, "", opts);
    }
    circle(cx, cy, r, opts = {}) { return this._push("circle", { cx: _num(cx), cy: _num(cy), r: _num(r) }, "", opts); }
    ellipse(cx, cy, rx, ry, opts = {}) { return this._push("ellipse", { cx: _num(cx), cy: _num(cy), rx: _num(rx), ry: _num(ry) }, "", opts); }
    line(x1, y1, x2, y2, opts = {}) { return this._push("line", { x1: _num(x1), y1: _num(y1), x2: _num(x2), y2: _num(y2) }, "", opts); }
    /** SVGパス記法そのまま。複雑な形は pathBuilder() 推奨 */
    path(d, opts = {}) { return this._push("path", { d }, "", opts); }
    /** points: [[x,y],...] or "x,y x,y ..." */
    polygon(points, opts = {}) {
        const pts = Array.isArray(points[0]) ? points.map(p => p.join(",")).join(" ") : points;
        return this._push("polygon", { points: pts }, "", opts);
    }
    /** テキスト。opts: fontSize, fontFamily, fontWeight, fill, anchor, letterSpacing, rotate, opacity */
    text(x, y, str, opts = {}) {
        const a = {
            x: _num(x), y: _num(y),
            "font-size": opts.fontSize ?? 16,
            "font-family": opts.fontFamily ?? "sans-serif",
            "font-weight": opts.fontWeight ?? 400,
            "text-anchor": opts.anchor ?? "start",
            fill: opts.fill ?? "#000",
        };
        if (opts.letterSpacing) a["letter-spacing"] = opts.letterSpacing;
        if (opts.opacity !== undefined) a.opacity = opts.opacity;
        if (opts.cls) a["class"] = opts.cls;
        const t = opts.rotate ? ` transform="rotate(${_num(opts.rotate)} ${_num(x)} ${_num(y)})"` : "";
        const anim = this._animXml(opts);
        const xml = `<text ${_attrs(a)}${t}>${_esc(str)}${anim}</text>`;
        this.elements.push(xml);
        return xml;
    }

    // ---------- 高度なヘルパー ----------
    /** 矢印（線＋矢尻） */
    arrow(x1, y1, x2, y2, opts = {}) {
        const { headSize = 10, color = "#6ea8fe", strokeWidth = 2 } = opts;
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const bx = x2 - headSize * Math.cos(ang - Math.PI / 6);
        const by = y2 - headSize * Math.sin(ang - Math.PI / 6);
        const cx = x2 - headSize * Math.cos(ang + Math.PI / 6);
        const cy = y2 - headSize * Math.sin(ang + Math.PI / 6);
        this.line(x1, y1, x2, y2, { stroke: color, strokeWidth });
        return this.polygon([[x2, y2], [bx, by], [cx, cy]], { fill: color });
    }
    /** グリッド（補助線） */
    grid(step = 50, opts = {}) {
        const { color = "#ffffff22", strokeWidth = 1, opacity = 1 } = opts;
        for (let x = 0; x <= this.width; x += step) this.line(x, 0, x, this.height, { stroke: color, strokeWidth, opacity });
        for (let y = 0; y <= this.height; y += step) this.line(0, y, this.width, y, { stroke: color, strokeWidth, opacity });
    }
    /** 見出し付きボックス */
    card(x, y, w, h, title, opts = {}) {
        const { fill = "#1d212e", stroke = "#3d5a8a", fontSize = 14 } = opts;
        this.rect(x, y, w, h, { fill, stroke, strokeWidth: 1.5, rx: 8 });
        if (title) this.text(x + w / 2, y + h / 2 + fontSize / 3, title, { fontSize, fill: "#d8dce6", anchor: "middle", fontWeight: 600 });
    }

    // ---------- 有機的描画 ----------
    /** チェーンAPIのパスビルダー。.move().line().curve().quad().arc().close() → .fill()/.stroke() */
    pathBuilder() { return new VectorPathBuilder(this); }
    /** Catmull-Romスプラインで滑らかな閉/開パスを生成（"d"文字列） */
    smoothPath(points, { closed = false, tension = 0.5 } = {}) {
        const pb = new VectorPathBuilder(this);
        pb.smooth(points, { closed, tension });
        return pb.toPath();
    }
    /**
     * 有機的なblob（不定形の塊）。つた・岩・細胞・雲等に。
     * 楕円周上の点を乱数で揺らがせCatmull-Romで滑らかに繋ぐ。
     * @returns "d" 文字列（path()に渡せる）
     */
    blob(cx, cy, rx, ry, opts = {}) {
        const { points = 14, jitter = 0.35, rotation = 0, seed = 1 } = opts;
        const rand = mulberry32(seed);
        const pts = [];
        for (let i = 0; i < points; i++) {
            const a = rotation + (i / points) * Math.PI * 2;
            const j = 1 + (rand() - 0.5) * 2 * jitter;
            pts.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j]);
        }
        return this.smoothPath(pts, { closed: true });
    }
    /** ハッチング（斜線）パターンをdefsに登録 */
    hatchPattern(id, opts = {}) {
        const { angle = 45, spacing = 6, color = "#000000", strokeWidth = 1, opacity = 1 } = opts;
        const rad = angle * Math.PI / 180;
        const size = spacing * 2;
        void rad; // angleは線の向きに内包済み（45度系の斜線構成）
        const content =
            `<line x1="${_num(-size)}" y1="${_num(size)}" x2="${_num(size)}" y2="${_num(-size)}" stroke="${_esc(color)}" stroke-width="${strokeWidth}" opacity="${opacity}"/>` +
            `<line x1="0" y1="${_num(size * 2)}" x2="${_num(size * 2)}" y2="0" stroke="${_esc(color)}" stroke-width="${strokeWidth}" opacity="${opacity}"/>` +
            `<line x1="${_num(size)}" y1="${_num(size * 3)}" x2="${_num(size * 3)}" y2="${_num(size)}" stroke="${_esc(color)}" stroke-width="${strokeWidth}" opacity="${opacity}"/>`;
        return this.pattern(id, size * 2, size * 2, content);
    }
    /** 同じパスを揺らして重ね描き（手描き陰影） */
    textureStroke(d, opts = {}) {
        const { count = 8, spread = 4, color = "#000000", opacity = 0.12, seed = 1 } = opts;
        const rand = mulberry32(seed);
        for (let i = 0; i < count; i++) {
            const jx = (rand() - 0.5) * spread;
            const jy = (rand() - 0.5) * spread;
            this.path(d, {
                fill: "none", stroke: color,
                strokeWidth: 0.8 + rand() * 0.8,
                opacity: opacity * (0.5 + rand() * 0.5),
                x: jx, y: jy,
            });
        }
    }

    // ---------- 出力 ----------
    /** defs以外の中身だけ（サブシーンやpattern用） */
    toSVGInner() { return this.elements.join("\n"); }

    /** 密度計測。「詳細さが足りない」を数値で自己検証するための統計 */
    stats() {
        const inner = this.toSVGInner();
        const count = (re) => (inner.match(re) || []).length;
        return {
            elements: this.elements.length,
            paths: count(/<path[\s>]/g),
            circles: count(/<circle[\s>]/g),
            ellipses: count(/<ellipse[\s>]/g),
            texts: count(/<text[\s>]/g),
            groups: count(/<g[\s>]/g),
            defs: this.defs.length,
            svgBytes: this.toSVG().length,
        };
    }

    toSVG() {
        const styleXml = this.styles.length ? `<style>\n${this.styles.join("\n")}\n</style>` : "";
        const defs = (this.defs.length || styleXml) ? `<defs>\n${styleXml}${this.defs.join("\n")}\n</defs>` : "";
        const bg = this.bg ? `<rect width="100%" height="100%" fill="${_esc(this.bg)}"/>` : "";
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${this.viewBox}" width="${this.width}" height="${this.height}">\n${defs}\n${bg}\n${this.toSVGInner()}\n</svg>`;
    }
}

/** 有機的な曲線パスを組み立てるチェーンAPI */
class VectorPathBuilder {
    constructor(scene) { this.scene = scene; this.d = ""; }
    move(x, y) { this.d += `M${_num(x)} ${_num(y)} `; return this; }
    line(x, y) { this.d += `L${_num(x)} ${_num(y)} `; return this; }
    /** 3次ベジェ: curve(c1x,c1y, c2x,c2y, x,y) */
    curve(c1x, c1y, c2x, c2y, x, y) { this.d += `C${_num(c1x)} ${_num(c1y)} ${_num(c2x)} ${_num(c2y)} ${_num(x)} ${_num(y)} `; return this; }
    /** 2次ベジェ: quad(cx,cy, x,y) */
    quad(cx, cy, x, y) { this.d += `Q${_num(cx)} ${_num(cy)} ${_num(x)} ${_num(y)} `; return this; }
    /** 円弧: arc(rx,ry,rotation,largeArc,sweep,x,y) */
    arc(rx, ry, rot, large, sweep, x, y) { this.d += `A${_num(rx)} ${_num(ry)} ${_num(rot)} ${large ? 1 : 0} ${sweep ? 1 : 0} ${_num(x)} ${_num(y)} `; return this; }
    close() { this.d += "Z "; return this; }
    /** Catmull-Romスプラインでpointsを滑らかに繋ぐ。tension: 0=直線的, 1=ゆるい */
    smooth(points, { closed = false, tension = 0.5 } = {}) {
        if (!points.length) return this;
        const n = points.length;
        const at = (i) => closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))];
        this.move(points[0][0], points[0][1]);
        const segs = closed ? n : n - 1;
        for (let i = 0; i < segs; i++) {
            const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
            const c1x = p1[0] + (p2[0] - p0[0]) * tension / 3;
            const c1y = p1[1] + (p2[1] - p0[1]) * tension / 3;
            const c2x = p2[0] - (p3[0] - p1[0]) * tension / 3;
            const c2y = p2[1] - (p3[1] - p1[1]) * tension / 3;
            this.curve(c1x, c1y, c2x, c2y, p2[0], p2[1]);
        }
        if (closed) this.close();
        return this;
    }
    toPath() { return this.d.trim(); }
    /** 塗りつぶしでシーンに追加 */
    fill(opts = {}) { return this.scene.path(this.toPath(), opts); }
    /** 線画でシーンに追加 */
    stroke(opts = {}) { return this.scene.path(this.toPath(), { fill: "none", ...opts }); }
    /** 塗り＋線画 */
    both(opts = {}) { const { strokeOpts = {}, ...rest } = opts; this.scene.path(this.toPath(), rest); return this.stroke(strokeOpts); }
}

function createVector(width, height, opts) { return new VectorScene(width, height, opts); }

// ============================================================
// [Raster] SDFラスタライザ — 不透明な実用資材（UI・テクスチャ）をPNG出力
//   Glow は「加算発光」専用。不透明ピクセルをアルファ合成で積む用途はこちら。
// ============================================================

/** "#rrggbb" + alpha → [r,g,b,a] float（Raster の色形式） */
function rgbaF(hex, a = 1) {
    const c = hexToRgbF(hex);
    return [c[0], c[1], c[2], a];
}

/** 線形グラデーションの色関数を作る。(x0,y0)→(x1,y1) 方向に stops を投影 */
function linearGrad(x0, y0, x1, y1, stops, alpha = 1) {
    const dx = x1 - x0, dy = y1 - y0;
    const len2 = dx * dx + dy * dy || 1;
    return (x, y) => {
        const t = clamp01(((x - x0) * dx + (y - y0) * dy) / len2);
        const c = rampColor(stops, t);
        return [c[0], c[1], c[2], alpha];
    };
}
/** 垂直グラデーションの短縮形（UI部品の99%はこれ） */
function vertGrad(y0, y1, stops, alpha = 1) {
    return linearGrad(0, y0, 0, y1, stops, alpha);
}

// SDFプリミティブ（負=内側、出力px単位）
function sdRoundRect(px, py, x, y, w, h, r) {
    // r が min(w,h)/2 を超えると標準式が破綻する（w/2-r が負になる）ためクランプ
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    const cx = x + w / 2, cy = y + h / 2;
    const qx = Math.abs(px - cx) - (w / 2 - r);
    const qy = Math.abs(py - cy) - (h / 2 - r);
    const ax = Math.max(qx, 0), ay = Math.max(qy, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdCircle(px, py, cx, cy, r) { return Math.hypot(px - cx, py - cy) - r; }
function sdCapsule(px, py, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const len2 = dx * dx + dy * dy || 1;
    const t = clamp01(((px - x0) * dx + (py - y0) * dy) / len2);
    return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
}

/**
 * 不透明ラスタレンダラー。
 * const ras = new FXD.RasterScene(128, 64)
 * ras.rect(0, 0, 128, 64, { fill: FXD.vertGrad(0, 64, [[0,"#2a3040"],[1,"#161a26"]]), radius: 8 })
 * const img = ras.finalize()  // { width, height, rgba } — encodePNG に渡せる
 *
 * GlowScene と同じく座標は出力px単位、内部SSAAでアンチエイリアス。
 * fill は [r,g,b,a] か fn(x,y)→[r,g,b,a]（linearGrad/vertGrad や独自ノイズ式を渡せる）。
 */
class RasterScene {
    constructor(width, height, { ss = 2 } = {}) {
        this.w = width; this.h = height;
        this.ss = ss;
        this.W = width * ss;
        this.H = height * ss;
        this.buf = new Float32Array(this.W * this.H * 4); // 非乗算RGBA
    }
    clear() { this.buf.fill(0); }

    /** src-over アルファ合成 */
    _over(x, y, r, g, b, a) {
        if (x < 0 || x >= this.W || y < 0 || y >= this.H || a <= 0) return;
        const i = (y * this.W + x) * 4;
        const da = this.buf[i + 3];
        const outA = a + da * (1 - a);
        if (outA <= 0) return;
        this.buf[i] = (r * a + this.buf[i] * da * (1 - a)) / outA;
        this.buf[i + 1] = (g * a + this.buf[i + 1] * da * (1 - a)) / outA;
        this.buf[i + 2] = (b * a + this.buf[i + 2] * da * (1 - a)) / outA;
        this.buf[i + 3] = outA;
    }

    /**
     * 領域を走査してfnの返す色を合成する低レベルAPI（テクスチャの出力先）。
     * fn(x, y): 出力px座標 → [r,g,b,a] or null
     */
    scan(x0, y0, x1, y1, fn) {
        const S = this.ss;
        const sx0 = Math.max(0, Math.floor(x0 * S)), sx1 = Math.min(this.W - 1, Math.ceil(x1 * S));
        const sy0 = Math.max(0, Math.floor(y0 * S)), sy1 = Math.min(this.H - 1, Math.ceil(y1 * S));
        for (let y = sy0; y <= sy1; y++) {
            for (let x = sx0; x <= sx1; x++) {
                const v = fn((x + 0.5) / S, (y + 0.5) / S);
                if (!v) continue;
                this._over(x, y, v[0], v[1], v[2], v.length > 3 ? v[3] : 1);
            }
        }
    }

    /**
     * SDF形状の塗りつぶし。sdf(x,y) は負で内側（出力px単位）。
     * SSAA内ではハードエッジ判定し、ダウンサンプルで滑らかになる（Glowと同じ方式）。
     */
    fillShape(x0, y0, x1, y1, sdf, fill) {
        const fillFn = typeof fill === "function" ? fill : () => fill;
        this.scan(x0, y0, x1, y1, (x, y) => {
            if (sdf(x, y) >= 0) return null;
            return fillFn(x, y);
        });
    }
    /** SDF帯状のストローク（width=線幅、内側にだけ広がるわけではなく中心線基準） */
    strokeShape(x0, y0, x1, y1, sdf, width, fill) {
        const fillFn = typeof fill === "function" ? fill : () => fill;
        const half = width / 2;
        this.scan(x0, y0, x1, y1, (x, y) => {
            if (Math.abs(sdf(x, y)) >= half) return null;
            return fillFn(x, y);
        });
    }

    rect(x, y, w, h, { fill, radius = 0 } = {}) {
        this.fillShape(x - 1, y - 1, x + w + 1, y + h + 1, (px, py) => sdRoundRect(px, py, x, y, w, h, radius), fill);
    }
    rectStroke(x, y, w, h, { fill, radius = 0, width = 1.5 } = {}) {
        this.strokeShape(x - width, y - width, x + w + width, y + h + width, (px, py) => sdRoundRect(px, py, x, y, w, h, radius), width, fill);
    }
    circle(cx, cy, r, { fill } = {}) {
        this.fillShape(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (px, py) => sdCircle(px, py, cx, cy, r), fill);
    }
    circleStroke(cx, cy, r, { fill, width = 1.5 } = {}) {
        this.strokeShape(cx - r - width, cy - r - width, cx + r + width, cy + r + width, (px, py) => sdCircle(px, py, cx, cy, r), width, fill);
    }
    /** 丸端の線分（カプセル） */
    line(x0, y0, x1, y1, width, { fill } = {}) {
        const mx = Math.min(x0, x1) - width, my = Math.min(y0, y1) - width;
        const mx1 = Math.max(x0, x1) + width, my1 = Math.max(y0, y1) + width;
        this.fillShape(mx, my, mx1, my1, (px, py) => sdCapsule(px, py, x0, y0, x1, y1) - width / 2, fill);
    }

    finalize() {
        const { w, h, ss, W } = this;
        const out = Buffer.alloc(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let r = 0, g = 0, b = 0, a = 0;
            for (let dy = 0; dy < ss; dy++) for (let dx = 0; dx < ss; dx++) {
                const i = ((y * ss + dy) * W + (x * ss + dx)) * 4;
                // カバレッジ平均は「アルファを掛けた色」の平均で取る（縁の色滲みを防ぐ）
                const sa = this.buf[i + 3];
                r += this.buf[i] * sa; g += this.buf[i + 1] * sa; b += this.buf[i + 2] * sa;
                a += sa;
            }
            const n = ss * ss;
            a /= n;
            if (a > 0) { r = r / n / a; g = g / n / a; b = b / n / a; }
            const o = (y * w + x) * 4;
            out[o] = Math.round(clamp01(r) * 255);
            out[o + 1] = Math.round(clamp01(g) * 255);
            out[o + 2] = Math.round(clamp01(b) * 255);
            out[o + 3] = Math.round(clamp01(a) * 255);
        }
        return { width: w, height: h, rgba: out };
    }
}

// ============================================================
// [UI] パラメトリックUI部品 — RasterScene 上に構築
//   色はすべてパラメータ。ゲームのデザイン言語に合わせるのは利用側の仕事。
//   （ダークファンタジー系の無難なデフォルト付き）
// ============================================================

/**
 * パネル（ウィンドウ・カードの下地）。
 * 縦グラデーションの胴体 + 上端のハイライト線 + 下端の影で立体感を作る。
 * 「立体」は光学的に正しくなくていい — 上が明るく下が暗いのがゲームUIの約束事。
 */
function uiPanel(ras, x, y, w, h, opts = {}) {
    const {
        radius = 8, c0 = "#262c3d", c1 = "#151926", border = "#3d5a8a",
        borderWidth = 1.5, highlight = "#ffffff", highlightAlpha = 0.14,
    } = opts;
    ras.rect(x, y, w, h, { fill: vertGrad(y, y + h, [[0, c0], [1, c1]]), radius });
    // 上端ハイライト（内側1pxの薄い白 — パネルの「厚み」）
    ras.line(x + radius * 0.8, y + 1, x + w - radius * 0.8, y + 1, 1.4, { fill: rgbaF(highlight, highlightAlpha) });
    // 外周ボーダー
    ras.rectStroke(x, y, w, h, { fill: rgbaF(border, 0.9), radius, width: borderWidth });
}

/**
 * ボタン。state: "normal" | "hover" | "pressed"
 * 3状態を1枚のシートに並べる時は例: examples/ui-kit-demo.js を参照。
 */
function uiButton(ras, x, y, w, h, opts = {}) {
    const { radius = 6, state = "normal" } = opts;
    // 3状態は知覚できるほど差を大きく取る — 僅差はゲーム画面では区別できない。
    // hover は縁を強く発光させ、pressed は全体を沈ませてシーンを消す
    const themes = {
        normal: { c0: "#33405c", c1: "#1d2438", border: "#4d6a9a", sheen: 0.14, hi: 0.18 },
        hover: { c0: "#55689a", c1: "#2e3a5c", border: "#a8c4f0", sheen: 0.3, hi: 0.45 },
        pressed: { c0: "#12141f", c1: "#232c44", border: "#2a3448", sheen: 0.02, hi: 0.0 },
    };
    // 色はテーマ既定 + opts.theme共通上書き + opts.theme[state]個別上書き。
    // ゲームのデザイン言語はライブラリを編集せず注入できること
    const th = { ...themes.normal, ...(themes[state] || {}), ...(opts.theme || {}), ...((opts.theme || {})[state] || {}) };
    const r = radius;
    ras.rect(x, y, w, h, { fill: vertGrad(y, y + h, [[0, th.c0], [1, th.c1]]), radius: r });
    // 上半分のシーン（ガラス質感。pressed では消える）
    ras.scan(x + 2, y + 2, x + w - 2, y + h * 0.45, (px, py) => {
        if (sdRoundRect(px, py, x + 2, y + 2, w - 4, h * 0.45 - 2, r - 2) >= 0) return null;
        const t = clamp01((py - y - 2) / (h * 0.45));
        return [1, 1, 1, th.sheen * (1 - t)];
    });
    ras.line(x + r, y + 1, x + w - r, y + 1, 1.4, { fill: rgbaF("#ffffff", th.hi * 0.7) });
    ras.rectStroke(x, y, w, h, { fill: rgbaF(th.border, 1), radius: r, width: 1.5 });
}

/**
 * ゲージ（HP/MPバー）。frac: 0..1 の充填率。
 * トラック（凹み）+ 充填グラデ + 上面の光沢線。色は fill0→fill1 の縦グラデ。
 */
function uiGauge(ras, x, y, w, h, frac, opts = {}) {
    const {
        radius = h / 2, frame = "#0d0f18", frameBorder = "#3d5a8a",
        fill0 = "#e8534a", fill1 = "#a02620", track = "#11141f",
    } = opts;
    // クランプしないと frac>1 で充填がトラックをはみ出し枠の上に描画される
    frac = clamp01(frac);
    // 外枠
    ras.rect(x, y, w, h, { fill: rgbaF(frame, 1), radius });
    ras.rectStroke(x, y, w, h, { fill: rgbaF(frameBorder, 0.8), radius, width: 1.2 });
    // トラック（内側1px凹んだ暗い溝）
    const tx = x + 1.5, ty = y + 1.5, tw = w - 3, th = h - 3;
    ras.rect(tx, ty, tw, th, { fill: rgbaF(track, 1), radius: radius - 1 });
    // 充填（幅をfracで。端が丸く欠けないよう最小幅を確保）
    const fw = Math.max(0, tw * frac);
    if (fw > 2) {
        ras.rect(tx, ty, fw, th, {
            fill: vertGrad(ty, ty + th, [[0, fill0], [1, fill1]]),
            radius: Math.min(radius - 1, fw / 2),
        });
        // 上面の光沢
        ras.scan(tx, ty, tx + fw, ty + th * 0.5, (px, py) => {
            if (sdRoundRect(px, py, tx, ty, fw, th, Math.min(radius - 1, fw / 2)) >= 0) return null;
            const t = clamp01((py - ty) / (th * 0.5));
            return [1, 1, 1, 0.22 * (1 - t)];
        });
    }
}

// ============================================================
// [Texture] ノイズテクスチャ — RasterScene に敷き詰める背景素材
//   period（正の整数）を指定するとタイル化（シームレスな繰り返し）になる。
//   period は noise 空間の周期: 「w * scale = period」に揃えれば継ぎ目が消える。
//   内部のノイズ倍率はすべて整数で統一しているため全層で周期が閉じる
//   （非整数倍率を混入すると倍率分だけ周期がずれて静かに壊れる — 改造時の注意）。
//   texWood は縞の周期が別途あるため period*freq が整数であること（違反時はthrow）。
// ============================================================

/**
 * 石材テクスチャ。fbm の明暗 + 2層の ridged 亀裂筋 + 粒状感。
 * 内部のノイズ倍率はすべて整数 — period によるタイル化が全層で閉じる。
 */
function texStone(ras, nz, x, y, w, h, opts = {}) {
    const {
        scale = 0.045, base = "#565b66", dark = "#2c2f38", light = "#7d8390",
        crackAmt = 0.5, period = 0, octaves = 4,
    } = opts;
    const cB = hexToRgbF(base), cD = hexToRgbF(dark), cL = hexToRgbF(light);
    ras.scan(x, y, x + w, y + h, (px, py) => {
        const nxv = nz.fbm(px * scale, py * scale, octaves, period);
        // 亀裂2層: 大きな割れ目 + 細かいひび。稜線ノイズの谷筋をくっきり掘る
        // （整数倍率のみ使う — 非整数倍率は period タイル化を壊す）。
        // 閾値を鋭くすると筋が「滲み」でなく「割れ目」になる
        const rv = nz.ridged(px * scale * 2 + 31, py * scale * 2 + 17, 3, period);
        const rv2 = nz.ridged(px * scale * 4 + 91, py * scale * 4 + 63, 2, period);
        const crack = smooth(clamp01((0.66 - rv) * 5.5)) * crackAmt
            + smooth(clamp01((0.58 - rv2) * 6.5)) * crackAmt * 0.55;
        // 細かい粒状感（石はミクロにザラつく — なめらかな雲は石に見えない）
        const speck = nz.fbm(px * scale * 8 + 77, py * scale * 8 + 55, 2, period) * 0.3;
        let t = clamp01(0.5 + nxv * 0.85 + speck);
        let col = t < 0.5 ? mixColor(cD, cB, t * 2) : mixColor(cB, cL, (t - 0.5) * 2);
        // 亀裂の芯はベース色よりさらに暗く掘り込む（影が落ちるため）
        const crackDeep = mixColor(cD, [cD[0] * 0.4, cD[1] * 0.4, cD[2] * 0.4], 0.6);
        col = mixColor(col, crackDeep, clamp01(crack));
        return [col[0], col[1], col[2], 1];
    });
}

/**
 * 金属テクスチャ。広い面のうねり（主役）+ 微細なヘアライン（脇役）+ シーン光沢。
 * ヘアラインだけにすると「段ボール」になる — 金属感は大きな明暗のうねりから来る。
 * 異方性は y 方向の整数倍拡大で作る（x圧縮だと period の整数性を要求するが、
 * y整数倍は任意の整数 period でタイル化が閉じる）。
 */
function texMetal(ras, nz, x, y, w, h, opts = {}) {
    const {
        scale = 0.05, base = "#6a707c", dark = "#3c4048", light = "#9aa2b0",
        brush = 0.35, sheenY0 = 0.25, sheenY1 = 0.55, sheenAmt = 0.35, period = 0,
    } = opts;
    const cB = hexToRgbF(base), cD = hexToRgbF(dark), cL = hexToRgbF(light);
    ras.scan(x, y, x + w, y + h, (px, py) => {
        // 主役: 広い面の明暗うねり（鍛造・圧延のむら）
        const broad = nz.fbm(px * scale, py * scale, 3, period);
        // 脇役: 微細なヘアライン（y高周波・x低周波 = 水平の細筋）。振幅は控えめに
        const hair = nz.fbm(px * scale * 2 + 43, py * scale * 8 + 19, 2, period);
        // 時々走る深い傷（稜線の谷筋をスパースに）
        const scratch = smooth(clamp01((0.4 - nz.ridged(px * scale + 11, py * scale * 4 + 29, 2, period)) * 6)) * 0.35;
        const relY = clamp01((py - y) / h);
        const sheen = Math.exp(-Math.pow((relY - (sheenY0 + sheenY1) / 2) / ((sheenY1 - sheenY0) / 2), 2)) * sheenAmt;
        let t = clamp01(0.5 + broad * 0.55 + hair * brush * 0.5 + sheen - scratch);
        const col = t < 0.5 ? mixColor(cD, cB, t * 2) : mixColor(cB, cL, (t - 0.5) * 2);
        return [col[0], col[1], col[2], 1];
    });
}

/**
 * 木目テクスチャ。縦方向の縞を domain warp で揺らがせる。
 * rings=true で年輪状（中心からの距離で縞を作る）。
 */
function texWood(ras, nz, x, y, w, h, opts = {}) {
    const {
        scale = 0.06, dark = "#4a2f1a", light = "#7a5230", freq = 1.6,
        warpAmt = 2.2, rings = false, rcx = 0.5, rcy = 0.5, period = 0,
    } = opts;
    // 縞は sin(2π·coord) で周期1 — タイル化には period*freq が整数でなければならない
    // （静かに壊れるより fail-fast。freq を調整するか period を整数比に合わせる）
    if (period > 0 && !rings) {
        const cyc = period * freq;
        if (Math.abs(cyc - Math.round(cyc)) > 1e-9)
            throw new Error(`texWood: period(${period})*freq(${freq}) が整数でないとタイル境界で縞がずれる。freq か period を調整して`);
    }
    const cD = hexToRgbF(dark), cL = hexToRgbF(light);
    ras.scan(x, y, x + w, y + h, (px, py) => {
        let coord;
        if (rings) {
            coord = Math.hypot(px - (x + w * rcx), py - (y + h * rcy)) * scale * freq;
        } else {
            coord = px * scale * freq;
        }
        // 座標をノイズで歪ませてから縞を取る — 直線縞は「生成感」の正体
        const wv = nz.warp(px * scale, py * scale, warpAmt, 3, period) * 1.6;
        const grain = Math.sin((coord + wv) * Math.PI * 2);
        const fine = nz.fbm(px * scale * 3, py * scale * 3, 2, period) * 0.15;
        const t = clamp01(0.5 + grain * 0.32 + fine);
        const col = mixColor(cD, cL, t);
        return [col[0], col[1], col[2], 1];
    });
}

// ============================================================
module.exports = {
    mulberry32, clamp01, ramp, smooth, pulse,
    hexToRgbF, rgbFToHex, mixColor, rgbToHsl, hslToRgb, harmony, rampColor,
    encodePNG,
    GlowScene, composeSheet,
    makeParticles, drawSpiralInflow, drawBurstSpark, drawEmber,
    PixelGrid,
    makeNoise2D,
    flameFrame, smokeFrame, splashFrame,
    lightningShape, drawLightning, drawSigil,
    VectorScene, VectorPathBuilder, createVector,
    rgbaF, linearGrad, vertGrad,
    sdRoundRect, sdCircle, sdCapsule,
    RasterScene,
    uiPanel, uiButton, uiGauge,
    texStone, texMetal, texWood,
};
