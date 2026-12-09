---
name: css
description: CSS全般のプロ技術集。レイアウト/アニメーション/モダンCSS/ゲームUIのリファレンス + ゲーム実測のデザイントークン + headless Edge による目視検証playground。「レイアウト」「中央寄せ」「アニメーション」「transition」「z-index」「はみ出る」「ゲージ」「モーダル」「ボタン」「CSS」「スタイル」「flexbox」「grid」等で使う。
---

# css — CSSプロ技術集

CSSの作業は**このスキルの手順に従う**。知識は全て playground でレンダリング検証済み。
ゲーム本体のCSSを触る時は特に「流儀と禁止事項」を守ること。

## ワークフロー（必ずこの順）

### 1. まずトークンを確認 — 色・値を捏造しない

`references/tokens.md` を開く。ゲームの実測デザイントークン（色・フォント・影・半径）が
全てそこにある。**パレットに無い色を新規に発明しない** — 階調から選ぶ。
数値が古い疑いがある時は tokens.md 末尾の手順で再採掘する。

### 2. タスクに対応するリファレンスを読む

| やりたいこと | 読むもの |
|---|---|
| 配置・中央寄せ・flex/grid・position・z-index | `references/layout.md` |
| アニメーション・transition・ゲームフィール | `references/animation.md` |
| :has()/clamp/@layer/コンテナクエリ等新技術 | `references/modern-css.md` |
| ゲージ・パネル・モーダル・数値ポップ | `references/game-ui.md` |
| 色・フォント・質感の実測値 | `references/tokens.md` |
| バグった・効かない・はみ出る | `references/debugging.md` |

### 3. 書いたら目視で検証する — CSSの検証は目視が本質

```bash
cd dungeon-clawler-swe/skills/css/playground
node serve.js 8324 &        # ギャラリー: http://127.0.0.1:8324/
node shot.js [フィルタ]      # snippets を headless Edge で撮影 → shots/*.png
```

- playground は**ゲーム実CSS（style.css）と実フォントを配信する本番モード** —
  スニペットは本番に近い環境でレンダリングされる
- 新しい技法・コンポーネントを書いたら `snippets/` にデモを足し、shot.js で撮影して
  **自分で PNG を読んで確認**する。「動くはず」で終わらせない
- examples/ は複合コンポーネントの写経用素材。直接URLでも撮影できる:
  `http://127.0.0.1:8324/dungeon-clawler-swe/skills/css/examples/<name>.html`
- アニメーションは `--virtual-time-budget` で途中状態が撮れる（hitflash中の白熱等）

### 4. UI・見た目の変更は design-critic に批評させる

「気持ちいいか・迷わないか・既存デザインから浮いていないか」。shots/ のPNGを見せられる。

## このゲームの流儀と禁止事項

- **ガタつき禁止**（decisions.md 由来）: バッジ出現・ボタン幅変化でレイアウトを動かすな。
  visibility 切替・固定幅・`font-variant-numeric: tabular-nums` で吸収
- スタイルは **style.css の後勝ちカスケードに注意** — button 等、同名セレクタが複数箇所に
  ある（歴史的経緯）。「変更が効かない」はまず `grep -n "^<selector>" style.css` で重複確認
- ベンダープレフィックス（-webkit- 等）は新規には書かない（現行ブラウザは不要。
  既存に残っているのは歴史的経緯）
- JS からの `element.style` 操作はインライン=詳細度最強。CSS側からは上書けない。
  状態クラス（.is-open 等）の付け替え+CSS側にスタイル、がクリーンな分業
- モーダルは innerHTML 再生成で開くたび作り直される — transition の初期化に注意
- 日本語UIが主。ピクセルフォントに和文グリフは無くフォールバックされる（正常）

## プロの心得（リファレンス群の骨格）

1. **アニメーションは transform/opacity だけ** — それ以外は reflow でカクつく
2. **flex/grid item は min-width:0 を忘れるな** — 「縮まない」の9割はこれ
3. **z-index は積層コンテキスト内でしか競えない** — 9999合戦は設計ミス。DOMを平坦に
4. **transition は通常状態の側に書く** — :hover 側は外れた瞬間カクッと戻る
5. **奥行きは box-shadow の層構造** — このゲームの質感は色でなく影の層から生まれる
6. **ゲームフィールは最初の1フレームが最大強度** — 溜めるな。hitflash は0%が最強
7. **中央寄せは display:grid; place-items:center** — 最短で最も壊れない
8. **display はアニメーションできない** — 消え入りは opacity+visibility

## ファイルマップ

```
css/
├── SKILL.md                これ
├── references/
│   ├── tokens.md           ゲーム実測デザイントークン（最初に読む）
│   ├── layout.md           配置技術
│   ├── animation.md        動きとゲームフィール
│   ├── modern-css.md       :has()/clamp/@layer/コンテナクエリ等
│   ├── game-ui.md          ゲージ/パネル/モーダル/ポップのパターン
│   └── debugging.md        症状別デバッグ処方箋
├── playground/
│   ├── serve.js            ローカルサーバ（実アセット配信・縮退モードつき）
│   ├── index.html          ギャラリーシェル（iframeで各スニペットを並べる）
│   ├── shot.js             headless Edge 撮影ランナー（自己目視検証の足場）
│   ├── snippets/*.html     技法別デモ（references 対応・全検証済み。
│   │                        game-button-specimen は実CSS配信の健全性チェック用）
│   └── shots/*.png         撮影済み検証画像
└── examples/
    ├── equipment-card.html 装備カード（複合・写経用）
    └── confirm-modal.html  確認モーダル（複合・写経用）
```
