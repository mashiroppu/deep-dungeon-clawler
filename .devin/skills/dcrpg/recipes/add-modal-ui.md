# モーダルUI追加レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。

## いつ使うか

設定・確認・選択系の新しいモーダル画面を追加する時。

## このゲームのモーダル流儀（decisions.md + 実コード）

1. **innerHTML テンプレートで再生成** — DOM作り込みではなくテンプレート文字列を代入
2. **開く時は探索を止める**（`dungeon.status.exploring = false` または paused）
3. **閉じる時は `continueExploring()` で再開**するのが流儀
4. **レイアウトがガタつく変更は不可** — バッジ出現/消失・ボタン幅変化はNG。visibility切替か固定幅で対処
5. 閉じる時は `innerHTML = ""` で内容も破棄（イベントリスナのゴミを残さない）

## 実例パターン（dungeon.js 83行〜のリプレイモーダル）

```js
defaultModalElement.innerHTML = `
<div class="content">
    <div class="content-head">
        <h3>${t("dgn.replayTitle")}</h3>
        <p id="replay-close"><i class="fa fa-xmark"></i></p>
    </div>
    <div class="row">…フォーム要素…</div>
    <div class="button-container">
        <button id="replay-confirm">${t("common.confirm")}</button>
    </div>
</div>`;

const close = () => {
    defaultModalElement.style.display = "none";
    defaultModalElement.innerHTML = "";      // ← 内容も破棄するのが流儀
    dimDungeon.style.filter = "brightness(100%)";
    // …continueExploring 等の再開処理…
};
document.querySelector("#replay-close").addEventListener("click", close);
```

ポイント:

- **クラスは既存のものを使う**（`content`/`content-head`/`row`/`button-container`）— CSS は既にデザイン済み。勝手なクラスを足すとダークファンタジー調から浮く
- `t()` / `tParams()` で全テキストをi18n経由に（ハードコード禁止 — i18n-guard フックが警告）
- innerHTML 代入**後に** querySelector でイベントをbind（代入前の要素参照は死んでいる）
- **XSS注意**: テンプレートに `${}` で差し込むのは `t()` の固定文言と数値だけにすること。**ユーザー入力・アイテム名・インポート文字列・プレイヤー名をそのまま埋め込むと stored XSS になる**。可変文字列は textContent で代入するか、`<>""` を除去/エスケープしてから（譲渡アイテム名は特に — 外部由来。transfer.js の検証思想と同じ）
- イベント登録は実例では `.onclick` 直代入が多い（リプレイモーダルもそう）。新規は addEventListener 推奨だが、コードベースの混在は既知

## 手順

1. 既存の近いモーダル（リプレイ/確認/選択）をコピー改造
2. 開く処理: 探索停止 → `innerHTML` 代入 → `display` 表示 → 背景 `brightness()` 減光
3. 閉じる処理: `display:none` + `innerHTML=""` + brightness 復帰 + `continueExploring()`
4. i18n: `STRINGS` に日英両方のキー追加（**片方だけは絶対NG**）
5. 確認系は確認ボタンとキャンセルの両方を用意（一方的なモーダルはない）

## ゲート確認項目

- [ ] **探索の停止/再開が対になっているか** — 開いたまま探索が進むと戦闘開始とモーダルが競合する（状態遷移の穴・品質ゲート a）
- [ ] モーダルを開いたまま戦闘に入る経路はないか — 戦闘開始は探索イベント由来なので exploring=false で防げているか
- [ ] 閉じた後に setTimeout/interval が残らないか — モーダル内でタイマーを使ったら close で必ず止める
- [ ] レイアウトのガタつき: 要素の出し入れでボタンが動かないか（ユーザー明確NG事項）
- [ ] テキストは全て `t()` 経由か。日本語主UIなので ja 優先確認
- [ ] ESCやクローズボタン等、**複数の閉じ方**があれば全部で同じ close 処理を通るか

## 落とし穴

- innerHTML 再代入で**イベントリスナは消える** — bind は代入のたびに必要。逆に言えば close で innerHTML="" にすればリスナごと掃除できる（これが流儀の利点）
- `onclick` 直書きがコードベースに混在しているが、新規は addEventListener で揃える
- モーダル重ねがきは想定されていない構造 — モーダルから別モーダルを開く設計は避ける（一度閉じてから開く）
- select/input の値は innerHTML 再生成で消える — 再オープン時に前回値を復元したければ外側の変数に保持
