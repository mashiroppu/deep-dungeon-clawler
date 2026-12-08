# アビリティ追加レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。構造が変わっていたらまず実コードを読み直すこと。

## いつ使うか

クラスに新しいアビリティを追加する時。1行の宣言的定義で済む場合がほとんど — このゲームのアビリティ系は**データ駆動**で、fx配列のインタプリタが効果を実行する。

## 触るファイル

| ファイル | 何をする |
|---|---|
| `assets/js/classes.js` | `ABILITIES` に1エントリ追加（本体）。必要なら `ABILITY_FX` / `ABILITY_SFX` |
| `assets/js/i18n.js` | ※アビリティ説明文の日本語化機構は**現状ない**（下記「落とし穴」参照）。ログメッセージ `cb.ab.*` を新規追加する場合のみ |
| `assets/icon/abilities/` | アイコン画像（fxdrawスキルで生成できる） |
| `test_*.js` | 振る舞いが変わるならテスト追加 |

ロジック本体（戦闘処理）に触れる必要は**ほぼない**。fx配列で表現できない場合のみ `mech` を使う。

## ABILITIES エントリの構造（classes.js 42行〜）

実例（Cleave — 最小構成）:

```js
cleave: { cls: "warrior", lvl: 1, cd: 3.2, rec: 0.75, uses: 4, hate: 3,
    name: "Cleave", descT: "Deal {0}% ATK damage.", vals: [260],
    icon: "img:assets/icon/abilities/cleave.png?v=2",
    fx: [{ t: "dmg", v: 0 }] },
```

フィールド意味:

- `cls` — クラスキー（warrior/mage/rogue/lancer/paladin）。`CLASSES` に存在するもの
- `lvl` — 解放レベル。1/5〜8/12〜15/18〜20/25 の帯が既存パターン（6アビリティ=役割分散: nuke/multi-hit/DoT/CC/buff/finisher）
- `cd` — リフィルクールダウン秒。**帯: 3.2〜8**。`rec` — 硬直秒（0.75/1/1.25の3段がパターン）
- `uses` — チャージ数（2〜5）。**チャージ制**: uses回分を rec 硬直だけで連続使用でき、残弾が0になった時だけ cd が開始、cd終了で全チャージ回復（classes.js 212-223行付近）。「cd毎に1回」ではなく連打可能な設計 — バランス評価はこの前提で
- `hate` — ヘイト値。**帯: 低1-2/中3-5/高6-9**（decisions.md 参照。タンク向け防御技が高い）
- `descT` — 英語説明文。`{0}` `{1}` が `vals[]` の index を参照（`v: 0` = vals[0]）
- `vals` — 数値配列。**%ATK基準**（260 = ATKの260%ダメージ）
- `icon` — `"img:assets/icon/abilities/xxx.png?v=2"` or `"ra-xxx"`（rpg-awesomeフォント）
- `fx` — 効果配列。複合可（dmg+dot、dmg+pbuff 等）

## fx配列の語彙（classes.js 冒頭コメントが正本）

```js
{ t: "dmg", v: <vals idx>, defScale? }     // ダメージ。defScale 0.5 = DEF半分無視（Fireball）
{ t: "dot", v: <vals idx>, ticks }          // DoT。tick毎に vals[v]% ATK
{ t: "hot", v: <vals idx>, ticks }          // 回復版
{ t: "pbuff", type, pct?|red?|add?, sec }   // プレイヤーバフ（atkMult/atkSpdMult/critRateAdd/reflectPct…）
{ t: "edebuff", type, red?|m?, sec }        // 敵デバフ（atkSpdMult等）
{ t: "shield", v }                          // シールド付与
```

`logT`（ログキー）と `logWho`（"p"/"e"）は既存の類似アビリティからコピーするのが速い。新規メッセージなら i18n に `cb.ab.*` キー追加。

## 手順

1. **役割を先に決める**: そのクラスの6枠で既存と被らない役割か（nuke/DoT/CC/buff/sustain/finisher）。コア体験に効くか自問（設計の背骨ルール）
2. `ABILITIES` に追加。既存の近い役割のアビリティをコピー改造する
3. **fx配列で表現できればそこで終わり**。表現できない（複雑な状態遷移・条件分岐）場合のみ `mech: "xxx"` にして `ABILITY_MECHS`（classes.js 680行〜に定義。737行で呼出）にハンドラ追加 — ただしこれは実コード変更なのでレビュー重めに
4. 説明文: descT は `abilityDescOf()`（classes.js 165行〜）が `{n}` を vals 置換して**そのまま表示**する — i18nキー解決や日本語切替はない。i18n.js の `SKILL_DESC_*`（446行〜）は**パッシブスキル用で、アビリティ用ではない**ので混同注意。日本語対応したければ abilityDescOf 側の改修が別途必要（現状は英語descTが常に使われる）
5. アイコン: 既存PNGを流用 or fxdrawスキルで生成。`img:` 指定時は `?v=2` のキャッシュバスター流儀に倣う
6. FX演出を付けるなら `wire-fx.md` レシピへ

## ゲート確認項目（品質ゲート・状態遷移の穴）

- [ ] **hate値は帯内か**（低1-2/中3-5/高6-9）。タンクのヘイト確保技を高くしすぎてバランスを壊さないか
- [ ] cd/uses/rec は既存帯と整合するか（cd 3.2-8、uses 2-5）
- [ ] vals は**成長との相性**を考えたか — %ATK基準なら装備成長に乗る。固定値は早期に腐る
- [ ] 新しいダメージ/回復経路は**統計・ログに計上**されるか（fx経由なら自動。mech自前なら確認必須）
- [ ] DoT/HoT の tick は戦闘終了・死亡後に残留しないか（fxインタプリタ経由なら処理側で管理済み。mech自前なら戦闘終了時のクリーンアップを確認）
- [ ] `npm run test:smoke` / `npm run test:bosses` で回帰がないか

## 落とし穴

- **descT の `{}` index と vals の対応ミス**は実行時まで気づかない。fx の `v` も同じ index を指す — 表示と効果の不整合に注意
- `mech` は最後の手段。fxで表現できるならmechを増やさない（インタプリタが育たず特殊実装が散る）
- uses=戦闘毎回数なので長期戦ボスでは息切れする。finisher系は uses 少なめがパターン
- アビリティ説明文に日本語化機構は**現状存在しない**（英語 descT 固定）。日本語化は別途設計が必要な改修。一方 `cb.ab.*` の戦闘ログは i18n 対象なので、新規ログキーは日英両方必要（i18n-guard が警告）
