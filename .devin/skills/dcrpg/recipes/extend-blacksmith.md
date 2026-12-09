# 鍛冶屋・装備強化レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。行番号は採掘時点 — ずれたら grep で構造を探すこと。

## いつ使うか

gold強化（鍛冶屋）の段階・コスト・対象ステータスを変更する時、新しい強化系システムを足す時。

## 構造（equipment.js 920行〜）

```js
// GOLD_ENHANCE_TIERS — 段階ごとのコストと強化率。BAL.smith.goldTiers で上書き可能
const GOLD_ENHANCE_TIERS = smithCfg().goldTiers || [
    { cost: 10000,  pct: 1 / 10 },
    { cost: 25000,  pct: 1 / 8 },
    { cost: 50000,  pct: 1 / 6 },
    { cost: 100000, pct: 1 / 4 },
    { cost: 500000, pct: 1 / 2 },
];
// goldEnhancePct(item) — item.goldTier までの pct を累積（全段階で 1/10+1/8+1/6+1/4+1/2 = +114.2%）
// ENHANCEABLE_STATS — 強化対象に選べるのは基本6種のみ: hp/atk/def/atkSpd/critRate/critDmg
// item.goldStats — 強化対象として選ばれたキーの配列
```

## 最重要の落とし穴（lessons.md 2026-12-05 の実バグ）

**強化値は `item.stats` を書き換えない**。集計時にだけ乗算される:

```js
// applyEquipmentStats（1010行〜）— 装備集計の中でだけ乗算
player.equippedStats[key] = (player.equippedStats[key] || 0) + v * wProf * (goldStats.has(key) ? goldMult : 1);
```

かつて「強化が詳細画面に反映されない」バグがあった — 表示側が item.stats を素で読んでいたため。**強化絡みの表示を触る時は `formatStatLine(stat, item)` の item 引数経路を使う**（132行〜: goldStats のキーだけ goldMult 済み+金色表示にしてくれる）。自分で集計ロジックを書かない。

## バリデーション（セーブ/インポート対応 — 1278行〜）

`goldStats` は「enhanceable かつ実際に item に存在するキー」だけが許可される。破損セーブ矯正の実例として、goldStats が非iterableだと `new Set` でクラッシュした過去がある（lessons.md）— **配列チェックを挟む流儀**に従う。

## 手順

1. **段階・コストの調整だけならコードを触らない** — `balance.js` の `smith.goldTiers` を編集するか、balance-editor.html で GUI 調整（差分は balance-override.js に出る。balance.js 本体は無改造の正本）
2. ENHANCEABLE_STATS に新キーを足す場合:
   - アフィックス系キー（penPct 等）を強化可能にすると帯突破手段が増幅する — **帯バランスの思想と照らして慎重に**（突破は意図的だが、増幅器を増やすと積み上げの報酬がインフレする）
   - 表示ラベル（STAT_LINE_LABEL）と PCT_STATS に登録済みか確認
3. 新しい強化「系統」を足す場合（例: クリスタル強化）:
   - gold 強化と同じ形にする: ティア表は BAL 外出し、item に tier と対象キー配列、集計時乗算、formatStatLine で表示
   - **item.stats を直接書き換える方式にしてはいけない**（セーブ互換とインポート検証が破綻する）
4. コスト curve の検証: ゴールドインフレとの関係。enemy の gold 報酬は ngPlus で +15%/cycle 伸びる — 後半のコストが意味を持つか

## ゲート確認項目

- [ ] 表示確認: 装備ツールチップ・詳細画面の両方で強化値が反映されているか（item引数なしの formatStatLine 呼び出しが残っていないか）
- [ ] `item.goldTier` が GOLD_ENHANCE_MAX を超えた時の挙動（slice は安全だが、購入UI側で止めるのが流儀か）
- [ ] セーブ互換: goldTier/goldStats は objectValidation・インポート検証の対象 — 新フィールドを足したら save-compat スキル
- [ ] pct の累積がインフレしすぎないか — 現行最大で +114.2%。新段階追加は累積インフレに注意
- [ ] 譲渡（transfer）で強化済みアイテムが不正検証を通るか — goldStats は英数識別子ホワイトリストの対象
