# layout.md — レイアウト技術リファレンス

> 対応スニペット（playground で実際に見られる）: `layout-centering` / `layout-flexbox-pitfall` /
> `layout-grid-autofill` / `layout-stacking-context` / `debug-common`
> 全ての記述はスニペットでレンダリング確認済み。**推測で書かれた条項はないはず — 嘘を見つけたら直すこと**。

## どの技術を選ぶか（判断フロー）

- **一列/一行の並び** → flexbox（`display:flex` + `gap`）
- **二次元の格子・面の分割** → grid。列数自動は `repeat(auto-fill, minmax(52px, 1fr))`
- **中央に置きたいだけ** → 親に `display:grid; place-items:center`（最短）
- **画面/親に対して固定・浮遊** → position（後述）
- float は使わない（現代ではレイアウト用途では不要）

## flexbox の要点

```css
.row { display: flex; gap: 8px; align-items: center; }
.main { flex: 1; min-width: 0; }   /* ← min-width:0 がないと長い内容で縮まない */
```

- `flex: 1` = `flex: 1 1 0%` — 残りを均等に分け合う
- **最重要の罠: flex/grid item は `min-width:auto`（内容最小幅）が初期値**。
  「flex:1なのに縮まない・はみ出す」は9割これ。`min-width: 0` を足して初めて
  `overflow:hidden`/`text-overflow:ellipsis` が効く（スニペット layout-flexbox-pitfall で実演）
- `margin:auto` は flex/grid item の両方向中央寄せに使える（意外と便利）
- `justify-content` は主軸、`align-items` は交差軸。direction を変えると軸が入れ替わる

## grid の要点

- `grid-template-columns: repeat(auto-fill, minmax(52px, 1fr))` — 幅に応じて列数自動。
  **auto-fill は空列を残す（左寄せのインベントリ向き）、auto-fit は潰して均等配分**
- `grid-template-areas` — 構造が文字列で見える。複雑な画面骨格に向く
- `aspect-ratio: 1` — 正方形スロットを height なしで作る
- `subgrid` は主要ブラウザ対応済みだが、まず入れ子 grid で足りるか考える

## position の要点（混乱の本丸）

- `absolute` は **最も近い position:static 以外の祖先** が基準。
  なければ viewport（正確には initial containing block）
- **罠: `transform`/`filter`/`perspective` を持つ祖先も基準になる**。
  「モーダル内で fixed が効かない」「absolute が変な場所に」はまず祖先の transform を疑え
  （debug-common スニペットで実演）
- `sticky` はフローに残りつつ閾値で貼りつく。親の高さが範囲 — 親が短いとすぐ外れる
- `fixed` は viewport 基準（ただし transform 持ち祖先があるとそちら基準に化ける）

## 積層コンテキスト（z-index が効かない理由）

- z-index は **同じ積層コンテキスト内でしか競えない**
- 新しい積層コンテキストを作るもの: position+z-index、opacity<1、transform、filter、
  `isolation:isolate`、grid/flex item の z-index 等
- **子は親のコンテキストから出られない** — 親 z-index:1 の中の z-index:9999 は
  兄弟の z-index:2 に負ける（layout-stacking-context スニペットで実演）
- 数値競争（9999合戦）は設計ミス。解決: DOM を平坦に近づける、オーバーレイは body 直下に出す
- `z-index` なしの重なり順は「DOM順（後が上）」。非positioned要素は positioned より下

## 中央寄せの決定版（layout-centering で全検証済み）

| 方法 | 書き方 | 使いどき |
|---|---|---|
| flex | `display:flex; justify-content:center; align-items:center` | 汎用 |
| grid | `display:grid; place-items:center` | 最短・推奨 |
| absolute | `top:50%;left:50%;transform:translate(-50%,-50%)` | フローから外す時 |
| margin | flex/grid親の中で `margin:auto` | 1要素だけ |

`text-align:center` はインラインの中身用。ブロック自体は中央に来ない。

## overflow とスクロール

- `overflow:hidden` は BFC（ブロック整形コンテキスト）も作る — float 時代の名残で
  マージン突き抜け防止等に効くが、現代では `display:flow-root` が意図明示
- スクロールバーの出現でレイアウトがガタつく問題: `scrollbar-gutter: stable` で対処
  （このゲームは「ガタつき禁止」ルールがある — モーダル開閉で太さが変わらないよう注意）
- `::-webkit-scrollbar` 系はゲームでもカスタム済み（style.css 123-146行）
