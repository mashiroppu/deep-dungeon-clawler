# 装備タイプ・レアリティ体系の変更レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。個別装備はデータでなく生成式で作られる — 「装備を追加する」= 生成パラメータ体系に手を入れること。

## いつ使うか

装備タイプ（武器/防具カテゴリ）の追加、レアリティ体系の変更、アフィックス個数・ステータスロールの調整をする時。

## 生成パイプラインの構造（equipment.js）

```
createEquipmentPrint()
  ├─ attribute 決定 — 3種のみ: Damage(40%) / Defense(累積85%) / Arcane(残り)
  │    （BAL 上書き可。216-220行付近）
  │    └─ type 決定（attribute連動。例: Arcane → MagicStone）
  ├─ rarity 抽選（累積確率: Common 0.7 → Heirloom 0.01）
  ├─ stat ロール: loopCount 回（Common 2 〜 Heirloom 8）、
  │    stat プールから選択 — physicalStats/damageyStats/speedyStats/
  │    defenseStats/dmgDefStats/arcaneStats（285行付近）。
  │    ※これらは attribute ではなく「typeに応じたロール用プール」
  ├─ affix 付与: AFFIX_COUNT[rarity] 個（Rare 1 〜 Heirloom 4）
  └─ スケーリング: gearScaling() — dungeon.settings.enemyScaling 連動
```

**注意**: attribute は3種だけ。physicalStats 等は attribute 名に似ているが別物（attribute/category 決定後のステータスロール用プール）— 混同しやすいので注意。

## 主要な調整ポイント

| 調整したいこと | 場所 |
|---|---|
| レアリティ出現率 | `rarityChances`（257行〜）。**BAL.loot.rarity で上書き可能 — 本体を直書きしない** |
| レアリティ別ステータスロール回数 | `_rollDefaults` / `BAL.loot.statRolls` |
| アフィックス個数 | `AFFIX_COUNT`（126行）/ `BAL.gearStats().affixCount` |
| 装備タイプ追加 | attribute→type マッピング（240行付近）+ `CLASS_WEAPONS`（12行）+ アイコン |
| Heirloom の affix 倍率 | `heirloomAffixMult`（178行、default 1.5） |

## 手順（装備タイプ追加の例）

1. **attribute のどれに属するか**決める — このゲームの装備分類の最上位は attribute
2. type マッピングに追加 + category バリエーション（例: MagicStone は Mana/Void/Ember Stone の3category）
3. `CLASS_WEAPONS` — クラス習熟武器なら追加（isProficientWeapon に効く）
4. `enforceEquipRules`（24行〜）— スロット排他ルールに影響がないか確認
5. アイコン: equipment_icons.js の EQ_ICON_SVG 流儀（インラインSVG優先 — decisions.md）
6. 表示確認: 装備ツールチップ・詳細画面・鍛冶屋

## バランス調整の流儀（重要）

- **balance.js 本体は無改造の正本**。調整は balance_editor.html → `balance_override.js` に出力（decisions.md の運用）
- コードは `BAL.xxx` 参照+フォールバック（`(typeof BAL !== "undefined" && BAL.xxx) || {}` パターン）— 新しい調整パラメータを作る時もこのパターンで
- rarity 累積確率の落とし穴対策済み: 合計が1未満でも null にならないフォールバックあり（265-266行）。**この種の防御は新しい抽選でも真似ること**

## ゲート確認項目

- [ ] PEN は1装備あたり5%キャップ（182-183行付近コメント）— レアリティ倍率をいじる時にこの制約を壊さないか
- [ ] gearScaling は敵スケーリング連動 — NG+/高層での成長を潰す変更になっていないか（品質ゲート b）
- [ ] レアリティ確率の合計: 部分上書きで合計がおかしくなってもフォールバックが効くか
- [ ] サルベージ/プリセット/鍛冶屋など**装備を扱う全サブシステム**での表示確認（equipSlotOf/preset は uid 参照 — 複製になっていないか）
- [ ] `test_itemimport` / `test_progression` の回帰なし

## 落とし穴

- **stat プールの重複エントリは重み付け**（`["atk","atk","vamp",...]` — atk が2倍出やすい）。新ステータスを足す時は重み意識
- affix と stats は別系統: stats はロール回数制、affix はレアリティ個数制。混同しない
- type を増やすと装備スロット判定（equipSlotOf）に波及 — 武器系/防具系のどちらに分類されるか確認
- Heirloom は生成だけでなく譲渡・クラウドセーブでも特別扱いの可能性 — transfer.js の検証ホワイトリストを確認
