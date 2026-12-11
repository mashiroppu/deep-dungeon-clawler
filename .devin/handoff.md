# Handoff: warhorn強化拡張 + クリスタル経済固定 + チート画面（ユーザー承認済み仕様）

## 決定済み仕様
1. warhorn: HP+25%/回 上限300%(12回)、ATK/DEF +20%/回 上限200%(10回)。累積%方式（テーブル廃止）balance.js warhorn: pctPerPickHp:25, pctPerPickSd:20, capHp:300, capSd:200
2. モナーク: クリスタル33%で1個のみ（現行確定2+tier個をやめる）
3. クリスタル全入手1個固定。diffTierOfFloor加算廃止。アフィックス・難易度で変動しない。入手源: ログボ/モナーク/FORTUNE super/ボス(crystalDrop)
4. addCrystals(n)ヘルパー新設・cap 9999・objectValidationでロード時クランプ
5. 鍛冶屋スクロール位置維持（再描画前保存→後復元）
6. 譲渡コスト: 送信1,000,000 gold必須（不足deny・i18n日英）
7. メニューに「チートの実行」#cheat-btn → チート画面: +100クリスタルボタン(addCrystals経路)、装備JSONエクスポート(textarea/コピー)、装備JSONインポート(transfer.js既存検証ロジック再利用・test_itemimport 41件が担保)
8. チート画面はそのままメニュー常時表示（ユーザー判断）

## 既知の実装ポイント
- warhorn: enemy.js L70-82 WARHORN_MAX_PICKS/HP/SDテーブル・warhornPicks/warhornPct、dungeon.js L935 gain処理・L917表示
- モナーク: dungeon.js L1002 enemy.crystalDrop=true（boss/monarch生成箇所）
- クリスタル入手: combat.js L163-168 gems計算、他grantポイント要grep
- メニュー: main.js L348-411の内innerHTML+onclick群
- transfer.js: paste-import検証ロジック L205付近

## 検証: test拡張＋npm test全緑＋reviewer＋build。完了後commit+push
