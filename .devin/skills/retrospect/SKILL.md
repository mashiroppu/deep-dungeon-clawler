---
name: retrospect
description: Devin の利用ログ・失敗パターン・lessons.md を分析して改善点を報告する。「振り返り」「retrospect」「改善点を分析して」等で使う。
allowed-tools:
  - read
  - exec
  - grep
  - glob
---

Devin の動作ログと失敗記録を分析し、改善点を報告する。

## 分析対象

1. **`.devin/logs/events.jsonl`** — 全フックイベントのログ（metrics.js が記録）
2. **`.devin/lessons.md`** — 過去の失敗教訓（exec-watch が自動追記）
3. **`.devin/.execfail-*`** — 現在の連続失敗カウント（あれば）

## 分析手順

### 1. イベント集計

```bash
# イベント種別ごとの回数
node -e "const fs=require('fs');const lines=fs.readFileSync('.devin/logs/events.jsonl','utf8').trim().split('\n').map(JSON.parse);const c={};lines.forEach(l=>c[l.event]=(c[l.event]||0)+1);console.log(c)"

# ツール別の使用回数と失敗率
node -e "const fs=require('fs');const lines=fs.readFileSync('.devin/logs/events.jsonl','utf8').trim().split('\n').map(JSON.parse);const c={};lines.filter(l=>l.event==='PostToolUse'&&l.tool_name).forEach(l=>{c[l.tool_name]=c[l.tool_name]||{n:0,fail:0};c[l.tool_name].n++;if(l.success===false)c[l.tool_name].fail++});console.log(c)"
```

### 2. 失敗パターンの特定

- `success: false` が多いツール・コマンドを抽出
- `lessons.md` の内容を確認（何を繰り返し失敗しているか）
- exec-watch が警告したコマンドの傾向

### 3. 改善提案

分析結果をもとに、以下を提案:

- **permissions 調整**: 頻繁に承認待ちになるコマンド → `allow` に追加
- **command-guard 調整**: 誤ブロックされているコマンド → BLOCKED リストの見直し
- **AGENTS.md 追記**: 繰り返し失敗するパターンへの対策ルール
- **lessons.md の整理**: 古い・解決済みの教訓を削除
- **コスト削減**: 重いツールの偏り → 代替手段の提案（/cost-report の観点も併用）

### 4. 改善の反映（ユーザー承認後）

提案が承認されたら、以下の優先順位で設定に反映する:

1. **最優先: `.devin/hooks/shared-rules.js`** — 毎ターン注入されるので最も効く。配列に1行追加するだけ
2. **次点: `AGENTS.md`** — プロジェクトの常時ルールに追記
3. **必要に応じて**: `.devin/decisions.md`（ユーザー嗜好）、`lessons.md`（失敗教訓）、permissions、skill-router の keywords

反映後は「何をどこに書いたか」を報告する。

## レポート形式

```
## 利用統計
- 期間: <events.jsonl の最初と最後のタイムスタンプ>
- 総イベント数: N
- ツール別使用回数: ...
- 失敗率トップ: ...

## 失敗パターン
- <パターン1>: <回数>回、<原因の推測>

## 改善提案
1. <提案1> → <期待効果>
2. <提案2> → <期待効果>
```
