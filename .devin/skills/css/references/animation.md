# animation.md — アニメーション技術リファレンス

> 対応スニペット: `anim-transform-vs-layout` / `anim-game-feel` / `anim-steps` / `anim-transition-gotchas`
> ゲーム本物のkeyframesは style.css（hitflash/shake/dmg-numbers/lowhp-pulse）と ambience.css（modal-in）にある — 真似る前に実物を読め。

## 第一法則: transform と opacity だけを動かす

- width/height/top/left/margin/padding を動かすと **毎フレーム レイアウト→ペイント** が走る
  （reflow。重い画面でカクつく）
- `transform`/`opacity` は合成スレッドで完結しレイアウトを汚染しない
- 置き換え例: 幅伸縮→`transform:scaleX`+`transform-origin` / 移動→`translate` / 出現→`opacity`+`scale`
- **filter は多くの現行ブラウザで合成されるが保証外**（ゲームの hitflash は filter 派。
  面積が小さいので実害はないが、画面級の要素で filter アニメは避ける）
- `will-change` は乱用しない — メモリを食う。本当にカクつく要素にだけ、動かす直前にJSで付ける運用が正道

## ゲームフィールの原則（実機から採掘した知見）

1. **フラッシュは最初の1フレームが最大強度**。hitflash は `0%{filter:brightness(3)...}` から
   減衰するだけ。溜め（立ち上がり）を作ると「殴られた感」が死ぬ
2. **シェイクは小さく速く**（1-3px・0.2-0.4s・微回転つき）。実機の `.animation-shake` は 0.2s。大きいシェイクは安っぽい
3. **ダメージ数値は scale(1.5)で出て即通常サイズに沈静し、上に浮きながら消える**
   （dmg-numbers 実物の構造。transform+opacity のみ — 模範的）
4. **UI の応答は 0.1-0.2s**。それ以上は「もっさり」、以下は「検知できない」
5. ボタン押下は `transform: translateY(1px)` — 物理的に沈む感触

## transition の実務

```css
.btn {
    transition: background-color .15s ease, transform .1s ease;  /* プロパティ明示 */
}
```

- **必ず通常状態の側に書く**。`:hover` 側に書くと外れた瞬間カクッと戻る
  （anim-transition-gotchas で実演）
- `transition: .2s`（=all）はこのゲームの流儀だが、意図しないプロパティまで動く副作用がある。
  新規はプロパティ明示を推奨、ゲームでは合わせてもよい
- **display はアニメーションできない**（離散プロパティ）。消える表現は
  `opacity`+`visibility`（visibility は transition で遅延切替できる）か、
  モダンなら `@starting-style` + `transition-behavior: allow-discrete`
- height:auto への遷移はできない。古典的 hack は max-height だが、現代は
  grid 行の `0fr→1fr` 遷移が正攻法。`interpolate-size: allow-keywords` もあるが 2025年時点で Chromium 系のみ（Firefox/Safari 未対応）なのでクロスブラウザ用途にはまだ使えない

## keyframes の実務

```css
@keyframes pulse {
    0%, 100% { opacity: 1; }
    50%      { opacity: 0.5; }
}
.x { animation: pulse 1s ease-in-out infinite; }
```

- keyframes の記述順は自由（% が意味を持つ。ゲームの dmg-numbers は降順で書かれているが合法）
- `animation-fill-mode: forwards` — 終了状態で止める。backwards は開始前から0%を適用
- `animation-play-state: paused` — JSからの一時停止に使える（クラス付け替え要らず）
- **steps(n) は飛び値**。スプライトシート再生の基本: シート幅÷コマ幅=steps数、終点は
  シート幅ネガティブ（anim-steps で実演）。linear だとコマが滲んでピクセル感が死ぬ

## タイミング関数の感覚

- `ease-out` — UI 出現の正義（速く出て緩やかに止まる＝応答感）
- `ease-in` — 消える系（ゆっくり立ち上がって加速して消える）
- `cubic-bezier` で誇張できる。ゲームの dmg ゴーストは `cubic-bezier(1, 0.1, 0.1, 0.1)` で
  独特の粘りを出している（実物: style.css bb-hp .dmg）
- バネっぽさは `cubic-bezier(0.34, 1.56, 0.64, 1)`（行き過ぎて戻る）が定番

## パフォーマンス検証

- カクつきを疑ったら DevTools Performance か、手っ取り早くは「アニメ対象プロパティを
  transform/opacity に直して改善するか」で切り分け
- 大面積の box-shadow/blur のアニメは高コスト。ゲームでは敵スプライト級のサイズに留める
