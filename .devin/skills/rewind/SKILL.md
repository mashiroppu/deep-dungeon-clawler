---
name: rewind
description: ファイル編集前のスナップショットから復元する。「元に戻して」「巻き戻して」「rewind」等で使う。PreToolUse フックが編集前に自動バックアップを取っている。
allowed-tools:
  - exec
  - read
---

`.devin/snapshots/` に保存された編集前バックアップからファイルを復元する。

## 手順

### 1. スナップショット一覧を表示

```bash
node .devin/hooks/snapshot.js list
```

出力例:
```
[0] 2026/12/1 10:30 session=abc12345 files=3
    src/main.js
    src/utils.js
[1] 2026/12/1 09:15 session=def67890 files=1
    README.md
```

### 2. ユーザーに確認

- 一覧をユーザーに見せて、どのスナップショットを戻すか確認する
- 「全部戻す」のか「特定ファイルだけ」なのかも確認

### 3. 復元

```bash
node .devin/hooks/snapshot.js restore <index>
```

復元後、変更があったファイルを報告する。

## 注意

- スナップショットは**編集前の状態**。復元するとそれ以降の編集が全て失われる
- 復元前に現在のファイルもバックアップすることを推奨（`snapshot.js` は今の状態を `.devin/snapshots/` に保存しないので、必要なら手動でコピー）
- スナップショットは SessionEnd で7日後に自動削除される
