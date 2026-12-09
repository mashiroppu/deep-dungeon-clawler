# アフィックス追加レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。

## いつ使うか

装備に付く新しい効果（アフィックス）を追加する時。`AFFIXES` 配列への1行追加+効果の実装が本体。

## 触るファイル

| ファイル | 何をする |
|---|---|
| `assets/js/equipment.js` | `AFFIXES` 配列に追加（45行〜） |
| 効果を**使う**場所 | combat.js / player.js 等 — キーを読んで効果を適用する側 |
| `assets/js/balance.js` | 調整値を外出しするなら `BAL.affixRanges` |
| `assets/js/i18n.js` | 表示名の日本語対応（該当する場合） |

## AFFIXES エントリの構造（equipment.js 45行〜）

```js
{ key: "atkPct", label: "ATK", min: 4, max: 10, w: 3 },
```

- `key` — 内部キー。**装備集計時に `player.equippedStats[key]` に集まる**（これが効果適用側との接点）
- `label` — 表示用短縮名（5文字以内のパターン）
- `min`/`max` — 値域。生成時にこの範囲でロール
- `w` — 出現重み。**パターン: 通常ステータス 1-3、特殊proc/シグネチャ 0.35**
- `pair`（任意）— ペアで付く副次効果: `pair: { key, label, min, max }`（hpTradeDmg+hpRegen が実例）
- `hidden`（任意）— 表示しない隠し効果（secretAtk実例。HIDDEN_STAT_KEYS にも追加）
- `valueWeights`（任意）— 値ごとの重み付け抽選テーブル（slow実例: `[18,22,16,14,12,10,6,2]` = 値1〜8の確率%）。指定時は一様ロールとhiChanceをバイパスし、index i = 値(min+i) を `pickWeightedIndex` で抽選。Heirloom倍率は乗る。テーブル長は `max-min+1` と一致させること（ずれると値が静かにシフトする）。BAL override ループもコピー対応済み

## 3つのカテゴリと重みの流儀

1. **通常アフィックス**（w 1-3）: atkPct/hpPct/defPct 等の素直なステータス。装備間で加算スタックし、**使用箇所でキャップ**される（例: normAtkPct は合計24%キャップ）
2. **特殊proc**（w 0.35）: burst/fullHpDmg/attackInvuln 等の条件付き発動。「nerfed: lower weight + smaller values」とコメントにある通り出現率も値も抑えめが流儀
3. **シグネチャ**（w 0.35）: opener/siphon/warded75 等のユニーク機構

**重要な思想（decisions.md）**: PEN・バフ・特殊アフィックスは帯バランスの**突破手段として意図的に残す**。超火力は積み上げの報酬。弱いからといって安易にbuffしない・強いからといってキャップで潰さない

## 手順

1. **効果が既存キーで表現できないか先に確認** — 新キーは集計経路・表示・バリデーション全部に波及する
2. `AFFIXES` に追加。カテゴリに合った w を選ぶ（迷ったら 0.35 — 強い効果ほど低く）
3. **special/signature なら登録3点セット**（忘れると複数ロール・複数装備されて壊れる）:
   - `SPECIAL_AFFIX_KEYS`（equipment.js 125行）— 1装備内で相互排他+装備中アイテム全体で一意になる仕組み。**proc/シグネチャ系は必ず登録**
   - `STAT_LINE_LABEL`（127行）— 表示ラベル。未登録だと自動変換の変な名前で出る
   - `PCT_STATS`（128行）— %表示対象なら登録。未登録だと素の数値で表示される
4. **効果の適用側を実装**: `player.equippedStats.xxx` を読む場所を作る。例:
   - ダメージ系 → combat.js のダメージ計算経路
   - リソース系 → player.js のステータス集計
   - トリガー系（on-hit/on-kill）→ combat.js のイベントポイント
5. `BAL.affixRanges.<key>` で min/max/w を上書き可能にする仕組みは既存（93-106行のループが自動適用、hiChance/hiMin/hiMax の上位帯ロールにも対応）— 新キーも自動で対象になる
6. 表示確認: 装備ツールチップに正しく出るか（label・%・小数桁）

## ゲート確認項目

- [ ] **合計値のキャップは使用箇所にあるか** — 強力な効果が装備スロット数分スタックして破綻しないか（capは AFFIXES 側ではなく**使う側**で掛けるのがこのコードベースの流儀）
- [ ] NaN伝播: 旧セーブ/インポート装備にキーがなくても `(player.equippedStats.xxx) || 0` パターンで落ちないか
- [ ] 新しいダメージ/回復経路なら**統計・ログ計上**を確認（品質ゲート c）
- [ ] pair付きなら主効果と副次効果のバランスが釣り合うか（hpTradeDmgは副作用つき強化の実例）
- [ ] アイテム譲渡のバリデーション（transfer.js）でキーが弾かれないか — 英数識別子のみのホワイトリスト仕様
- [ ] `npm test` で test_progression/test_itemimport 等の回帰なし

## 落とし穴

- **キー追加だけでは効果が発動しない** — AFFIXES は生成と表示の定義であって、効果本体は適用側。片方だけコミットすると「表示は出るが効かない」バグになる
- min/max の値域設計: 強力procを通常値域で出すと1装備で完成してしまう。シグネチャは w=0.35 + 控えめ値域のダブルで抑制するのが既存パターン
- `hidden: true` は HIDDEN_STAT_KEYS（equipment.js 108行）への追加も必要 — 片方だけだと隠しきれない
- 小数値（0.05〜0.2 等）のキーは表示フォーマットで%変換されるか確認（nFormatter/表示側の扱い）
