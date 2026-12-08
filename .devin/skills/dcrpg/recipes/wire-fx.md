# FX配線レシピ（スプライトシート演出の組込み）

> 対象コードベース: deep-dungeon-clawler（本流）。Effekseer は完全撤去済み — FX はスプライトシートのみ。

## いつ使うか

アビリティに視覚演出を付ける時、または fxdraw で生成したシートをゲームに組込む時。

## 触るファイル

| ファイル | 何をする |
|---|---|
| `assets/js/classes.js` | `ABILITY_FX` に1エントリ（562行〜） |
| `assets/effects/` | スプライトシートPNG配置 |
| fxdrawスキル | シート自体のプロシージャル生成（なければ） |

## ABILITY_FX の構造（classes.js 562行〜）

```js
holy_strike:  { sheet: "./assets/effects/holy-strike-gold.png", cols: 9, rows: 1, frames: 9, delay: 63, dx: 4, dy: -18 },
thorns_nova:  { sheet: "./assets/effects/thorns-nova.png?v=2", cols: 5, rows: 3, frames: 15, delay: 56, dx: 0, dy: 0 },
dragon_roar:  { sheet: "./assets/effects/dragon-roar.png", cols: 8, rows: 9, frames: 64, delay: 18, filter: "brightness(2.2) saturate(1.6)", zoom: 1.45, dx: 0, dy: 0 },
```

- `sheet` — PNG パス。`?v=2` はキャッシュバスター（更新時にインクリメント）
- `cols`/`rows` — グリッド分割。`frames` — 総フレーム数（= cols×rows が普通）
- `delay` — フレーム間 ms。**60ms前後が基準**、速い演出は 17-20ms（dragon_roar 64f）、ゆっくりは 80ms
- `dx`/`dy` — 表示位置の%オフセット
- `zoom`（任意）— 拡大率。default 1.2
- `filter`（任意）— CSS フィルタ。`brightness(2.2) saturate(1.6)` は発光系の定番

## 再生の仕組み（classes.js 581行〜、読んでおくべき挙動）

- `#enemy-sprite-wrap` に `div.ability-fx` をappend し、`background-position` を step させる
- **`fx.isConnected` ガード**: パネルが閉じたら interval を止める（タイマー衛生の実例）
- 最終フレームで `fx.remove()` — DOM に残らない
- 合成は `mix-blend-mode: screen`（CSS側）— **黒=透明の加算合成**。暗部は描けない

## fxdraw でシートを作る場合の規格合わせ

1. fxdraw の `GlowScene` + `composeSheet` で cols×rows 規格に出力
   - 例: 240×240px/フレーム、5×3=15f が thorns_nova 規格
2. **黒背景で発光のみ描く**（screen合成前提 — fxdraw SKILL.md の知見そのまま）
3. `assets/effects/xxx.png` にコピー
4. `ABILITY_FX` に登録。キー名は ABILITIES のキーと一致させる（581行の `ABILITY_FX[id]` 解決）
5. **アビリティ側に `fxPlay: true` を付ける — これが無いと再生されない**。実装は `if (a.fxPlay) playAbilityFx(id)`（classes.js 738行付近）で、ABILITY_FX への登録だけでは出ない。「パターンもある」ではなくスプライトFXを出すための実質必須フラグ（judgment_counter 実例）

## 手順

1. シートPNGを用意（fxdraw生成 or 既存流用）
2. `assets/effects/` に配置
3. `ABILITY_FX` にエントリ追加 — cols/rows/frames は**実際のシート寸法から数える**（間違えるとコマ送りが破綻）
4. fx_test.html で確認 or ブラウザプレビューで実機再生

## ゲート確認項目

- [ ] frames = cols×rows と一致しているか（過不足で空白フレームや途中切断になる）
- [ ] ファイル名に `?v=N` — 既存更新時はバンプしないとブラウザキャッシュで古いまま
- [ ] 初手フレームが真っ黒だと演出が「遅れて」感じる（fxdraw知見: 雷と炎は最初のフレームから出す）
- [ ] screen合成で見え方は実機確認したか — 暗い色は消える。赤紫系は明度を上げる
- [ ] アニメーションは**戦闘のテンポを止めない長さ**か — 1秒前後（15f×60ms=0.9s）が実績値

## 落とし穴

- **キャッシュバスター忘れ**が最多ミス。PNGを差し替えたのに反映されない時はまずこれを疑う
- delay を小さくしすぎると息苦しい。18ms級は高密度シート（64f+）専用
- fxPlay/ability側とFX側のキー不一致だと**何も出ない**（静かに失敗。console にも出ない）— まずキー一致を確認
- 大きすぎるシート（fullHD級×多数フレーム）はロードを重くする。実績は240px/フレーム前後
