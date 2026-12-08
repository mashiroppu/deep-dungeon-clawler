---
name: save-compat
description: セーブデータの後方互換チェック。player/dungeon/enemy/items のフィールド追加・変更・削除時に、objectValidation/initialDungeonLoad/戦闘復帰バリデーションへの反映を確認する。「セーブいじる」「フィールド追加」「セーブ壊れた」等で使う。
allowed-tools:
  - exec
  - read
  - grep
  - glob
  - edit
---

このプロジェクトはセーブ後方互換を非常に重視する(ARCHITECTURE.md規約)。
フィールドを1つ追加するだけでも旧セーブが読めなくなる/NaN伝播する事故が起きる。

## セーブ構造の場所

| データ | 保存キー | 生成/初期値 | 読み込み時バリデーション |
|---|---|---|---|
| プレイヤー | `playerData` | player.js の player 初期化 | main.js `objectValidation()` |
| ダンジョン | `dungeonData` | dungeon.js の dungeon 初期化 | dungeon.js `initialDungeonLoad()` |
| 戦闘中敵 | `enemyData` | enemy.js | main.js `enterDungeon()` 内の復元ブロック |
| 音量/言語等 | `volumeData`/`gameLang`/`settingsData` | music.js/i18n.js | 各ファイル読込時try/catch |

## 手順

### 1. 変更するフィールドの所在を確認

- `git diff` または対象コードから、追加/変更/削除されるフィールドを列挙する
- それがセーブ対象(player/dungeon/enemy/items/装備/インベントリ配列)かを判定する

### 2. バリデーション側への反映

フィールドを触ったら必ず対応箇所を確認・更新する:

- **playerData フィールド** → `main.js objectValidation()` にデフォルト補完(`?? default` や `Number.isFinite` チェック)を追加
- **dungeonData フィールド** → `dungeon.js initialDungeonLoad()` の numOr/clamp 群に追加。`roomLimit<=0` 等のソフトロック値は必ず下限クランプ
- **enemyData フィールド** → `main.js enterDungeon()` の戦闘復帰バリデーション(image.name文字列・hp/hpMax有限・rewards有限)を確認
- **アイテム/装備フィールド** → inventory/equipped配列を通じてセーブされる。equipment.js の生成側と equipmentInfo 表示側の両方を確認
- **サーバー側(クラウドセーブ)** → `supabase/setup.sql` の `validate_game_save` は playerData のキーを許可リストで検査する。player に新フィールドを追加したら許可リストにも追加し、Supabase で setup.sql を再実行する(漏れると全セーブが `bad_save` で拒否される)

### 3. エッジケースの確認

- 旧セーブ(フィールド自体が無い)→ undefined でも落ちないか
- 壊れた値(文字列・NaN・null・配列でない)→ クラッシュやNaN伝播しないか
- `null <= 0` が true になるJSの罠に注意(数値比較前に `Number.isFinite` でガード)

### 4. 検証

- `npm test`(test_smoke.js がcorruptセーブ系をカバー)
- 可能なら localStorage に手で壊れた値を入れてブラウザでロード確認

## よくある事故パターン(lessons.md/監査実績)

- フィールド追加したが objectValidation にデフォルトがなく undefined のまま → クラッシュ
- `dungeonData` が非オブジェクト("null"等)でパース成功 → フィールドアクセスでクラッシュ
- 戻り値の `hpPercent` 等の導出フィールドをセーブに含め忘れ → 復元時に再計算が必要
