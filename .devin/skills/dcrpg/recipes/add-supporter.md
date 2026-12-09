# サポーター追加・調整レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。行番号は採掘時点 — ずれたら grep で構造を探すこと。

## いつ使うか

新しいサポーター（共闘NPC）を追加する、または既存サポーターの性能・アビリティを調整する時。

## 触るファイル

| ファイル | 何をする |
|---|---|
| `assets/js/supporter.js` | `SUPPORTERS` 定義（17行〜）・アビリティ実行 `SUPPORTER_ABILITY_RUNS`（275行〜） |
| `assets/js/balance.js` | `BAL.supporter.<id>` で全パラメータを上書き可能にする |
| `assets/js/i18n.js` | 名前・アビリティ説明文（日英） |
| アイコンPNG | `assets/icon/abilities/` — fxdraw スキルで生成 |

## SUPPORTERS エントリの構造（supporter.js 17行〜、guardian/cleric が実例）

```js
guardian: {
    name: "Guardian", icon: "ra-heavy-shield", color: "#4a90d9",
    // 主人公ステータスに掛ける係数 — サポーターに装備はなく、主人公の強さに連動する設計
    hpMult: 1.3, atkMult: 0.55, defMult: 2.3, atkSpd: 0.9, critRate: 5, critDmg: 50, growth: 0,
    hate: 20,           // 開始ヘイト値。被弾share = hate/(両者の合計)
    hatePerAtk: 4,      // 攻撃1回ごとのヘイト上昇（タンクは高め）
    playerHateStart: 0, // 開始時のプレイヤーヘイト。0 → サポーター100%被弾から開始
    dmgTaken: 0.8,      // 常時被ダメージ軽減（乗算。バフとは別枠）
    gearEq: { hp: 1.4, atk: 1.2, def: 1.4, critRate: 10, critDmg: 40, dodge: 5 }, // 装備不可の補正
    abilities: [
        { id: "s_provoke", name: "Provoke", icon: "img:assets/icon/abilities/provoke.png?v=1", cd: 14, uses: 2, rec: 1.5 },
    ],
},
```

**全パラメータは `supBalVal(id, k, dflt)` 経由で BAL 上書き可能** — ハードコード値はフォールバック。新パラメータもこの流儀に従う（balance.js に置き、コードにリテラルを残さない）。

## 設計の背骨（いじる前に理解すること）

- **ヘイトシステムが存在理由**: サポーターは「誰が殴られるか」のシェアを持つ。タンク型(guardian)は高ヘイトで盾になり、ヒーラー型(cleric)は低ヘイトで後衛に徹する。**新サポーターの役割はまずヘイト設計で表現する**
- share は常時100%正規化（`supporterHateShare()` supporter.js 112行）。値に上限はない
- **装備不可の代わりに主人公連動**: hpMult 等は主人公のステータスへの係数。主人公が強くなればサポーターも強くなる → 成長曲線の設計が不要
- アビリティはチャージ制（uses 消費 → 空になって初めて cd 開始 → 全回復。rec は硬直秒）
- 死亡はその戦闘限り（仮仕様 — supporterSetup が戦闘開始時にフルHPで作り直す）

## アビリティの実装（SUPPORTER_ABILITY_RUNS 275行〜）

```js
const SUPPORTER_ABILITY_RUNS = {
    s_provoke: (s) => { /* s = サポーターの実体オブジェクト */ },
};
```

- 発動は `useAbility` ではなくサポーター専用経路。既存実例（provoke/bulwark/slam、clericの回復系）を読んでから書く
- ally対象選択（自分かサポーターか）のUI機構は combat.js の `enterAllyTargeting` — プレイヤーアビリティ側の話だが、回復/バフ系を設計する時に絡む

## 手順

1. **役割の言語化**: 「このサポーターはヘイトシェアとアビリティで、コア体験のどの判断を生むか」— 答えられないなら入れない（設計の背骨ルール）
2. `SUPPORTERS` に1エントリ追加。係数は guardian(タンク)/cleric(ヒーラー)の実例を基準に
3. `BAL.supporter.<id>` に同じ値を移し替え（調整可能にする）— コード側は supBalVal のフォールバックとして残る
4. アビリティを `SUPPORTER_ABILITY_RUNS` に実装。id は `s_` プレフィックスの流儀
5. i18n（日英両方 — i18n-guard が監視）
6. 雇用/解放の経路を確認 — supporterId はどこでセットされるか（UI: 雇用パネル。変更するなら該当箇所も）

## 検証（ミラーハーネスが使える）

```js
// sim/ での検証例 — 実コードのままヘイトシェアを計測
const game = createGame({ seed, floor: 45, player: { supporterId: "guardian", ... } });
M.generateRandomEnemy("combat");
M.startCombat({ play(){}, pause(){}, stop(){} });
game.clock.runFor(15000);
// sup.hate / (sup.hate + player.hate) が設計通りか確認
```

- test_hate.js が不変条件の既存テスト（guardian 20/+4、cleric 5/+1、share計算）— 新サポーター追加時は同様の検証をここに足す流儀

## ゲート確認項目

- [ ] ヘイト設計: 開始share・hatePerAtk が役割（盾/後衛）と一致しているか
- [ ] タイマー衛生: サポーター攻撃チェーンは `supporterAttack`（155行〜）の既存チェーンに乗る。独自タイマーを生やさない（死亡/戦闘終了後に生き残る）
- [ ] アビリティのチャージ制: uses/cd/rec が既存パターンと整合するか
- [ ] balance.js 外出し: 調整値がハードコードのまま残っていないか
- [ ] セーブ互換: supporterId は objectValidation で未知idが削除される（main.js 末尾付近）— 新idは SUPPORTERS に存在すれば自動的に有効
