---
name: session-commit
description: セッション終了前に変更を自動コミットする。git が使える環境で、作業単位をまとめてコミット＆メッセージ生成まで行う。「コミットして」「session-commit」「区切りでコミット」等で使う。git が無い環境では何もせず報告する。
allowed-tools:
  - exec
  - read
---

セッションの区切りで変更をコミットする。git が無い環境ではスキップして報告するだけ。

## 手順

1. **git の有無を確認**
   - `git rev-parse --is-inside-work-tree` が失敗したら「git が使えない環境です」と報告して終了

2. **変更の把握**
   - `git status --short` と `git diff --stat`（untracked 含む）で変更規模を確認
   - `.devin/` の一時ファイル（`.dirty-*` `.execfail-*` `.cost-*` `logs/` `snapshots/`）はコミット対象外。`.gitignore` に `.devin/logs/` `.devin/snapshots/` `.devin/.*-*` を入れるか、`git add` 時に除外する

3. **コミットメッセージの生成**
   - `commit-message` スキルの手順に従うか、diff の内容から「なぜ」を重視した簡潔なメッセージを作る
   - 例: `feat: add X`, `fix: Y が Z の時に壊れる問題を修正`

4. **コミット実行**
   - 対象ファイルを明示的に `git add`（`git add -A` は .devin の生成物を拾うので避ける）
   - `git commit -m "<message>"`
   - ユーザーが push を明示していない限り push はしない

5. **報告**: コミットハッシュ・メッセージ・含めたファイル数を伝える

## 注意

- 未完成・検証未了の変更はコミットしない（stop-verify の検証が通っているか確認）
- シークレットを含むファイル（.env 等）は絶対に add しない
- コンフリクト・pre-commit hook の失敗時は無理に通さず、状況を報告する
