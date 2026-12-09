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
- 2026-12-09 [資産] dcrpg をゲーム特化に深化（ユーザー指示「もっとダンジョンクローラー特化に」・全部門選択）。核心: **実機構ミラーハーネス** sim/simharness.js — 実コードをevalし乱数(mulberry32)+時間(VirtualClock)だけ仮装。30秒の仮想戦闘が63ms・完全決定的。再実装ズレの教訓から「再実装するな実コードを回せ」が検証の第一原則に
- 2026-12-09 [資産] sim/sim_combat.js（帯検証: floor×test_bossesビルド×条件で実測）+ sim/sim_loot.js（実createEquipment分布検証）。計測の罠: hpTradeDmg+hpRegenは1アフィックスのpairバンドル（flattenキーでSPECIAL排他を数えると誤検出）、itemShowにattribute/type/affixesは無くinventory生JSONが完全形、overkill切り詰めで最終撃は小さく出る
- 2026-12-09 [資産] dcrpg.js からグリッド部門（BSP/A*/FOV）を dcrpg-grid.js に分離 — このゲームにグリッドマップは存在しないため miasmacitadel 用将来資産として独立管理。レシピ5本追加（supporter/ボスフェーズ/鍛冶屋/NG+/譲渡+クラウド）で12本体制
- 2026-12-09 [構造] ゲームは cloud ファーストに進化済み: 状態の唯一の家は __gameSnapshot（cloudsave.js）、localStorage は資格情報+デバイス設定のみ。player は null 開始 → hydratePlayer が復元。ARCHITECTURE.md の localStorage 記述は陳腐化している
- 2026-12-09 [検証] ミラーハーネスのreviewer修正: B1 通常敵は generateRandomEnemy() 引数なしが正（truthy条件でelite/crystal抽選が死にモッド常時2個に歪む）/ B2 equippedStats直書きは applyEquipmentStats が全消去するため実形状アイテム必須（statCarrierItem追加）/ M1 durationMs を致死撃タスク時刻に / M2 停滞検出をイベント枯渇(8s)ベースに（永続intervalでキューは絶対空にならない）。sim/verify_fixes.js 8項目で再発防止
- 2026-12-09 [計測] 帯検証マトリクス修正版実測（sim/band-measurement.json）: floor5はほぼ帯通り（P13.6%/E7.0% vs 帯8/15%）だが mid以降は敵→P被弾が帯の数十分の一に崩壊（0.0-0.4% vs 17-24%）、P→敵はmid以降ワンショット頻発・endgame TTK 0.4s。105 guardianのみ長期戦(22.7s/勝率83%)だがスポンジ型で危険度は低い。test_bossesキャリブレーションビルド・アビリティ不使用・サポーター無しの条件
- 2026-12-09 [資産] css スキル（ユーザー指示「cssのプロにしたい」・両方スコープ/知識+検証基盤/本体無改造を選択）: references6本 + ゲーム実測tokens + headless Edge 目視検証playground。検証手法の確立が核心: serve.js がゲーム実CSS/実フォントを配信し shot.js がPNG撮影 → read で自分が目視確認できる自給ループ。CSS知識は「スニペットで動作確認できたものだけ載せる」原則（dcrpg採掘ミスの教訓）
- 2026-12-09 [UI] スマホ版解禁(ユーザー指示): PCゲート(UA判定+width media)撤去。マルチデバイスは同一アカウント共用・クラウドセーブ競合対策なし(最後の保存が勝つ仕様を許容)

## 2026-12-09 セキュリティスキャン修正（G1/G2/G3）の実装方針

### 経緯
ユーザーの親Devinセッションが4件のスキャン指摘を3つの子セッションに分散依頼していたが、本セッションで「これやれ」と直接指示を受け実装。実装後に子セッションの成果ブランチ（origin/devin/1796768301-permission-gate-strict, origin/devin/1796768515-new-id-throttle-capacity）が存在することが判明。G3（差分チェックバイパス封じ）は子セッション側に成果なし。

### 決定: 本セッション実装版を採用し、子ブランチはマージしない
- G1: 本セッション版は完全一致固定コマンドのみ承認。子版(b4d973d)は文字種ホワイトリスト+引数付き許可で、`-de\lete`バックスラッシュ抜けや`rg --pre`まで考慮されており設計は良いが、承認面が広い。FIXED完全一致のみの方が原理的にバイパス不可能（引数解釈を考える必要がない）で、監査可能性が高い
- G2: 子版(775c925)はplayerData内部キーallowlistを持つが「player フィールド追加=全セーブ拒否」の保守罠があり（自分のコメントでも認めている）、セキュリティ上の実益は薄い（値は数値検証済み・サイズキャップ済み・サーバー側で解釈されない）。本セッション版はトップレベルキーallowlist+キー別サイズキャップで同等のストレージ防御を保守コスト無しで実現
- G3: 子セッション未着手のため本セッション版のみ存在
- 本セッション版はembedded postgres実機で19項目の振る舞い検証済み（子版は未検証）

### トレードオフ（ユーザー判断余地）
- playerData内部キーallowlistが欲しければ775c925ブランチから該当ブロックを移植可能（ただしsave-compatスキルにフィールド追加時のSQL更新手順の明記が必要）

## 2026-12-09 エコーアフィックス + UIマイクロアニメ設計決定（ユーザー承認済み）
- エコー: シグネチャ排他（装備中全体で1個まで、最大30%）。キー `echo`、値域10-30%、重み0.35
- エコー挙動: ダメージインスタンスのみ複製（バフ/DoT付与は1回のまま）。バリアンス・クリティ独立ロール、連鎖なし
- アニメ26箇所+エコーは一括実装→まとめて検証・design-critic批評の進め方で承認済み

## 2026-12-09 SVGアイコンの形状言語（game-icons.net 4180点を分析・ユーザー指示「よーく見て覚えて」）

参照: `assets/icon/icon-svg/transparent/1x1/`（game-icons.net 作者別コレクション。lorc/delapouite/sbed/carl-olsen等）

### ユーザー指摘
「凝って作ろうとして形がAIっぽくなっている」— fxdraw の Vector 指針（多段描画・グラデ・ハイライト・グロー・「数KBなら詳細不足を疑う」）がアイコン生成に悪い方向に効いていた。あれはエンブレム/イラスト向けで、**ゲームアイコンではアンチパターン**。

### game-icons.net の形状言語（アイコン生成時は必ずこれに従う）
1. **単一フラットfill**（白 or currentColor）。グラデーション・ストローク・ハイライト層・陰影・グローは一切なし。多段描画禁止
2. **viewBox 0 0 512 512**、ほぼ単一 `<path>`（複数形状はサブパス合成）
3. **情報はシルエット+ネガティブスペースだけ**で運ぶ。目は巨大な円形の穴、刃の樋は細い抜き、炎の舌は隙間で分節。内部の陰影でごまかさない
4. **16pxで読める大胆な誇張比例**。細線・小ディテール禁止。ディテールは「大きく少なく」
5. **キャンバスを大胆に使う**: 対角線構図（broadsword は角→角）、輪郭はエッジ近くまで bleed。中央に小さく置いて余白を残すな
6. **1アイコン=1オブジェクト/1ジェスチャー**。背景・額縁・シーンは描かない（盾形それ自体がオブジェクトなら可）
7. **手描きの有機的歪み or lorc系の削り出し直線**。共通するのは「自信のある大きな形」。幾何学的に完璧な円弧・均等な曲線の連続はCAD臭い/AI臭い
8. **サイズ 0.8-4KB**。詳細の予算は内部陰影でなく**輪郭そのものの複雑さ**に使う（slime 2.9KB は滴・垂れの輪郭変化が情報量の主体）
- 2026-12-09 [資産] アイコン形状言語の深掘り完了（「もっと学習」指示）: 4180点全計測+160点コンタクトシート目視。核心法則= ①複雑さは塊の内部でなく塊の数で出す ②輪郭に意味を持たせ16px生存テスト ③ネガティブスペース3種(hole/gap/carve)使い分け ④シーン構図はコーパス最弱 ⑤economy(<1.4KB)が正常圏。詳細は fxdraw/references/icon-shape-language.md 参照 — アイコン生成時は必読
- 2026-12-09 [資産] torch試作の結論（ユーザー評価「ごみ」）: 語彙準拠でも形は死ぬ。有機ヒーロー形状のゼロ座標制作は天井が低く、実務は①コレクション選定②師匠パスの変形派生が正解。詳細は fxdraw/references/icon-shape-language.md §10
