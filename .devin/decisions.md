# decisions.md — ユーザーの嗜好・プロジェクトの決定事項

> SessionStart で自動注入される。1行1決定。`- YYYY-MM-DD [カテゴリ] 内容` 形式。
> コード変更時の判断基準・UIトーン・命名規則・避けるべきことを記録する。

- 2026-12-04 [UI] 日本語UIが主。新規テキストは i18n.js に日英両方追加すること
- 2026-12-04 [UI] アイコンはフォントアイコンよりインラインSVG優先(eq_icons.js の EQ_ICON_SVG / statIcon)。ユーザー支給SVGをそのまま使う
- 2026-12-04 [UI] モーダルを開く時は探索を止め(exploring=false or paused)、閉じる時は continueExploring() で再開するのがこのプロジェクトの流儀
- 2026-12-04 [UI] レイアウトがガタつく変更(バッジ出現/消失・ボタン幅変化)は不可。visibility切替か固定幅で対処する
- 2026-12-04 [命名] Flail=フレイル、Mace=メイス(日本語で区別)。技名は英語のまま表示
- 2026-12-04 [設計] applyEquipPreset は「フルビルド復元」が仕様(プリセット外装備は外れる)。変更しない
- 2026-12-04 [運用] pushはユーザーの明示的な指示がある時のみ。コミットは指示されたタイミングで
- 2026-12-04 [バランス] v1.2.1: ダメージ上限キャップ機構は使わない(ユーザー明確に拒否)。applyDynamicCountersの生成時ステータス解決で「成り行きで」帯に収める設計。帯: P→敵~8%(+0.5%/tier)、敵→P~15%(+0.5%/tier)、敵クリ~40-60%を大きい一撃枠。モンハン式「刻んで戦い時々大きい一撃」が目標体験
- 2026-12-04 [バランス] PEN・バフ・特殊アフィックスは帯の「突破手段」として意図的に残す(超火力は積み上げの報酬)。アビリティのCD・硬直・高速連打は現状維持、サポーターアビリティは速めに調整済み
- 2026-12-05 [設計] ユーザーの教訓: 好きな要素をAI任せで積み増すのは悪手。実装前に「コア体験に効くか」を自問し、設計の背骨(目標体験)を先に言語化してから機能を追加する。dungeon-crawler-odはプロトタイプとして完了、次作はmiasmacitadel
- 2026-12-05 [バランス] 調整シート導入: assets/js/balance.js の BALANCE オブジェクトに調整値を集約し、ユーザーが直接書き換える運用。コードは globalThis.BAL 経由+フォールバックで参照
- balance調整はGUIツール balance-editor.html を使い、差分は assets/js/balance-override.js に出力する。balance.js 本体は初期値+コメントの正本として無改造を保つ
- 2026-12-05 [設計] Effekseer完全撤去(ユーザー指示): efk.js/assets/effects/efk/削除。FXはスプライトシート(ABILITY_FX sheet:)のみ。assets/effects/png_sprite+sprites(846MB)は未参照生素材だがユーザー判断で保持
- 2026-12-06 プレイヤーヘイト導入: player.hate(base1/cap2=200%)。アビリティごとhate値(全30列挙)、affix hateGain(通常)/hateDmg(特殊=狙われ率で与ダメ上昇)。プレイヤーchipはバー無し値表示のみ(ユーザー指定)、サポーターはバー+share%維持。
- 2026-12-06 ヘイト仕様をユーザー指示で全面改訂: 値上限撤廃、両側のhate値が成長しshare=hate/合計で常時100%正規化。プレイヤー初期0・Guardian20/Cleric5・攻撃毎に両側上昇(supporter hatePerAtk)。アビリティhate帯=低1-2/中3-5/高6-9。hateGainは特殊affix化(重複不可)。プレイヤーchip=自身share%表示。
- 2026-12-07 [設計] 命中/回避モデルを一方通行化: 敵にdodge/accステータス廃止(味方攻撃は常時命中)。回避はプレイヤー陣営のみの防御ステータス(サポーターも保持)。プレイヤーacc廃止・レベルアップからdodge/acc選択肢撤去・回避アフィックス2-6%。
- 2026-12-07 [設計] アイテム譲渡=Supabase拡張(players/transfers表+RLS+秘密鍵RPC)。カラフルボックスPHP案は不採用。エクスポート/インポート(文字列セーブ共有)はチート対策で廃止し、代わりにオートクラウドセーブ(10分毎+タブクローズ時)を導入
- 2026-12-07 [セキュリティ] saves表がanon keyで全件列挙可能だった重大な穴を発見。RLS+save_game/load_game RPC化で列挙を封殺(UUID=能力モデル維持)。譲渡secretはplayerData内=クラウドセーブに含まれるためこの対策が必須だった
- 2026-12-07 [セキュリティ] 受信アイテム検証の方針: rarity/type/attributeはenumホワイトリスト、stat/affixキーは英数識別子のみ、文字列は<>"除去。チート対策の限界(クライアント改変は防げない)はユーザー承認済み
- 2026-12-07 [運用] deep-dungeon-clawler が本流リポジトリ。旧 dungeon-crawler-rpg-od は過去のもの(譲渡実装を誤って旧へpushした経緯あり→cherry-pickでdeepに移植済)。今後の作業・pushはすべて deep 基準
- 2026-12-08 [security] 転送アイテムにサーバー側形状+値域検証(send_item/item_shape_ok)。Pagesはdist難読化buildをActions配信に切替(renameGlobals=true、inline onclick撤去済)。コンソール改ざんは原理的に残るため、守備対象は『他者への影響』に限定
- 2026-12-08 [バランス] ユーザー指示でapplyDynamicCountersのDEF解決・HP縮退・ATK解決を全撤廃(現capEnemyBurst=敵crit/regenクランプのみ残存)。生ステータス勝負に転換—ワンパン可・HP装備有効。帯設計(decisions 12-04)はこの判断で上書き
- 2026-12-08 [設計] ログインボーナスは毎日50クリスタル、7連続ちょうど到達時のみ+100(7日目計150)。継続14日目では追加なし、欠かすとstreak=1。装備C.DMGは基礎/affixとも1行5-25%に固定
- 2026-12-08 [設計] playerData不在(破損ドロップ等)の時はdungeonDataをhydrateしない: 新キャラは孤児ダンジョン進行を継がず完全新規開始。旧来のshell上書きによる偶然のリセット挙動を意図的仕様として維持したもの
- 2026-12-08 [資産] dungeon-clawler-swe（旧swe-enhance）がこのリポジトリに移設された。skills配備は `node dungeon-clawler-swe/toggle.js install`。dcrpgスキル（レシピ7本+ライブラリ）とfxdrawが利用可能
- 2026-12-08 [設計] 鍛冶屋強化(クリスタルLv↑)でC.DMGは伸ばさない: rescaleItemStatsはcritDmgをratio乗算せず帯内クランプのみ(5-25固定の生成仕様に整合)。帯域外レガシー値・非数値は初回強化で正規化。破損セーブの非オブジェクト装備はitemAt/rankableItems両方で拒否
- 2026-12-08 [設計] ルーム進行はキルノルマ制: 部屋毎に3〜5体(30/50/20%、BAL.dungeonEvents.killReq)撃破で扉が出る。ボス部屋(roomLimit)はノルマ免除(ユーザー判断)、未達中も他イベントは発生。ガーディアン(フロア境界ボス、bossKind==="guardian")撃破は次フロアroom1にカウントしない(ユーザー判断)。weights全0設定時は自動開放でソフトロック回避
- 2026-12-08 [設計] セーブ完全クラウド化: localStorageは資格情報(_kc1=cloudSaveId/_kc2=transfer secret、難読化)+設定類のみ、ゲーム状態は__gameSnapshotメモリ内+クラウドpush(8sデバウンス/60s間隔/pagehide)。オフライン=起動リトライ画面(ユーザー判断)。チート対策はサーバー側検証(validate_game_save+差分cap)+secret分離+devtoolsトラップ+BAL凍結。完全防止は不可能とユーザーに明示済み。装備受信は起動モーダル+バッジ+ログ(inbox_count RPC・3分ポーリング)
- 2026-12-08 [運用] git初期化してGitHub(mashiroppu/deep-dungeon-clawler)へpush。方式=init→fetch→reset --soft origin/main(履歴の子コミット化・force-push不使用)。コミット名義はGitHubアカウント(mashiroppu/ID付きnoreply)を採用。dungeon-clawler-sweは独立repoのため.gitignore除外。リモート限定ファイル(item-editor.html/svgdraw)は復元して保持
- 2026-12-08 [UI] ログボ=7日スタンプカード化(ユーザー要望「面白みがない」)。streak>streakDaysはカード完走状態で日次報酬行に切替(嘘のギフト表示を避ける)。インベントリ: 売却ボタンを選択モード連動に統合(選択売却ボタン廃止)、ラベルは固定幅span(sell-sel-info min-width:7.5rem)でリフロー防止、選択ボタンは静ラベル+`.on`金枠、モード中はレア度select無効化。「最強装備」→ja最強/en Best(ユーザー選択)。タグは日本語・全角含むと8文字上限(ASCIIは9、tagCharLimit)。絞り込みselectはmargin:0 0.1remで0.2rem縮小
- 2026-12-08 チート対策はrepo非公開化でなくサーバー側検証: setup.sqlにvalidate_game_save+RPC連投制限(_throttle_ok/caps 10件-分)を追加。内部関数はpublic,anon,authenticatedからrevoke必須(Supabase default privilegesがEXECUTE自動付与)
