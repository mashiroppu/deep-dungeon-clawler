# Handoff — 装備合成システム実装（Phase 4・未着手）

## 前セッションの完了済み作業（コミット 1fe8d9c + 0f246e3・push済み）
- 監査バグ9件修正（ソフトロック・ガーディアン逃走巻き戻し・セーブ検証・ゾンビモーダル・cloudsave dirty競合・goldEarned統計・transfer stale-index・戦闘復帰ローダー）
- NG+再設計: 敵レベル/装備ドロップはOMEGA帯(floor100)で凍結、敵hp/atk/defのみ複利強化 (1+rate)^n — balance.js `ngPlusFloor: {hp:0.05, atk:0.025, def:0.025}`。報酬計算後・オートブースト前に適用。旧per-cycle ngPlus強化は廃止
- cdmg: lvlGain.critDmg 0.25→4（balance-override.js）
- 監査#6(revive帯+1ズレ)は未修正 — 手がかり不明、「revive」がdungeon.jsに存在しない。ユーザーに意味を確認すること
- 監査#9(bossEveryノブと敵帯幅10の非整合)は「難易度帯は構造上10固定が正しい」判断で修正せず — ユーザーに報告済みでなければ確認

## 装備合成システム仕様（ユーザー原文・解釈済み）
「（コモンとアンコモンはできないようにする）レア エピック レジェンダリー ヒアローム。強化する装備がある。同じ種類の装備。レア度は同じ。参照先の装備は最大4つまで（レアは1つまで エピックは2つまで レジェンダリーは3つまで ヒアロームは4つまで）。参照先の装備から1つだけ値を追加する。なのでヒアロームなら1×4。特殊アフィックスは通常一個までしかつかないけど、この置き換えなら1つ1つまで特殊アフィックス追加できるようにするので、1つ特殊アフィックスを追加できる。追加できるのは特殊アフィックスとスーパーアフィックスのみ、スーパーアフィックスは1つまでしか追加できない。またレアなら合成すると最大1tier上昇。エピックなら2tier、レジェンダリーなら3tierと、追加した装備の数だけtierが上がり値が再計算される。（追加した値は再計算されない）。また一回合成するとクリスタル強化の上限値が+5されさらなる強化ができるが、その装備は合成先にすることも参照先にすることもできない。追加されたアフィックスは**←原文ここで途切れている**」

### 解釈まとめ
- 合成先(base)1つ+参照先(fodder)をレアリティ毎の上限まで: Rare1/Epic2/Legendary3/Heirloom4。コモン/アンコモンは合成不可
- 条件: 同じ装備種類(type)・同じレアリティ
- 各fodderからstat1行を選んでbaseに移植（fodderは消費消滅）
- tier上昇: fodder数分、レアリティ上限まで(Rare+1/Epic+2/Leg+3/Heir+4)。基礎stat値はtier再計算されるが移植値は再計算対象外
- アフィックス移植: SPECIAL(SPECIAL_AFFIX_KEYS)とSUPERのみ追加可能。SPECIALはfodder1つにつき1つまで追加可（通常装備の1個制限を突破できる）。SUPERは合計1つまで
- 合成済み装備: クリスタル強化上限+5。以後は合成先にも参照先にも使えない（フラグ例: `item.fused=true`）
- **要確認**: 「追加されたアフィックスは」で途切れた文の続きをユーザーに聞くこと
- tier再計算の参照: equipment.js:443 `equipment.tier = Math.round((enemyScaling-1)*10)`・1134行付近「Each tier adds its fraction to the item's stat values, cumulatively」

### 実装の留意点
- 鍛冶屋UI(鍛冶屋スキル参照)に「合成」タブ追加。コア体験の確認: 「終盤の装備育成に素材選択の判断を生む」
- セーブ互換: item新フィールド(fused等)は objectValidation/main.js + save-compatスキル手順必須
- i18n日英両方。テスト追加（ハーネスはtest_affixes.js型）。balance.jsにノブ(fusion cost等)を置く
- 設計スキル: dcrpgスキルに鍛冶屋/装備レシピあり — 必ず読むこと

## 環境メモ
- パッチはwriteツールで.devin/tmp-*.jsに書きnode実行。CRLF/LF混合ファイルあり — アンカーは両改行対応か正規表現で
- レビュアーサブエージェントは前回キャンセルされた — 必須レビューは要再実行
- tmp-*.js残骸はコミットに混入させない（前回enemy-instrumented.js事故あり）
- test_bosses型ハーネスでNG+検証済み: .devin/tmp-ngtest.js参照（本物のテストへの登録は未）
