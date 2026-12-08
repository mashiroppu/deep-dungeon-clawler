# 敵追加レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。

## いつ使うか

新しい敵種・ボスを追加する時。このゲームの敵は**名前テーブル+タイプ×条件の出現ホワイトリスト+パラメータ生成式**の組合せで、個別の敵クラスを書く場所はない。

## 触るファイル

| ファイル | 何をする |
|---|---|
| `assets/js/enemy.js` | `enemyNames`（297行〜）+ type×condition別ホワイトリスト（336行〜） |
| `assets/sprites/` | 敵スプライト画像（命名規則の確認必須） |
| `assets/js/balance.js` | 成長曲線を変えるなら `BAL.enemyGrowth` / `diffTiers` |
| `test_bosses.js` / `test_phases.js` | ボス関連なら計測・回帰テスト |

## 敵の構造

### 1. 名前テーブル（enemy.js 297行〜）

名前は**種族グループ+ボス+Monarch**の順に並ぶフラットな配列:

```js
const enemyNames = [
    'Goblin', 'Goblin Rogue', ...      // 雑魚は種族でグループ化
    'Zaart, Dominator Goblin', ...     // Bosses（ガーディアン=階層ボス）
    'Naizicher, Spider Dragon', ...    // Monarch（上位ボス）
];
```

### 2. 出現ホワイトリスト — type × condition（336行〜）※重要

出現プールは**ティアではなく** `switch (enemy.type)` の中で決まる。構造:

```js
switch (enemy.type) {
    case "Offensive":
        if (condition == "guardian") {
            selectedEnemies = enemyNames.filter(name => [
                'Zaart, Dominator Goblin', 'Banshee, Skeleton Lord', ...
            ].includes(name));
        } else if (condition == "sboss") {
            selectedEnemies = enemyNames.filter(name => ['Behemoth', ...].includes(name));
        } else {
            selectedEnemies = enemyNames.filter(name => ['Goblin Mage', ...].includes(name));
        }
```

- `enemy.type` は5種（Offensive/Defensive/Balanced/Quick/Lethal）からランダム（322行付近）
- `condition` は 通常/guardian/sboss
- **新しい敵を出すには「出させたい type × condition のホワイトリスト配列」に名前を追加する**。ティアのフィルタという概念は存在しない（`diffTierOfFloor` は名前プールではなく難易度・バーストキャップに使われる）
- 雑魚敵を全タイプで出したければ5つ全ての else 分岐に入れる必要がある（種族で出し分けたい場合は適切なtypeに）

### 3. パラメータ生成とバランスの現行思想（472行〜のコメントが正本）

- レベル: フロア連動（`_lvlPerFloor` × floor + base。BAL.enemyGrowth で調整）
- **旧 DEF/ATK hit-band solve（dynamic counter解決）は削除済み**。コメント明記: "raw stats decide combat, so player ATK/HP gear applies literally"
- 生成の最後に走るのは **`capEnemyBurst()`** — クリット率/クリダメ/再生など**バースト系の上限だけ**をクランプ（tier連動: `crit.rateBase ?? 15 + tier * ratePerTier`）
- つまり: 敵の強さは生成式の生パラメータがそのまま効く。**個別に過剰な値を書き込むと、そのままゲームに出る**。帯の管理はパラメータ設計+BAL調整で行う

### 4. ボスフェーズ（164行〜）

ガーディアン/Monarchは HP 閾値（sboss: [0.75, 0.5, 0.25]）でフェーズ遷移し、**固定テーブルの効果**を得る:

```js
sboss: [["atk_surge"], ["swift"], ["enrage"]]  // P1→P2でatk_surge、等
```

新ボスにフェーズ効果を持たせるなら個別パラメータではなくこのテーブル駆動に乗せる。`BOSS_PHASE_STAGGER` で遷移時のスタagger ms も管理。

## 手順

1. **役割を確認**: そのtype/帯に不足している体験は何か（速い/硬い/痛い）。コア体験の「刻んで戦い時々大きい一撃」に効くか
2. `enemyNames` の適切なグループに名前を追加
3. **出させたい type × condition のホワイトリストに追加**（忘れると存在しない敵になる）
4. スプライト: `assets/sprites/` にPNG追加。名前→画像の解決規約を `enemy.image` 周辺で確認して合わせる
5. ボスなら: フェーズ効果テーブルの確認・`test_phases.js` で閾値遷移を検証

## ゲート確認項目

- [ ] **生パラメータがそのまま効く**時代 — 強さの検証は生成式の出力値を test_bosses 等の計測で確認。感覚で書かない
- [ ] NG+/周回でハードコード上限を踏まないか（品質ゲート b）— 敵スケーリングは `dungeon.settings.enemyScaling` と ngPlus に乗る設計
- [ ] volatile 等の特殊mod（`enemy.mods`）を使うなら死亡時処理が hpValidation に計上済みか確認（**combat.js 110行付近**に実装済み: volatile爆発。enemy.jsの110行付近はmod定義なので混同注意）
- [ ] ボスの stageBoss/guardFloor 処理 — ティアクリア判定は guardFloor 基準（off-by-one の修正履歴あり。lessons.md 2026-12-04）
- [ ] `npm run test:bosses` でボス戦の計測値が帯内か

## 落とし穴

- **enemy は単一オブジェクト再利用設計**（ARCHITECTURE.md）— 敵ごとの個別インスタンスを作る発想でコードを書かない。生成は `enemy` グローバルへの上書き
- スプライト名と enemyNames の対応は規約ベース。画像が無い敵は broken image になる — 追加したら fx_test.html 等で実機確認
- **同じ敵を複数typeに出したい時は各typeのホワイトリストに列挙が必要**。片方だけだと「たまにしか出ない敵」になる
- フェーズ遷移の stagger は「敵の攻撃タイマー再スケジュール」と絡む（combat.js 250行付近）— タイマー衛生の流儀を参照
