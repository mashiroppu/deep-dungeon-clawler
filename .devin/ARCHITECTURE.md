# アーキテクチャ概要

## 概要
ブラウザ完結型ローグライク・ダンジョンRPG(GPL-3.0)。ビルド不要・モジュールなし・グローバル `<script>` 直列ロード。GitHub Pages 公開。

## 構造
- エントリポイント: `index.html`(唯一のゲーム画面)。`dev/dev.html`=セーブ編集ツール、`dev/fx_test.html`=UI単体プレビュー、`dev/balance-editor.html`=バランス調整ツール(balance-override.jsを生成)。テストは`tests/`、開発ツールは`tools/`に集約
- 主要ファイル(assets/js/、ロード順=依存順):
  - `i18n.js` 日英辞書 `t()`/`setLang()`、`utility.js` 汎用関数、`elements.js` DOM要素const化
  - `music.js` Howler BGM/SFX、`player.js` プレイヤー状態・レベルアップ(`player`グローバル)
  - `equipment.js` 装備生成/アフィックス/セット/鍛冶屋、`classes.js` クラス・アビリティ30種・戦闘バフ
  - `combat.js` 戦闘ループ・勝敗判定`hpValidation()`、`dungeon.js` 探索イベント抽選(`dungeon`グローバル)
  - `enemy.js` 敵生成・難易度10ティア・ボスフェーズ(`enemy`グローバル)、`main.js` 起動/セーブ/キャラ作成
  - `achievements.js` 実績、`tips.js` ヒント、`ambience.js` 雰囲気IIFE
- `assets/`: css/(style/gridroom/ambience/dungeon.cssは未使用), bg/, bgm/, sfx/, effects/(アビリティ演出), sprites/(敵約50種), icon/abilities/(膨大)
- `tools/` Node製アセット生成(pngjs要npm i)、`svgdraw/` 独立SVGライブラリ、`test_*.js` Nodeスモークテスト

## データフロー
キャラ作成(allocationPopup: ステータス20pt+クラス+パッシブ+難易度) → enterDungeon → dungeonEvent(667ms毎抽選: 戦闘/宝箱/イベント) → engageBattle → showCombatInfo+startCombat → playerAttack/enemyAttack相互setTimeout → hpValidationで勝敗 → 報酬(playerExpGain/ゴールド/装備ドロップcreateEquipmentPrint) → 探索復帰。死亡で progressReset(wardedItemsのみ退避)。

## 規約・流儀
- 命名: camelCase関数、DOM要素は`〜Element`/`〜Btn`、定数UPPER_SNAKE。セクション区切りコメント多用
- 状態: `player`/`dungeon`/`enemy`は各ファイル先頭の`let`で宣言しグローバル共有(再代入あるのでlet必須)
- セーブ: localStorage(`playerData`/`dungeonData`/`enemyData`/`volumeData`/`settingsData`/`battleSpeed`/`gameLang`)。saveData()が一括保存、5秒毎+visibilitychangeでも保存。objectValidation()で旧セーブ互換
- DOM: innerHTMLテンプレートでモーダル/ログを再生成、onclick直書き混在
- エラーハンドリング: localStorage読込はtry/catch、セーブ破損時はデフォルト補完

## 注意点
- index.htmlのJSロード順が依存順。追加時は依存先より後に置く
- enemyは単一オブジェクト再利用設計(テストもsnapshot注意)
- テスト: `npm test` = tests/以下の全13スイート逐次実行(tests/run-tests.js経由。DOM stubでゲームスクリプトをevalする統合スモーク)。個別: `npm run test:bosses|test:smoke|test:hate` または `node tests/test_xxx.js`
- セーブ後方互換を非常に重視。player/dungeon/enemyのフィールド追加はobjectValidation/initialDungeonLoadにもデフォルト補完を入れる
- tools/のpngjsはpackage.json未記載(assets/css/dungeon.cssは2026-12-15削除済)

## swe-enhance (.devin/) 構成
- `mode` ファイルで ultra/power/cost/normal 切替。`hooks.v1.json` がフック定義
- フック: session-context(SessionStart注入: arch/lessons/handoff/decisions), env-watch(新規: .toolfail-*/.execfail-*のセッション横断失敗集計), lesson-watch(新規: lessons.mdタグ再発警告→UserPromptSubmit), quality-gate/skill-router/metrics, snapshot+auto-check(編集時)+i18n-guard(STRINGS日英両対応・未定義キー検出)+save-guard(セーブフィールド編集時のバリデーション確認リマインド・セッション1回/ファイル)+script-order-guard(index.htmlロード順・src存在チェック), exec-watch/tool-fail-watch/cost-watch/secret-guard(PostToolUse), stop-verify(Stop時テスト)
- `decisions.md`: ユーザー嗜好・プロジェクト決定事項(SessionStart注入)。`lessons.md`: 失敗教訓。`handoff.md`: 引き継ぎ
- `agents/`: reviewer/security-auditor/debugger等のサブエージェント定義、`skills/`: ship/health-check/bugfix等の汎用手順 + balance-check(バランス計測・パラメータレビュー)/save-compat(セーブ後方互換チェックリスト)のプロジェクト特化スキル
