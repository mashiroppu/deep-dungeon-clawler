# HANDOFF — エコーアフィックス + UIマイクロアニメ26箇所（実装フェーズ）

> **完了**: エコー + アニメ26箇所とも実装・レビュー・検証済み。`npm test` 全件パス、echo実コード検証 1000 hits / 29.9%、reviewer最終判定 ship-it。残りは実ゲーム上の最終目視と、混在している先行セキュリティ/SQL作業との分離コミット判断のみ。
> このファイルの以下の記述は実装開始時の手順メモとして残している。最新状態はこの行を優先。

## ユーザー承認済みの設計決定（decisions.mdにも記録済み）

1. **エコー体系**: シグネチャ排他（SPECIAL_AFFIX_KEYS登録 → 装備中全体で1個まで、最大30%）
2. **エコー挙動**: ダメージインスタンスのみ複製。バフ/DoT付与は1回のまま。バリアンス・クリティ独立ロール、**エコーのエコー連鎖なし**
3. **進め方**: アニメ26箇所+エコーを一括実装 → まとめて検証+design-critic批評

## 未コミットの先行作業（このリポジトリの working tree に残っている）

- セキュリティ修正 G1/G2/G3（permission-gate.js, supabase/setup.sql, hooks.test.js）— **完結済み・報告済み**。コミットはまだ。詳細は前回報告と `.devin/decisions.md` 参照
- スタンプカードずれ修正（style.css .lb-mark）— 完結済み
- これらを巻き込んでコミットしないよう注意（session-commit 時は分離検討）

## Part 2 実装詳細: エコー — ✅実装完了・テスト全件パス済み（残: ミラーハーネス実測とreviewerレビューのみ）

### 変更ファイルと内容

**assets/js/equipment.js**:
- `AFFIXES` 配列（45行〜）に追加: `{ key: "echo", label: "ECHO", min: 10, max: 30, w: 0.35 }` — special/signature の並びに置く
- `SPECIAL_AFFIX_KEYS`（133行）に `"echo"` 追加
- `STAT_LINE_LABEL`（135行）に `echo: "ECHO"` 追加
- `PCT_STATS`（136行）に `"echo"` 追加

**assets/js/combat.js**:
- 通常攻撃は `playerAttack`（259行〜）経路、アビリティは発動側を要grep（`executeAbility`/`useAbility`系）
- プレイヤー→敵のダメージインスタンス着弾点を特定し、着弾処理の直後に:
  - `const echoPct = (player.equippedStats && player.equippedStats.echo) || 0;`
  - 発動判定はダメージインスタンスごと・echo由来のヒットでは再判定しない（フラグ引数かdepth管理で連鎖防止）
  - 成功時: 約0.15s後に同一ソースのダメージを再計算（バリアンス/クリティ独立 = 計算関数を再実行する形が理想。元ヒット値のコピーではない）
  - タイマー衛生: setTimeoutコールバック先頭で `player.inCombat` と敵生存を再検証（dcrpg流儀）。戦闘時計は combatNow() 系
  - 戦闘ログ: 「エコー!」相当の行を i18n 経由で追加 + 第2ダメージ数値ポップ
  - 品質ゲートc: ダメージ統計・ログ計上を確認

**assets/js/i18n.js**: エコーのログ行・ツールチップ説明文を日英両方

### エコー検証

- `npm test` 全件
- **ミラーハーネス実測**（dcrpgスキル sim/ 使用）: `statCarrierItem` 相当でecho付きアイテムをfixtureに乗せ（echoはequippedStatsに集まるか要確認 — statCarrierItemの生成経路でaffixが乗るか）、seed固定で戦闘を回し発動率が値通りか、echo無しで回帰がないか
  - 注意: simのhpイベントはタイマータスク単位の差分で1タスク2ヒットは合算される（echo検証ではヒット数分布に注意）
- 装備生成で echo が出ること: `node sim/sim_loot.js` か直接 createEquipment を回す

## Part 1 実装詳細: マイクロアニメ26箇所

### 原則（cssスキルから・必読: .devin/skills/css/references/animation.md）

- **transform/opacity のみ**。width/height/margin絶対禁止
- 初フレーム最大強度・0.1-0.2s応答・シェイクは1-3px/0.2-0.4s
- ガタつき禁止（幅変化・バッジ出現でレイアウトを動かさない。visibility切替か固定幅）
- 色は tokens.md のパレットのみ（金×黒）。transitionは通常状態側に書く
- 常時ループアニメは最小限（呼吸グロー程度）にとどめイベント発火中心 — うるさいゲームにしない

### 26箇所のリスト（承認済み）

**戦闘**: ①アビリティ発動flash+pulse ②クールダウンsweep ③敵HPバー遅延ゴースト ④自HPバー被弾赤flash+微shake ⑤クリ数値拡大+shake強化 ⑥回復数値の緑ポップ ⑦敵攻撃前の予兆動作 ⑧通常攻撃ヒット時の敵スプライトnudge
**探索**: ⑨フロア踏破flash遷移 ⑩ルーム進行pop ⑪戦利品トーストslide-in ⑫gold/expカウンターロール ⑬探索ボタン呼吸グロー
**拠点**: ⑭拠点ボタンhover金光sweep ⑮モーダル開閉scale+fade強化 ⑯鍛冶成功の火花flash ⑰通貨表示の増減ポップ ⑱タブ切替スライドインジケータ
**アイテム**: ⑲レア以上rarityグローパルス ⑳装備交換スロットpop ㉑売却goldフェード ㉒新規バッジshimmer ㉓行ホバー浮き上がり
**細部**: ㉔スタンプ押印「バンッ」アニメ ㉕レベルアップ放射flash ㉖全ボタン押下translateY(1px)統一

### 実装アプローチ

- CSS側に keyframes/クラスを用意し、JS側はクラス付け替えのみ（inline style禁止 — 流儀）
- 既存資産を先に読む: style.css の hitflash/shake/dmg-numbers/lowhp-pulse、ambience.css の modal-in。**既存を強化できる所は新規を足さない**
- 変更は主に style.css。JSは発火フックのみ（combat.js/main.js/equipment.js/dungeon.js）
- 検証: playground撮影（cssスキル手順: `node serve.js 8324` + `node shot.js`）とCDP実機ハーネス（前セッション同様 port 8901 + Temp/cdp-*.js パターン）で overflow リグレッション無しを確認
- 仕上げに design-critic 批評（必須）+ reviewer

## 検証全体

1. `npm test`（boot/progression/bosses/smoke 全件）
2. ミラーハーネスでエコー実測
3. CDP実機ハーネスでアニメ視覚確認（--virtual-time-budget で途中状態撮影可）
4. design-critic + reviewer サブエージェント
5. git diff 自己レビュー後に報告

## コンテキスト注意

前セッションはコンテキスト枯渇で引き継いだ。26箇所は大きいので、実装は群ごとにまとめて編集→都度テストのリズムで。CSSは1ファイルに集約して編集回数を減らす。
