# セーブ項目追加レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。**セーブ後方互換はこのプロジェクトの最優先事項の一つ**。`save-compat` スキルも併用すること。

## いつ使うか

player/dungeon/enemy に新しい永続フィールドを追加する時。1フィールドでも旧セーブ破損・NaN伝播の事故が起きうる。

## セーブ構造の地図

| データ | localStorageキー | 初期値の場所 | 読込バリデーション |
|---|---|---|---|
| プレイヤー | `playerData` | player.js の player 初期化 | main.js `objectValidation()`（1331行〜） |
| ダンジョン | `dungeonData` | dungeon.js の dungeon 初期化 | dungeon.js `initialDungeonLoad()` |
| 敵 | `enemyData` | enemy.js（saveData が毎回保存。意味のある復元対象になるのは戦闘中セーブのみ） | main.js 697行付近の読込 |

保存は `saveData()`（main.js 726行〜）が一括。5秒毎+visibilitychange+戦闘中の一部タイミング。

## 手順（フィールド追加の完全形）

例: player に `newCounter` を追加する場合

1. **初期値を定義**: player.js の初期化オブジェクトに `newCounter: 0`
2. **objectValidation にデフォルト補完**（main.js 1331行〜）:

```js
// 既存パターンそのまま:
if (player.newCounter == undefined) {
    player.newCounter = 0;
}
// 数値ならより堅いパターン:
player.newCounter = Number(player.newCounter) || 0;
```

   オブジェクトなら **部分欠損も考える**（既存の bonusStats パターン — キーごとに `Number.isFinite` チェックで NaN 伝播を防ぐ）
3. **dungeon/enemy のフィールドなら** `initialDungeonLoad()` 側にも同様の補完
4. **戦闘中ロード**: 戦闘中のセーブ復帰バリデーション経路がある（enemyData 関係）— 戦闘状態に絡むフィールドなら確認
5. クラウドセーブ連携: `playerData` 全体が保存されるので新フィールドは自動的に含まれる。**ただし譲渡secret等の秘匿は意図を持って扱う**（2026-12-07 のセキュリティ経緯）

## objectValidation の重要パターン（実コードから）

```js
// nullish デフォルト（基本形）
if (player.skills == undefined) player.skills = [];

// 数値の NaN 対策（Number()||0 パターン）
player.levelCapUpgrades = Number(player.levelCapUpgrades) || 0;

// オブジェクトの部分欠損対策（旧セーブの NaN 伝播を防ぐ実例）
for (const k of ["hp", "atk", ...]) {
    if (!Number.isFinite(player.bonusStats[k])) player.bonusStats[k] = 0;
}
```

`persist` 引数: `objectValidation(persist = true)` — 戦闘tick中の検証では saveData を抑制する仕組み（2026-12-04 監査の修正）。**validation 内で saveData を呼ばない**こと。

## ゲート確認項目

- [ ] 旧セーブ（フィールドなし）で読み込んでも NaN にならないか — **実際にテスト**: dev.html か console でフィールドを消した JSON を読む
- [ ] `undefined` だけでなく **型違い**（文字列・null・配列混入）でも落ちないか — インポート装備の教訓（transfer.js ホワイトリスト検証の経緯）
- [ ] NG+/周回でリセットされるべきか引き継がれるべきか — progressReset（死亡時）の対象確認
- [ ] test_smoke.js の corrupt セーブ矯正テストが通るか。フィールド追加ならテスト側にも反映
- [ ] デフォルト値がゲームバランスに影響しないか（0=無効なのか、初期値があるべきか）

## 落とし穴

- **「保存は自動」に甘えてバリデーションを忘れる**のが最大の事故パターン。書き込みは自動でも、読み込みの補完は手動
- `== undefined` では null/undefined 両方拾えるが、`NaN` は拾えない — 数値は `Number.isFinite` 系で
- objectValidation はロード時以外（戦闘中の定期検証）にも呼ばれる — **副作用のある補完を書かない**（冪等に）
- 配列フィールドは参照共有に注意: デフォルト `[]` を全ロードで使い回さない（毎回新しい配列を入れる）
