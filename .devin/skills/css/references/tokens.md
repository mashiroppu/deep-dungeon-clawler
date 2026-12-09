# tokens.md — deep-dungeon-clawler のデザイントークン（実測値）

> style.css / dungeon.css / ambience.css から実測で採掘。**CSSを書く前に必ずここを見る。
> 色を捏造しない — 新しい色は原則としてこのパレットの階調から選ぶ**。
> 数値はゲーム改修で変わりうる。不信なら `grep` で実測し直すこと（手順は末尾）。

## CSS変数（:root — style.css 冒頭）

| 変数 | 値 | 用途 |
|---|---|---|
| `--gold` | `#d4af37` | 見出し・強調の金 |
| `--gold-dim` | `#7a6335` | 金のキーライン（枠） |
| `--panel-bg` | `#12121c` | パネル基底 |
| `--panel-edge` | `#34344e` | パネル枠 |
| `--ink` | `#ece7d8` | 本文の羊皮紙色 |

## 色の実測パレット

**金系（深み→輝きの3階調+α）**: `#8a6d3b`(濃) → `#c9a227`(中) → `#d4af37`/`#ffd700`(輝) / ハイライト `#ffd24a` `#ffd968`
**暗背景系**: `#05050a` `#0b0b12` `#1f1f1f` / bodyは `radial-gradient(120% 90% at 50% 0%, #1c1c30, #0b0b12 55%, #05050a)`
**羊皮紙/枯れ系**: `#f0e6d2`(明) `#b0a58c`(中)
**アクセント**: `#7ec8e3`(水色 — リンク・情報系) / `#ffb45c` `#ff7a3c`(橙 — ログボ等)
**ゲージ**: HP `#e40000`(赤) / XP `#9a00b9`(紫) / ダメージゴースト `#dbc72a`(黄)
**警告**: 低HPパルスは色でなく filter 明度

**レアリティ（WoW式 — .Common 等のクラス名）**:

| クラス | 色 |
|---|---|
| Common | `#ffffff` |
| Uncommon | `#1eff00` |
| Rare | `#0070dd` |
| Epic | `#a335ee` |
| Legendary | `#ffd700` |
| Heirloom | `#e30b5c` |

> **設計上の緊張（正典のまま残っている）**: Legendary の金 `#ffd700` は UI アクセントの金（見出し・鍵線）と同色。
> 「レアリティだから金なのか、ただの装飾なのか」が区別できない場面がありうる。これはゲーム自身の正典なので
> スキル側では変更しないが、装備名を表示する際は左アクセントバーやバッジ等、色以外の手がかりを併用すると誤読が減る。

## フォント

- `font-family: 'Press Start 2P', 'DotGothic16', monospace` — 見出し・数値のピクセル表示
- `font-family: 'DotGothic16', 'MS Gothic', monospace` — 本文寄り
- woff2 は `assets/fonts/press-start-2p.woff2`（font-display: swap）
- **日本語グリフは Pixel フォントに無い**ので和文はフォールバックで描かれる — これは正常

## 形状・質感

- **border-radius は `0.3rem` が支配的**（30箇所）。パネル系は `2px`（角を立てる）
- **影は重ね書きが言語**: モーダルは4層（黒縁+金微光+落ち影+内側の暗がり）。
  パネルは `inset 0 0 18px rgba(0,0,0,0.6), 0 1px 0 rgba(255,255,255,0.03)` — 内側の窪み+外縁の微ハイライト
- **グラデーションは 180deg の縦一筋**: パネル `rgba(34,34,52,0.9)→rgba(18,18,28,0.95)`、
  ボタン `#2b2b3d→#1a1a26`、モーダル `#1b1b28→#101018`、金 `#3a2f10→#241c08`
- ボタンは「鍛造金属」: 上縁ハイライト `inset 0 1px 0 rgba(255,255,255,0.06)` +
  底の厚み `0 2px 0 #0a0a10`。**押下は transform: translateY(1px)** で物理的に沈む

## 動き

- **transition は `.1s`/`.2s` の blanket が多い**（ゲームの流儀。プロパティ明示が望ましいが合わせてよい）
- hover は色味を一段明るく+枠を `--gold-dim` に（白被せは旧式 — style.css に新旧両方残存し後勝ち）
- アニメkeyframes実例: hitflash(filterフラッシュ) / shake(小刻み+微回転) / dmg-numbers(scale1.5→浮上) /
  lowhp-pulse（以上 style.css）/ modal-in（ambience.css）。実物を読むこと

## レイアウト・寸法

- padding は `0.3rem〜0.5em` 帯が主体。モーダル内は `1rem` 級
- メディアクエリは `max-width: 30rem or max-height: 46rem`（小型化で密度上げ）
- レスポンシブ分岐は `max-width: 48rem`(=768px, タブレット/スマホ縮退)と `max-width: 24rem`(=384px, 極狭)。スマホ解禁済みでPC専用ゲート(#pc-block)は撤去された
- **レイアウトのガタつきは禁止**（decisions）— バッジ出現/ボタン幅変化 NG。
  visibility 切替か固定幅/min-width で吸収する

## 再採掘の手順（数値が古いと思ったら）

```bash
cd assets/css
grep -oE "#[0-9a-fA-F]{3,8}" style.css | sort | uniq -c | sort -rn | head  # 色の頻度
sed -n "$(grep -n ':root' style.css | head -1 | cut -d: -f1),+8p" style.css  # 変数
grep -oE "linear-gradient\([^;}]*\)" style.css | sort | uniq -c | sort -rn    # グラデ
```
