---
name: project-map
description: コードベースを解析して .devin/ARCHITECTURE.md を生成・更新する。「構成を把握して」「アーキテクチャをまとめて」「project-map」等で使う。SessionStart フックがこのファイルを自動注入する。
allowed-tools:
  - run_subagent
  - read_subagent
  - read
  - write
  - edit
  - exec
---

プロジェクトのアーキテクチャを解析し、`.devin/ARCHITECTURE.md` に記録する。

## 手順

1. **deep-search サブエージェントを使う**（`run_subagent` で profile: subagent_explore または deep-search）
   - 依頼内容: 「このプロジェクトの構造を網羅的に調査して。エントリポイント、主要モジュール、データの流れ、外部依存、命名規則、設定ファイル、テスト方法を報告して」
2. 結果をもとに `.devin/ARCHITECTURE.md` を作成（既存があれば差分更新）

## ARCHITECTURE.md の構成（60行以内を目安 — SessionStart で先頭60行だけ注入される）

```markdown
# アーキテクチャ概要

## 概要
（1-2文で何のプロジェクトか）

## 構造
- エントリポイント: <file>
- 主要ディレクトリ: <dir> = <役割>
- 主要ファイル: <file> = <役割>

## データフロー
（入力→処理→出力の流れを簡潔に）

## 規約・流儀
- 命名: ...
- エラーハンドリング: ...
- テスト方法: <コマンド>

## 注意点
（壊しやすい箇所・暗黙の前提）
```

## ポイント

- **簡潔に**: SessionStart で毎回注入されるので長すぎるとコンテキストを圧迫する。詳細は各ファイルへのリンクで
- **事実のみ**: 推測で書かない。deep-search の結果に基づく
- **更新は手動 or 定期的に**: コードが大きく変わったら再実行
