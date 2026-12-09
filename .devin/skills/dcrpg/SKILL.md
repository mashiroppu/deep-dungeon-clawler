---
name: dcrpg
description: ダンジョンクローラーRPG開発のコーディング技術集。実機構ミラーハーネス（実コードをそのまま回す検証シミュレータ）+ ゲーム固有の実装レシピ12本（アビリティ/アフィックス/敵/装備/モーダル/セーブ/FX/サポーター/ボスフェーズ/鍛冶屋/NG+/譲渡）+ 決定的ライブラリ dcrpg.js（戦利品/戦闘数学）+ コードベースの流儀。「アビリティ追加」「アフィックス」「敵を増やす」「戦利品」「ドロップ率」「ダメージ計算」「バランス計算」「サポーター」「ボス」「フェーズ」「鍛冶屋」「NG+」「シミュレーション」「検証」等で使う。
allowed-tools:
  - exec
  - read
  - grep
  - glob
  - edit
  - write
---

# dcrpg — ダンジョンクローラーRPG開発技術

4つの層からなる:

1. **ミラーハーネス**（`sim/` — 最深の特化資産）— 実コードをそのまま回す検証シミュレータ
2. **recipes/** — deep-dungeon-clawler 固有の実装レシピ12本（実コードから採掘済み）
3. **dcrpg.js** — 決定的ライブラリ（戦利品/戦闘数学。ゲーム非依存の汎用計算用）
4. **流儀と落とし穴**（このファイル後半）— コードベースで正しく書くためのパターン集

## 最重要の思想: 再実装するな、実コードを回せ

dcrpg レビューで採掘ミス3件（敵出現構造/dynamic counter/attribute数）が見つかった教訓:
**再実装は必ず実態とズレる**。だから検証の主兵器はミラーハーネス — ゲームの実スクリプトを
eval し、乱数と時計だけを制御下に置いて本物の戦闘・戦利品を高速で回す。
ライブラリの再実装モデルは「ゲーム非依存のプロトタイピング」用途に限定せよ。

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
| サポーターを追加・調整 | `recipes/add-supporter.md` |
| ボスフェーズを設計 | `recipes/design-boss-phases.md` |
| 鍛冶屋・gold強化を変更 | `recipes/extend-blacksmith.md` |
| NG+・周回を変更 | `recipes/ngplus-cycles.md` |
| 譲渡検証・クラウドセーブ構造 | `recipes/transfer-cloudsave.md` |
| バランス検証・帯の実測 | **`sim/sim_combat.js` / `sim/sim_loot.js`** + `balance-check` スキル |

**レシピの行番号は採掘時点のもの。ズレていたら grep で構造を探し直すこと**（関数名・定数名は安定している）。

## ミラーハーネス（sim/）の使い方 — 最深の特化資産

deep リポジトリの `sim/` にある。実コードを index.html ロード順で eval し、
Math.random（mulberry32 seeded）と Date.now/タイマー（VirtualClock）だけを仮装する。
**30秒の仮想戦闘が ~63ms で回る**。seed を固定すれば完全に決定的。

```js
const { createGame, extractHits, hitBandStats, statCarrierItem } = require("./sim/simharness.js");

const game = createGame({
    seed: 42, floor: 45,
    player: {   // fixtureは部分的に上書きできる（bonusStatsゼロ埋め必須 — 下の落とし穴参照）
        baseStats: { hp: 5e5, atk: 5e4, def: 2e4, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 150, dodge: 5 },
        equipped: [statCarrierItem({ atkPct: 30 })],  // 装備効果は実形状アイテムで（下の落とし穴参照）
        supporterId: "guardian",
    },
});

// 実コードの戦闘を1戦回す（通常/ガーディアン/特殊ボス）
const r = game.runBattle({ condition: "guardian", abilities: "spam", maxMs: 240000 });
// r.outcome: "victory"|"defeat"|"timeout" / r.durationMs / r.events（hp差分イベント列）
// r.enemySnapshot: 生成された敵の実測値（name/type/lvl/stats/mods/phase）

// hpイベントからヒット分布を抽出 — 帯検証の核心
const hits = extractHits(r.events, "enemy");   // 敵が受けたヒット
const band = hitBandStats(hits, r.enemySnapshot.hpMax);
// band.mean / p50 / p95 / max — 1撃のhpMax比%

// 実 createEquipment をそのままN回（SPECIAL排他・Heirloom倍率すべて本物）
const items = game.rollLoot(1000);
game.close();  // グローバル仮装を元に戻す — 必ず呼ぶ
```

### 分析ドライバ（すぐ使える2本）

```bash
node sim/sim_combat.js --battles 8      # 帯検証マトリクス: floor×ビルド×条件で実測
node sim/sim_loot.js --rolls 5000       # 実パイプライン分布検証（rarity/affix/SPECIAL排他）
```

sim_combat.js のビルド定義は test_bosses.js の "reasonably geared" キャリブレーションと同じ
（early/mid/midhi/late/endgame）。シナリオはスクリプトをコピー改造して作る。

### ミラーの正直な制約（騙されないために）

- **同時に動かせるゲームは1つ**（グローバル環境を仮装するため）。close() してから次へ
- hpイベントは**タイマータスク単位の差分**。1タスク2ヒット（doubleStrike等）は合算される
- **最終撃はoverkill切り詰め**で実ダメージより小さく出る（hp0止まりのため）
- クリット判定はhp差分だけでは分からない — サイズ分布からの推定になる
- anticheat/cloudsave/transfer は除外（BAL freeze・debugger・ネットワークを避けるため）。
  main.js は含まれる（calculateStats/objectValidation/saveData/progressReset が本物）
- fixture の `bonusStats` は**全キー数値でゼロ埋め必須** — playerLoadStats が非null安全な
  .toFixed をする。空オブジェクトでクラッシュした実績あり

### ミラーの落とし穴（reviewer 指摘で修正済み — 再発禁止）

これらは全て「静かに嘘の数値が出る」系の罠。シナリオを自作する時は必ず確認:

1. **通常敵は `generateRandomEnemy()` 引数なしで呼ぶこと**。truthy な条件を渡すと
   elite抽選(12%)とcrystal抽選(4%)が消え、モッドが「常に2個」に歪む
   （実機の通常敵は90%でモッド無し）。runBattle の "combat" は内部で undefined に写像済み
2. **`equippedStats` を fixture に直書きしても消える**。playerLoadStats→applyEquipmentStats
   （startCombat 内で必ず実行）が全リセットして player.equipped から再構築する。
   装備効果は `statCarrierItem({...})` / `makeItem(type, entries)` で実形状アイテムに乗せる。
   非Weaponタイプなら熟練度倍率が掛からず指定値がそのまま合計になる。
   penPct: 40 等は実機構通り 30 にキャップされる — それが正しい
3. **`stats` 直書きも無意味**。calculateStats が baseStats+装備から stats を再計算する。
   ビルド指定は `baseStats` に書く（hp だけは stats.hp が初期値として残る — 満タン開始）
4. **durationMs は死亡時刻**（致死撃のタスク時刻）。タイムアウト時は経過時間。
   停滞検出はイベント枯渇ベース（8秒無hp変動）— キューは永続intervalのため絶対に空にならない
5. 検証は `node sim/verify_fixes.js` — 敵生成分布・装備適用・死亡時刻精度・決定性の8項目

## ライブラリ（dcrpg.js）の使い方 — 汎用計算用

```js
const dc = require("./dcrpg.js");

// LOOT — 分布シミュレーション（ゲーム非依存の簡易モデル）
dc.rollRarity(chances, rng);       // 累積方式（ゲームと同じ）
dc.rollAffixes(AFFIXES, 3, rng);   // 重複なし・pair展開 ※簡易モデル: special排他/Heirloom倍率は無し
dc.simulateTable(chances, 10000, seed);  // 「本当にその確率か」の検証

// COMBAT — 戦闘数学（帯検証の理論計算）
dc.simulateHits(atk, { variance: 0.1, critRate: 15, critDmg: 160, def: 80 }, 5000, seed);
dc.expectedHit(atk, opts);   // 解析的期待値
dc.simulateDps(atk, { atkSpd: 0.8, ... }, 30, seed);
// ※atkSpd は「秒/撃」。ゲームの stats.atkSpd は「撃/秒」→ 逆数変換（1/stats.atkSpd）
```

**グリッド系（BSP生成・A*・FOV）は `dcrpg-grid.js` に分離** — このゲームにはグリッドマップが
存在しない（探索=タイマー抽選・戦闘=オートバトル）。次作 miasmacitadel 用の将来資産。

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
- **時間は combatNow()（combat.js）経由** — 壁時計ではない。戦闘速度0で凍結する仮想戦闘時計。Date.now() を戦闘ロジックで直読みしない

### 状態とデータの流儀

- `player`/`dungeon`/`enemy` は**グローバル `let` で再代入される**設計。参照をローカルに長期保持しない（古い参照を掴む）
- **enemy は単一オブジェクト再利用** — 敵ごとのインスタンスを作らない。生成は `enemy` への上書き
- **ゲーム状態の家はクラウド**（cloudsave.js — `__gameSnapshot`）。localStorage は資格情報とデバイス設定のみ。セーブは `saveData()` 一括で個別に触らない。詳細は `recipes/transfer-cloudsave.md`
- index.html の `<script>` ロード順 = 依存順。新ファイルは依存先より後に（script-order-guard フックが監視）

### バランスの思想（これに逆らうな）

- **ダメージ上限キャップ機構は使わない**（ユーザー明確に拒否）。パラメータ生成時に「成り行きで」帯に収める設計
- 帯: P→敵 ~8%(+0.5%/tier)、敵→P ~15%(+0.5%/tier)、敵クリ 40-60% = 大きい一撃枠。モンハン式「刻んで戦い時々大きい一撃」
- PEN・バフ・特殊アフィックスは**帯の突破手段として意図的に残す**
- 調整値は balance-editor.html → balance-override.js。balance.js 本体は無改造の正本
- コード側は `(typeof BAL !== "undefined" && BAL.xxx) || {}` + フォールバックパターン
- **2026-12-09 初実測**（sim_combat・修正済みハーネス）: floor5 はほぼ帯通りだが、mid以降は
  敵→P被弾が帯の数十分の一（0.0〜0.4% vs 帯17〜24%）に崩壊し、P→敵はmid以降ワンショット頻発
  （endgame TTK 0.4秒）。帯との乖離はバグとは限らない（突破手段は意図的）— 解釈はユーザー判断。
  生データは sim/band-measurement.json、再現は `node sim/sim_combat.js --battles 12`

### UI/表示の流儀

- 日本語UIが主。**新規テキストは i18n.js に日英両方**（i18n-guard フックが監視）
- モーダル: 開く時に探索停止、閉じる時に continueExploring()。innerHTML 再生成+空化パターン
- **レイアウトのガタつき不可**（バッジ出現/ボタン幅変化NG — visibility切替か固定幅）
- アイコンはフォントよりインラインSVG優先（装備系）。アビリティアイコンはPNG実績あり
- FX はスプライトシート+`mix-blend-mode: screen` — Effekseer 撤去済み、黒=透明の加算合成

### よく刺さるミス（lessons から）

- 自傷系（BLEEDER/Blood Tithe/volatile/反射）はヘイト非適用 — 「ヘイト100%なのに被弾」はバグでなく仕様のことがある
- guardian/stageBoss の階層判定は `guardFloor` 基準（off-by-one 修正の経緯あり）
- hpTradeDmg+hpRegen は**1アフィックスのkey+pairバンドル** — flattenキーでSPECIAL排他違反を数えると誤検出する（affixes配列の主keyで数えよ）
- createEquipment の返り値（itemShow）に attribute/type/affixes は無い — 完全形は inventory の生JSON
- アイテム譲渡の検証は enum ホワイトリスト+英数識別子 — 新キーが弾かれないか確認
- UNC パスで `node --test tests/` は解釈に失敗することがある — テストファイルを直接指定する
- gold強化は item.stats を書き換えず**集計時のみ乗算** — 表示は formatStatLine(stat, item) のitem引数経路

## 検証ワークフロー

変更を加えたら:

1. `npm test`（test_phases + test_bosses + test_smoke — DOM stub eval統合スモーク）
2. **ミラーで実測**: 戦闘・バランス変更なら sim_combat.js、戦利品変更なら sim_loot.js
   — 変更前の計測を `--json` で保存して diff するのが最も強い
3. ライブラリ使用時は `node examples/smoke-test.js` / `smoke-grid.js`
4. UI/体験系は design-critic、ロジック系は reviewer サブエージェント
5. 可能なら fx_test.html / ブラウザプレビューで実機確認
