# debugging.md — CSSデバッグ処方箋

> 対応スニペット: `debug-common` / `layout-stacking-context` / `layout-flexbox-pitfall` / `anim-transition-gotchas`
> 「症状→原因→処方」の順。**闇雲に値を変えず、まず原因を特定する**。ブラウザDevToolsが最強の武器:
> 要素選択→Computed タブで「実際に効いている値」と「どのルールが勝ったか」が見える。

## 症状別の処方

### 「z-index を上げても前に出ない」

- **原因9割: 積層コンテキストの閉じ込め**。親が低い z-index/opacity<1/transform 持ちで、
  子はその中に閉じ込められている。9999 にしても無駄
- 処方: DOM を平坦に（オーバーレイは body 直下）/ 親の transform・opacity を外せないか検討 /
  同じコンテキスト内で z-index を付け直す
- 診断: DevTools の Layers パネルか、祖先を上に辿って transform/filter/opacity<1 を探す

### 「flex:1 なのに縮まない・はみ出す」

- **min-width:auto（内容最小幅）が初期値**。`min-width: 0` を足す
- 長いURL/英字列は `overflow-wrap: anywhere` も必要なことがある
- grid item も同じ仕様

### 「absolute/fixed が変な場所に出る」

- 基準は「最も近い position:static 以外の祖先」。**transform/filter/perspective 持ちも基準になる**
- 診断: 祖先を辿ってこれらのプロパティを探す。モーダルにアニメ（transform）が付いていると
  その内部の fixed は viewport 基準にならない
- 処方: 基準にしたい要素に `position:relative` を明示 / オーバーレイは body 直下に移す

### 「transition が動かない」チェックリスト

1. transition が `:hover` 側に書かれていないか（→通常状態の側に書く）
2. 対象プロパティはアニメーション可能か（display は不可。height:auto も不可）
3. 値の変化は本当に起きているか（DevTools でクラス適用前後の Computed を見る）
4. JSで同フレームに display:block 化+クラス追加していないか — 初期値が確定する前に
   変化すると遷移がスキップされる。requestAnimationFrame 1回挟むか forced reflow

### 「マージンが効きすぎ/変な空白」— margin collapse

- 縦の隣接 margin は**足されず大きい方に相殺**される。20px+20px=20px
- 親に border/padding が無いと子の margin が親を「突き抜ける」（親の外に出る）
- 処方: 親に `padding: 1px` 系を入れる / `display:flow-root` / そもそも margin でなく
  親の `gap`（flex/grid）や padding で間隔を作る — **現代は gap 推奨、collapse 問題が消える**

### 「100vh がモバイルで合わない」

- モバイルは URL バーで見えない領域ができる。`100dvh`（dynamic viewport）を使う
- このゲームは PC 主体だが、モバイル対応を書く時だけ覚えておく

### 「box-sizing ではみ出す」

- `width:100%` + padding は content-box だと必ずはみ出す
- このゲームは `* { box-sizing: border-box }` 済み（style.css 冒頭）。新規の独立CSSを書く時は
  忘れずに入れる

### 「ホバーが取り残される」（タッチデバイス）

- タップ後に :hover が残りっぱなしになる。`@media (hover: hover)` で囲って
  ホバー可能な環境だけに効かせるのが現代の解

### 「画像/スプライトが滲む」

- ピクセルアートの拡大は `image-rendering: pixelated`（このゲームの敵スプライトに必須）
- 逆に写真系に pixelated を付けると汚い — 用途限定

## 通用するデバッグ手順（どんな症状でも）

1. **DevTools で要素を選択 → Computed**。「効いているはずの値」がいるか、
   打ち消し（取り消し線）されているか — 打ち消しなら詳細度/順序の問題
2. **要素を半分に削る**。再現する最小のHTML/CSSを作る（playground の snippets/ に
   置けば切り分け環境になる — それがこの playground の副次用途）
3. **border: 1px solid red 戦法**。古典だが強い。あるいは `outline`（レイアウトを動かさない）
4. それでも駄目なら **仕様の誤解を疑う** — このファイルか MDN で該当プロパティの項を読む。
   CSSのバグの9割はブラウザのバグではなく仕様理解の不足

## ゲーム固有の注意

- style.css には**同名セレクタの定義が複数ある**（button は2箇所 — 歴史的経緯、後勝ち）。
  「変更が効かない」時は別箇所の後勝ち定義を疑え。`grep -n "^button" style.css` で確認
- JS からの `element.style` 操作はインライン=詳細度最強。CSS側から上書けない
- モーダルは innerHTML 再生成で開くたび作り直される — :hover 状態や transition の
  初期化は毎回リセットされる。初回描画チラつきに注意（必要なら @starting-style か rAF 1回）
