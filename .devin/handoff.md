# Handoff — 2026-12-08（クラウド専用セーブ+チート対策+受信通知: SHIP-WITH-NITS）

## 状態: 完了（レビュー2ラウンド: NEEDS-FIX→修正→SHIP-WITH-NITS）
3要件すべて実装・全テストpass・reviewer再検証済み。**残るユーザー作業は setup.sql のSupabase再実行のみ**。

## 要件A: localStorageセーブ廃止→クラウド完全移行
- `__gameSnapshot`(cloudsave.js)=メモリ内唯一のゲーム状態。`saveData()`はスナップショット書込み+dirty→8sデバウンス+60s間隔+pagehide keepalive
- localStorage残存: `_kc1`(難読化cloudSaveId)/`_kc2`(transfer secret)+設定類のみ。旧キーは自動移行
- hydrate関数化(player.js/dungeon.js)、boot非同期化(cloudLoad→hydrate→proceed)、失敗時リトライ画面のみ(#boot-screen新規)
- クラウドパネルは自動保存表示+最終同期+今すぐ同期ボタン
- dev.html: type="module"化+cloud pull/push(saveAllはasync)

## 要件B: チート対策
- サーバー: `validate_game_save`+`save_game`3引数(旧2-argをDROP→p_flagsデフォルトで全呼出を検証経路化)+差分cap(lvl+200/crystals+5000/kills+500、floorは正当ジャンプが大きいため除外)+`suspicion`カラム+`inbox_count`
- クライアント(anticheat.js): BAL深層凍結+devtoolsタイミングトラップ(45s・フラグのみ)+self-XSS警告
- 404フォールバック: 旧SQL環境でも動作継続(新SQL環境ではflagless呼出も既定値で3-arg解決=検証維持)

## 要件C: 装備受信通知
- inbox_countポーリング(起動時+3分)、未読>0でログインボーナス式モーダル(タイトル画面時のみ表示・ダンジョン/モーダル中は遅延)、譲渡ボタンにバッジ、プレイ中到着はログ+SE、受信タブ直開き

## レビューで潰した重大バグ(2ラウンド目)
- dev.html非async await構文エラー、setup.sql `//`コメント、2-arg save_game残存による検証迂回、floor差分cap(+10)による正当セーブ永久拒否、inbox通知経由の譲渡モーダル閉鎖で空メニューオーバーレイ=タイトルソフトロック、boot時saveDataがプレースホルダで戦闘中enemyDataを破壊(→enemy.name!=null条件+復帰時es.hp>0要求)、transferBootRetryデッドコード(→proceed内呼出に変更)

## 検証
- `npm test` 全7スイート exit 0(test_progression 60 assertions、Test8=secret移行+バッジ)
- reviewer: SHIP-WITH-NITS(ブロッカー6+重要5件すべて修正確認)
- 残NIT: 中間grant行デッドウェイト、saveData二重呼出(冪等)、通知遅延>2分で失効(バッジで補完)

## 未実施・リスク
- **setup.sql未実行ではサーバー検証なし**(最重要のユーザー作業)
- 実ブラウザ未確認。デバッガトラップはdevtools常開ユーザーに45s毎一時停止(ブロック無し)
- マルチタブ/デバイスはlast-writer-wins
