---
name: swe-toggle
description: dungeon-clawler-swe 設定群（AGENTS.md・hooks・agents・skills・permissions）のオン/オフと動作モード（power/cost/normal）を切り替える。ユーザーが「enhanceを切って/つけて」「設定をオフにして」「コストモードにして」「最強化モード」等と言った時に使う。
allowed-tools:
  - exec
---

プロジェクトルートで以下を実行する:

- 状態確認: `node dungeon-clawler-swe/toggle.js status`
- オフ: `node dungeon-clawler-swe/toggle.js off`
- オン: `node dungeon-clawler-swe/toggle.js on`
- モード切替: `node dungeon-clawler-swe/toggle.js mode power|cost|normal`

**モードの意味**:

| モード | 挙動 |
|---|---|
| `power` | 最強化。品質優先。コスト警告は緩い・注入量は多め・stop-verify は常にフルテスト |
| `cost` | 節約。コスト警告は厳しい・重いスキル（deep-research/health-check/ship）の自動発動を抑制・注入量は少なめ |
| `normal` | バランス（デフォルト） |

実行後、結果をユーザーに報告する。反映は次のセッションからであること、オフにすると AGENTS.md のルール・全フック・カスタムエージェント・スキル（このスキルを除く）・権限設定が無効になることを伝える。

このスキル自身はオフ状態でも使える（オフにしても swe-toggle は残る設計）。
