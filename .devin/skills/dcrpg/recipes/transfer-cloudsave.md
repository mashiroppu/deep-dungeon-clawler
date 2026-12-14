# アイテム譲渡・クラウドセーブレシピ

> 対象コードベース: deep-dungeon-clawler（本流）。行番号は採掘時点 — ずれたら grep で構造を探すこと。
> **オフラインでは検証できない**（Supabase 必須）。このレシピはドキュメント中心 — ミラーハーネスもネットワークをスタブする。

## いつ使うか

譲渡アイテムの検証ルール・クラウドセーブの保存構造に変更が及ぶ時（新装備フィールド追加・新statキー追加・セーブ構造変更）。**直接触らなくても影響が及ぶことに注意** — アフィックス追加ですら検証対象。

## アーキテクチャ（2026-12-07 決定事項 — 最重要）

```
cloud_save.js — ゲーム状態の唯一の家はクラウド（Supabase）
  __gameSnapshot: { playerData, dungeonData, enemyData } の JSON文字列を保持
  localStorage は資格情報（save UUID + transfer secret）とデバイス設定のみ
  saveData() (main.js) がスナップショットに書き、dirty マーク → デバウンス push
  saves テーブルは RLS 完全ロック — save_game/load_game RPC 経由のみ（UUID = 能力モデル）
  サーバー側 validate_game_save + delta caps で不正データ拒否

transfer.js — アイテム譲渡（players/transfers テーブル + 秘密鍵 RPC）
  秘密鍵は playerData 内 = クラウドセーブに含まれる → クラウドのRLS対策が必須だった経緯
  受信: normalizeImportedItem で再構築（server は信頼しない — 中継点にすぎない）
```

## 受信アイテム検証の構造（equipment.js normalizeImportedItem 1238行〜）

**新しい装備フィールド・statキーを追加した時、ここを更新しないと譲渡で静かに落ちる**:

1. **enum ホワイトリスト**: IMPORT_RARITIES / IMPORT_TYPES / IMPORT_ATTRIBUTES（1234-1236行）— 新レアリティ/タイプ追加時は登録
2. **statキー**: `IMPORT_KEY_RE`（英数識別子のみ）+ `IMPORT_DANGER_KEYS` ブラックリスト — **未知キーは弾かれるのではなく注入扱い**。通常の英数キーは自動で通るが、`__proto__` 系や特殊文字は死ぬ
3. **文字列**: `<>"` 除去・60字カット（XSS対策 — innerHTML に生描画されるため）
4. **数値フィールドのコピー対象**: lvl/tier/value/nameColor/iconColor/goldTier/lvUps/lvBase — **新しい数値フィールドを装備に追加したらこのリストに無いと譲渡で落ちる**
5. `goldStats` は別途「enhanceable かつ実在キー」検証（1278行〜）

## クラウドセーブ構造を変更する時

- **フィールド追加は基本的に安全**（JSON.stringify 全体保存のため）。落とし穴は hydration 側: hydratePlayer/hydrateDungeon は壊れた JSON を捨てて新規に倒す — 古いセーブに新フィールドが無い時の**デフォルト補完を hydrate 側か objectValidation に入れる**（save-compat スキル参照）
- サーバー側 validate_game_save がある（supabase/setup.sql）— セーブ構造の変更は**サーバー側検証も更新しないと push が拒否される**。delta caps（短時間にありえない成長量）にも注意
- anti_cheat.js は payload に suspect フラグを乗せるだけ — クライアント改変は防げない前提（ユーザー承認済み）

## 手順（装備に新フィールドを追加する例）

1. save-compat スキルのチェックリストを先に回す（player/dungeon/enemy/items 全部に波及する）
2. normalizeImportedItem の該当リストに追加（数値/文字列/専用検証のどれか判断）
3. サーバー側 validate_game_save（supabase/setup.sql）も確認 — クライアントだけ通っても push で死ぬ
4. テスト: test_itemimport.js が検証ロジックの既存テスト — 新フィールドのケースを足す
5. 実機確認は Supabase 必要 — **オフライン検証は test_itemimport の単体レベルまで**。本番確認はユーザーに依頼する

## ゲート確認項目

- [ ] 新キーは英数識別子か（IMPORT_KEY_RE に通る命名か — camelCase は通る。記号・日本語は不可）
- [ ] innerHTML に描画される新文字列フィールドは `<>"` 除去経路を通っているか
- [ ] objectValidation / hydrate のデフォルト補完は入れたか（新旧セーブ両方でクラッシュしないか）
- [ ] サーバー側検証の更新が必要か — 必要ならその旨をユーザーに明示（Supabase ダッシュボード作業）
- [ ] 秘密鍵・UUID をログ出力・コミットしていないか（能力モデル = 知っている人は全権限）
