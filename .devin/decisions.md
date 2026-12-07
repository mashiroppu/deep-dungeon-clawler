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
