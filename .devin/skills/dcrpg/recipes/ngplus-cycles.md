# NG+・周回システムレシピ

> 対象コードベース: deep-dungeon-clawler（本流）。行番号は採掘時点 — ずれたら grep で構造を探すこと。

## いつ使うか

NG+（ニューゲームプラス）周回のスケーリング・解放条件を変更する時、周回絡みのバグを調べる時、上限キャップ系の数値を触る時。

## 構造

```
発火点: combat.js hpValidation — 階層ボス(stageBoss)撃破時（205行〜）
  条件: tier が最終(DIFFICULTY_TIERS.length - 1) かつ floor === floorLimit かつ replayFloor 無し
  効果: player.ngPlus += 1、dungeon.progress.floorLimit += bossEvery(10)
スケーリング: enemy.js（640行〜）
  enemy stat: × (1 + 0.3 × ngPlus)    — BAL.enemyRank.ngPlus.stat。適用対象は hpMax/atk/def のみ（atkSpd/critRate/vamp/critDmg は対象外 — enemy.js:649-652）
  reward:     × (1 + 0.15 × ngPlus)   — BAL.enemyRank.ngPlus.reward
```

## 最重要の設計判断（品質ゲート b — 上限値ハードコードの罠）

**floorLimit は成長する**。かつて固定キャップ（200等）でクランプするロジックが周回分を潰す問題があった:

```
dungeon.js 342行付近のコメント: "ngPlus>0 with a saved 200 is a legit grown cap"
— 検証ロジックが「200以上はおかしい」と矯正してはいけない。
  ngPlus>0 なら大きな floorLimit は正当な成長キャップ
```

**新しいバリデーション・クランプを書く時の鉄則**: 上限値をハードコードしたら、それが ngPlus の成長分を潰さないか必ず確認する。「通常ありえない値」は「周回後には普通にありえる値」。

## 周回の体験設計（流儀）

- NG+ は「クリア後の無限成長コンテンツ」。敵は +30%/cycle で **線形に** 強くなる（ngPlus=3 で ×1.9。指数的ではない — 乗算でなく加算累積）
- プレイヤー側の対抗手段は装備インフレ（item lvl にキャップなし — equipment.js の lvl スケーリングは floor 比例で天井なし）
- つまり **敵の線形成長 vs 装備の厳選成長** のレースが設計。バランスを変える時はこのレース構造を意識する

## 検証

- ミラーハーネスで周回状態を再現できる: `createGame({ player: { ngPlus: 3 }, floor })` — 敵statが ×1.9 になるか、rewardが ×1.45 になるかを実測
- test_smoke.js に floorLimit のクランプ境界テストあり（「floor not yet advanced / ngPlus>0 marks it as a grown cap — must NOT snap」）— キャップ絡みを触ったら `npm run test:smoke` 必須

## ゲート確認項目

- [ ] **新しい上限値・クランプを入れていないか** — 入れるなら ngPlus 成長分を考慮した式か（品質ゲート b）
- [ ] stageBoss 判定: `guardFloor % bossEvery === 0` — bossEvery を変更すると NG+ 発火間隔も変わる（floorLimit += bossEvery）
- [ ] リプレイ（replayFloor）中は NG+ が発火しない — 意図的な設計。周回稼ぎの無限ループ防止
- [ ] clearedTiers: NG+ した tier は `dungeon.clearedTiers[tier] = true` — 難易度解放判定はフラグ前に行う必要がある（combat.js の unlocksNew コメント参照。順序依存の罠）
