# game-ui.md — ゲームUIパターンリファレンス

> 対応スニペット: `gameui-gauge` / `gameui-panel-modal` / `anim-game-feel`
> このゲーム固有のUI構築術。**実装前に tokens.md で色・質感を確認すること**。
> 参照元の実物: style.css（battle-bar/modal/鍛造ボタン）— 行番号は変わりうるので grep で探す。

## ゲージ（HP/XP/進行度）— gameui-gauge で全検証済み

**構造の要点**: 窪んだトラック + フラットfill。立体感はトラックの inset 影が担う。
色は本家実測値（トラック `grey` / HP `#e40000` / XP `#9a00b9`）— 単色で十分なのがこのゲームの答案。

```css
.gauge {
    position: relative;
    height: 1rem;               /* 本家HPと同じ。XPは 0.4rem と極薄い */
    background: grey;           /* 本家 .empty-bar は文字通り grey */
    border: 1px solid #000;
    box-shadow: inset 0 2px 4px rgba(0,0,0,0.7);  /* 窪みの正体はinset影 */
    overflow: hidden;
}
.gauge .fill {
    position: absolute; inset: 0;
    width: 65%;  /* JSが width を書き換える */
    transition: width .1s;      /* 本家は .1s — ほぼ即時 */
    background: #e40000;        /* 本家実測値・フラット */
}
```

- 本家は `margin-top: -1rem` の負マージン重ね（歴史的構造）。新規は absolute の方が頑丈
- width 遷移で十分（面積が小さいので reflow コストは無視できる）。大きいゲージなら scaleX 検討

### ダメージゴースト — 「失った量」の可視化（格ゲー式）

```css
.gauge .ghost { width: 65%; background: #dbc72a; transition: width 0.5s cubic-bezier(1, 0.1, 0.1, 0.1); }  /* 本家実測: 0.5s・極端な減速 */
.gauge .fill  { width: 40%; transition: width .15s; }  /* fillは即時、ghostは遅い */
```

- **気持ちよさの正体は速度差**: hp は即縮み、黄色いゴーストは遅れて追いかける。
  差分が「失った分」として目に残る。実物は style.css の `.bb-hp .dmg`
- JS側の協力が必要（hp確定後にghostへ遅延反映）。CSSだけでは完結しない点に注意

### 低HP警告 — 色でなく明度で脈動

```css
.gauge.lowhp .fill { animation: lowhp .9s ease-in-out infinite; }
@keyframes lowhp { 50% { filter: brightness(1.6) saturate(1.4); } }  /* 実測値 */
```

opacity で脈動すると背景が透けて貧弱になる。brightness は塗りが生きたまま光る。

## パネル・モーダル — gameui-panel-modal で実演

このゲームの奥行きは **box-shadow の層構造**から生まれる。色だけ真似ても平板になる —
**層構造ごと借りること**（実測値は tokens.md）:

- パネル: 内側の窪み `inset 0 0 18px rgba(0,0,0,0.6)` + 外縁ハイライト `0 1px 0 rgba(255,255,255,0.03)`
- モーダル: 4層（黒縁 1px / 金の微光 3px / 落ち影 30px / 内側の暗がり inset 60px）
- 見出しは `color: var(--gold)` + `text-shadow: 0 2px 0 #000, 0 0 12px rgba(212,175,55,0.25)`

## ボタン — 鍛造金属パターン

- 縦グラデ `#2b2b3d→#1a1a26`、上縁 `inset 0 1px 0 rgba(255,255,255,0.06)`、底の厚み `0 2px 0 #0a0a10`
- hover: 一段明るいグラデ `#3d3d58→#26263a` + 枠 `--gold-dim`
- active: `translateY(1px)` + 底影を 1px に縮める（沈み込み）

## ガタつき禁止（このゲームの硬いルール — decisions.md 由来）

- バッジの出現/消失・ボタン幅の変化でレイアウトが動いてはいけない
- 対処: **visibility 切替**（スペースは保持）・固定幅/min-width・`scrollbar-gutter: stable`
- 数値の桁変わりもガタつきの原因 — 等幅フォントか `font-variant-numeric: tabular-nums` で吸収
- モーダル開閉で背後のスクロールバーが消える場合もガタつく — スクロールコンテナを body 以外にするのが根本解

## レアリティの扱い

- 色は tokens.md の6段（WoW式）。テキストにクラス `.Rare` 等を直接当てるのがゲーム流儀
- 枠やアイコン背景にも同色を使う場合は、**発光させすぎない** — 暗いUIで彩度の高い色は
  文字色として使う分には映えるが、面で使うとうるさい。面は暗色+枠線で色を示すのがこのゲームの美意識

## ツールチップ・ポップオーバー

- オーバーレイは **body 直下に出す**のが原則（積層コンテキストの閉じ込め回避 — layout.md 参照）
- 表示は opacity+visibility の transition。display:none 切替だとアニメしない
- 位置は JS 計算が必要なら transform で動かす（left/top は reflow）

## 数値ポップ（ダメージ/回復数値）

- anim-game-feel スニペット参照。`pointer-events:none` 必須（クリックを邪魔しない）
- 要素は使い捨て（animation 終了後に JS で remove）。貸し借りプールは複雑化しがち — まず使い捨てで
- 色: 実機は通常 white・クリットのみ `#ffd24a`（特大+ゴールド）。真似るならこの2色体系が正典。回復に緑を足すのはあり
