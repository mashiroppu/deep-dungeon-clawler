# modern-css.md — モダンCSSリファレンス

> 対応スニペット: `modern-has-clamp` / `modern-layers-specificity`
> ブラウザ対応情報は 2025年12月時点で web_search 確認済み。このゲームはモダンブラウザ前提
> （レガシー対応不要）なので全て実戦利用可。ベンダープレフィックス（-webkit- 等）は現代では不要
> — ゲームに残っているのは歴史的経緯であり、新規には書かない。

## :has() — 「親セレクタ」（2023年12月 Baseline / 全ブラウザ対応済み）

```css
.card:has(.badge) { border-color: var(--gold-dim); }      /* バッジがあるカードだけ */
.card:has(input:checked) { opacity: .55; }                 /* チェック状態を親に伝播 */
.card:not(:has(*)) { display: none; }                      /* 空なら消す */
```

- JSでクラスを付け替えていた仕事の多くがこれで消える
- **制約**: :has() のネスト不可、擬似要素は引数に使えない
- **未対応ブラウザではルールごと無効になる** — 必須の見た目は :has なしでも成立させ、
  強化として使う（プログレッシブエンハンスメント）
- 詳細度は引数の最も強いセレクタを引き継ぐ（:is() と同じ）

## clamp() — メディアクエリ不要の流動サイズ

```css
font-size: clamp(14px, 4vw, 28px);   /* 最小, 推奨, 最大 */
width: clamp(200px, 50%, 600px);
```

- ビューポート追従しつつ両端で止まる。タイポグラフィとコンテナ両方に効く
- `min()`/`max()`/`calc()` 入れ子も可。calc 内の演算は `+ - * /`（空白必須: `calc(100% - 1rem)`）

## @layer — 詳細度戦争の終結（2022年 Baseline）

```css
@layer base, components, overrides;   /* 宣言順が強さの順 */
@layer base { .btn { ... } }
@layer overrides { .btn { ... } }     /* 詳細度が低くても base に勝つ */
```

- **レイヤー順が詳細度より先に効く**。!important なしで上書きの秩序を作れる
- 注意: **レイヤーなしのスタイルはレイヤーありより強い**。このゲームの既存CSSは
  レイヤーなし — 新規パーツを @layer に入れると既存に負けることに注意
- 詳細度の序列（レイヤーなし同士）: インライン > #id > .class/属性/擬似クラス > 要素
- `!important` は序列を反転させる（レイヤーでは前のレイヤーが勝つ）— 使わない方向で

## コンテナクエリ — ビューポートでなく親の幅で変化（2023年2月 Baseline）

```css
.panel-container { container-type: inline-size; }
@container (min-width: 400px) {
    .card { grid-template-columns: 1fr 1fr; }
}
```

- 「置き場所に応じて自分を変える部品」が作れる。再利用コンポーネントの本命
- 注意: container-type を親に忘れがち。サイズコンテキストを作ると layout が少し変わる場合あり

## よく使う現代プロパティ集

| プロパティ | 何が嬉しいか |
|---|---|
| `aspect-ratio: 1` | height なしで比率固定（正方形スロット等） |
| `inset: 0` | top/right/bottom/left の一括指定 |
| `gap` | flex/grid 共通の間隔（margin ハック不要） |
| `text-wrap: balance` | 見出しの改行バランスを自動調整 |
| `color-mix(in srgb, var(--gold) 30%, transparent)` | 色の混合計算。透過バリエーション生成に |
| `:focus-visible` | キーボード操作時だけフォーカス枠（マウスでは出さない） |
| `overscroll-behavior: contain` | スクロール連鎖（背後までスクロール）を止める |
| `scrollbar-gutter: stable` | スクロールバー出現のガタつき防止 |

## display の出し入れをアニメーションする新技術

```css
.fade {
    transition: opacity .2s, display .2s;
    transition-behavior: allow-discrete;  /* display も遷移に乗る */
}
@starting-style { .fade.open { opacity: 0; } }  /* 開く直前の初期状態 */
```

- 比較的新しい（2024年〜）。対応はブラウザで差があるため、ゲームで使うなら
  まず従来の `opacity + visibility` パターンで十分か検討すること:

```css
.overlay { opacity: 0; visibility: hidden; transition: opacity .2s, visibility .2s; }
.overlay.open { opacity: 1; visibility: visible; }
```

## ネスティング（2023年 Baseline — 全ブラウザ対応済み）

```css
.card {
    padding: 8px;
    &:hover { border-color: var(--gold-dim); }
    .title { color: var(--gold); }   /* クラスは & 省略可。要素セレクタも relaxed nesting 以降は裸で書けるが、明示のため & を付ける習慣は無害 */
}
```

- プリプロセッサなしでネスト可。ただし**このゲームは素のCSSを平たく書く流儀** —
  大規模導入は流儀と相談。部分的な整理には使える
