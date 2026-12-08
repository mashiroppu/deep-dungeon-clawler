---
name: dcrpg
description: ダンジョンクローラーRPG開発のコーディング技術集。ゲーム固有の実装レシピ（アビリティ/アフィックス/敵/装備/モーダル/セーブ/FX配線）+ ローグライク汎用ライブラリ dcrpg.js（ダンジョン生成/戦利品/戦闘数学/経路探索/視界）+ コードベースの流儀と落とし穴。「アビリティ追加」「アフィックス」「敵を増やす」「ダンジョン生成」「戦利品」「ドロップ率」「ダメージ計算」「経路探索」「視界」「FOV」「バランス計算」「ローグライク」等で使う。
allowed-tools:
  - exec
  - read
  - grep
  - glob
  - edit
  - write
---

# dcrpg — ダンジョンクローラーRPG開発技術

3つの層からなる:

1. **recipes/** — deep-dungeon-clawler 固有の実装レシピ（実コードから採掘済み・行番号つき）
2. **dcrpg.js** — ローグライク汎用の決定的ライブラリ（依存ゼロ・seed再現・fail-fast）
3. **流儀と落とし穴**（このファイル後半）— コードベースで正しく書くためのパターン集

## タスク → レシピの索引

| やりたいこと | レシピ |
|---|---|
| アビリティを追加・調整 | `recipes/add-ability.md` |
| アフィックス（装備効果）を追加 | `recipes/add-affix.md` |
| 敵・ボスを追加 | `recipes/add-enemy.md` |
| 装備タイプ/レアリティ体系を変更 | `recipes/add-equipment.md` |
| モーダルUIを追加 | `recipes/add-modal-ui.md` |
| セーブ項目を追加 | `recipes/add-save-field.md`（+ `save-compat` スキル併用） |
| エフェクト演出を配線 | `recipes/wire-fx.md`（+ `fxdraw` スキルで素材生成） |
| バランス検証 | `balance-check` スキル + ライブラリの COMBAT 部門 |

**レシピの行番号は採掘時点のもの。ズレていたら grep で構造を探し直すこと**（関数名・定数名は安定している）。

## ライブラリ（dcrpg.js）の使い方

作業ディレクトリにコピーして require する（単一ファイル・依存ゼロ）:

```js
const dc = require("./dcrpg.js");
const fs = require("fs"); // PNG出力例で使う
```

### DUNGEON — ダンジョン生成

```js
// BSP（部屋+通路）— クラシックなローグライク構造
const d = dc.genBSPDungeon({ w: 64, h: 32, seed: 42 });
// 洞窟（セルオートマトン）— 有機的な空洞。接続保証つき
const c = dc.genCaveDungeon({ w: 64, h: 32, seed: 7 });
// 検証: 全床が連結か（ゲーム組込み前の自動テストに使う）
dc.isFullyConnected(d.grid); // true
// 可視化
console.log(dc.gridToASCII(d.grid));
fs.writeFileSync("map.png", dc.renderGridPNG(d.grid, { scale: 8 }));
```

タイル: 0=壁, 1=床（部屋/洞窟）, 2=床（通路）。`rooms` 配列に cx,cy（中心）あり。

### LOOT — 戦利品

```js
// レアリティ抽選（ゲームの rarityChances と同じ累積方式）
dc.rollRarity({ Common: 70, Uncommon: 20, Rare: 4, Epic: 3, Legendary: 2, Heirloom: 1 }, rng);
// アフィックス抽選（ゲームの AFFIXES と同形 {key,label,min,max,w,pair?}）
dc.rollAffixes(AFFIXES, 3, rng); // 重複なし・値域ロール・pair自動展開
// ※一般化モデル: ゲームの special相互排他・hiChance上位帯・Heirloom倍率は再現しない。
//   pair はネスト返し（実装は pairKey/pairValue のflat）。厳密な分布は実装側で検証すること
// 分布検証 — 「Legendary は本当に1%か」を1万回で確認
dc.simulateTable(chances, 10000, seed).probs;
```

### COMBAT — 戦闘数学（帯検証の器具）

ゲームの思想: キャップで潰さず**生成時パラメータで帯に成り行き収める**（decisions.md）。
「収まっているか」の検証に使う:

```js
// 1撃分布: maxがHPの何%か — 帯（敵→P ~15%）の検証
const s = dc.simulateHits(atk, { variance: 0.1, critRate: 15, critDmg: 160, def: 80, K: 100 }, 5000, seed);
// s.mean / s.p95 / s.max / s.maxToMean
dc.expectedHit(atk, opts);      // 解析的期待値（瞬時・乱数なし）
dc.simulateDps(atk, { atkSpd: 0.8, ... }, 30, seed); // 30秒DPS・殲滅時間の見積もり
// ※atkSpd は「秒/撃」。ゲームの player.stats.atkSpd は「撃/秒」なので逆数変換が必要（1/stats.atkSpd）
dc.mitigate(raw, def, { pen: 30, model: "diminishing", K: 100 }); // 軽減計算
```

### GRID — 経路探索・範囲・視界

```js
dc.astar(grid, {x,y}, {x,y}, { diagonal: false }); // 経路配列 or null。斜め時は直交両隣が両方壁の時のみ角抜け禁止
dc.bfsRange(grid, {x,y}, 3);      // 範囲3の全マス（範囲攻撃・移動表示用）
dc.shadowcastFOV(grid, x, y, 8);  // Set("x,y") — 視界（レイキャスト式・半径~20まで実用）
dc.lineOfSight(grid, x1,y1,x2,y2); // 視線が通るか
```

### 設計原則（全API共通）

- **seed決定的**: 同じseedで同じ結果。テストに使える
- **fail-fast**: NaN seed・空配列・負のパラメータは即throw。静かに腐らない
- 検証は `examples/smoke-test.js`（42件）を参照 — 不変条件の書き方の見本でもある

## コードベースの流儀と落とし穴

### 戦闘タイマー衛生（最重要）

このゲームの戦闘は `setTimeout` 再帰チェーンで駆動する。**全てのコールバックは先頭で状態を再検証する**:

```js
const playerAttack = () => {
    if (!player.inCombat || enemyDead) { …return or 再スケジュール… }
    setTimeout(() => {
        if (player.inCombat) {      // ← コールバック内でも再検証
            playerAttack();
        }
    }, delay);
};
```

- 新しいタイマー・setTimeout連鎖を追加したら**死亡/一時停止/戦闘終了後に生き残らないか**必ず確認（品質ゲート a — 死亡→勝利変換のような不正遷移の温床）
- FX再生ですら `fx.isConnected` ガードで interval を止めている（classes.js）。この水準に合わせる
- 敵の stagger は `setTimeout(enemyAttack, staggerUntil - now)` で再スケジュールする方式。独自に別タイマーを生やさない

### 状態とデータの流儀

- `player`/`dungeon`/`enemy` は**グローバル `let` で再代入される**設計。参照をローカルに長期保持しない（古い参照を掴む）
- **enemy は単一オブジェクト再利用** — 敵ごとのインスタンスを作らない。生成は `enemy` への上書き
- セーブは `saveData()` 一括。個別に localStorage を触らない。**objectValidation 内で saveData を呼ばない**（persist引数の意味を参照）
- index.html の `<script>` ロード順 = 依存順。新ファイルは依存先より後に（script-order-guard フックが監視）

### バランスの思想（これに逆らうな）

- **ダメージ上限キャップ機構は使わない**（ユーザー明確に拒否）。パラメータ生成時に「成り行きで」帯に収める設計
- 帯: P→敵 ~8%(+0.5%/tier)、敵→P ~15%(+0.5%/tier)、敵クリ 40-60% = 大きい一撃枠。モンハン式「刻んで戦い時々大きい一撃」
- PEN・バフ・特殊アフィックスは**帯の突破手段として意図的に残す**
- 調整値は balance-editor.html → balance-override.js。balance.js 本体は無改造の正本
- コード側は `(typeof BAL !== "undefined" && BAL.xxx) || {}` + フォールバックパターン

### UI/表示の流儀

- 日本語UIが主。**新規テキストは i18n.js に日英両方**（i18n-guard フックが監視）
- モーダル: 開く時に探索停止、閉じる時に continueExploring()。innerHTML 再生成+空化パターン
- **レイアウトのガタつき不可**（バッジ出現/ボタン幅変化NG — visibility切替か固定幅）
- アイコンはフォントよりインラインSVG優先（装備系）。アビリティアイコンはPNG実績あり
- FX はスプライトシート+`mix-blend-mode: screen` — Effekseer 撤去済み、黒=透明の加算合成

### よく刺さるミス（lessons から）

- 自傷系（BLEEDER/Blood Tithe/volatile/反射）はヘイト非適用 — 「ヘイト100%なのに被弾」はバグでなく仕様のことがある
- guardian/stageBoss の階層判定は `guardFloor` 基準（off-by-one 修正の経緯あり）
- アイテム譲渡の検証は enum ホワイトリスト+英数識別子 — 新キーが弾かれないか確認
- UNC パスで `node --test tests/` は解釈に失敗することがある — テストファイルを直接指定する

## 検証ワークフロー

変更を加えたら:

1. `npm run test:smoke` / `test:bosses` / `test:phases`（該当するもの）
2. ライブラリ使用時は `node examples/smoke-test.js` で不変条件を確認
3. UI/体験系は design-critic、ロジック系は reviewer サブエージェント
4. 可能なら fx_test.html / ブラウザプレビューで実機確認
