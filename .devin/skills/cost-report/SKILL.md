---
name: cost-report
description: Devin のツール使用ログから「重い処理」を集計し、トークン消費の無駄遣いを炙り出す。「コストレポート」「cost-report」「無駄遣い」「トークン消費を分析して」等で使う。
allowed-tools:
  - read
  - exec
  - grep
  - glob
---

`.devin/logs/events.jsonl`（metrics.js が全イベントを記録）を分析し、コストのかかる操作の偏りを可視化する。

## 分析手順

### 1. ツール別呼出回数（全期間）

```bash
node -e "const fs=require('fs');const ls=fs.readFileSync('.devin/logs/events.jsonl','utf8').trim().split('\n').map(JSON.parse);const c={};ls.filter(l=>l.tool_name).forEach(l=>c[l.tool_name]=(c[l.tool_name]||0)+1);console.log(Object.entries(c).sort((a,b)=>b[1]-a[1]))"
```

### 2. 重いツールの内訳

トークン消費が大きい順に注目するツール:

| ツール | なぜ重いか |
|---|---|
| `run_subagent` | サブエージェント1回 = 独立した推論ループ。deep-search/health-check/ship で多発しやすい |
| `web_search` / `webfetch` | 検索結果・ページ全文がそのままコンテキストに入る。deep-research で連発しやすい |
| `read`（大きいファイル） | 巨大ファイルの読み込みは一発でトークンを食う |
| `exec` | 出力が長いコマンド（テスト全量・ビルドログ等）は出力が全部コンテキストに入る |

```bash
# run_subagent の呼出回数と日別分布
node -e "const fs=require('fs');const ls=fs.readFileSync('.devin/logs/events.jsonl','utf8').trim().split('\n').map(JSON.parse);const sub=ls.filter(l=>l.tool_name==='run_subagent');const byDay={};sub.forEach(l=>{const d=(l.ts||'').slice(0,10);byDay[d]=(byDay[d]||0)+1});console.log('total:',sub.length);console.log(byDay)"
```

### 3. 無駄遣いの検出パターン

- **同じファイルの繰り返し read**: 同一パスへの read が3回以上 → 最初に読み切れていない/記憶に頼りすぎ
- **失敗後のリトライ連発**: `success:false` が続くコマンド → lessons.md に記録済みか確認
- **exec の出力過多**: `npm test` 全量や `git log` 無制限など、絞り込み可能なコマンドの連発
- **サブエージェントの使いすぎ**: ちょっとした調査に run_subagent を呼んでいる → 本体で grep/read すれば済むことが多い
- **webfetch の連続**: 検索→fetch→fetch…と深追いしていないか

### 4. 改善提案

分析結果から具体的に提案:

- 頻繁な重いツール → 「この操作は◯◯で代替できる」（例: 全テスト→対象テストのみ、deep-research→web_search1回）
- skills/AGENTS.md の見直し: 重いスキルが不要に発動していないか
- `agent.verbosity` や compaction 設定の調整提案
- permissions の allow 拡充で「確認のための再実行」を減らす

## レポート形式

```
## コスト統計（期間: <最初〜最後のts>）
- 総ツール呼出: N
- 重いツール TOP3: run_subagent X回 / webfetch Y回 / ...
- セッション別の偏り: ...

## 無駄遣い候補
- <パターン>: <根拠（回数・コマンド例）> → <改善案>

## 推奨アクション
1. <優先度順の提案>
```

**注意**: events.jsonl はプロジェクトローカル（`.devin/logs/`）。セッションをまたぐと蓄積されるので、定期的に `/cost-report` で確認すると良い。
