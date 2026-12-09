# ボスフェーズ設計レシピ

> 対象コードベース: deep-dungeon-clawler（本流）。行番号は採掘時点 — ずれたら grep で構造を探すこと。

## いつ使うか

ボス（guardian/monarch）のフェーズギミックを追加・調整する時、新ボスを設計する時。

## 構造（enemy.js）

```
BOSS_PHASE_THRESHOLDS (171行〜)  — フェーズ移行のHP閾値。condition別（guardian/sboss）
ENEMY_PHASE_EFFECTS  (180行〜)   — 効果の部品表。id → { name, apply(e) }
BOSS_PHASE_TABLE     (204行〜)   — ボス名 → [[P1→P2の効果], [P2→P3の効果]]
BOSS_PHASE_DEFAULTS              — テーブルに無いボス用のデフォルト
checkEnemyPhase      (245行〜)   — 戦闘中にHP閾値を監視して効果を適用
```

## フェーズ効果の部品（ENEMY_PHASE_EFFECTS 実例）

| id | 効果 | パラメータ |
|---|---|---|
| atk_surge | atk ×1.25 | `BAL.enemyPhase.atkSurge` |
| iron_hide | def ×1.35 | 同上 ironHide |
| swift | atkSpd ×1.2（cap 2.5） | swift |
| keen | critRate +15（cap 80） | keen/keenCap |
| heavy_crit | critDmg ×1.4 | heavyCrit |
| leech | vamp +6 | leech |
| bulwark | hpMax +25%（現在hpも加算） | bulwark |
| regen | hpMaxの1.5%/秒の自動回復 | regenPct |
| enrage | enragePhase フラグ | — |
| stone_skin | dr（固定軽減）+12 | stoneSkin |
| reflect | thornsPct +8 | reflect |
| no_crit | クリット無効化 | — |
| heavy_five | 5回毎に重撃 | heavyEvery |
| double | 15%で2連撃 | double |
| momentum | 攻撃毎に加速 | — |
| empowered | 次撃強化 | — |
| desperado | 窮地で強化 | — |
| ward | 状態異常耐性 | — |
| second_wind | 一度だけHP10%で復活 | `BAL.enemyPhase.bossSwHp` |

**全ての倍率は `BAL.enemyPhase.*` で上書き可能** — 新しい効果を足す時もこの流儀。

## 設計の流儀（実例から読み取れるもの）

- **guardian は2段階、monarch は3段階**の効果テーブル（index = フェーズ移行。[0] が P1→P2）
- ボスごとに**個性のある組み合わせ**を持つ: 'Berthelot, Undead King' = iron_hide+reflect（硬く反撃する）, 'Slime King' = bulwark+regen（体力勝負）, 'Nameless King' = iron_hide+second_wind（しぶとい）
- フェーズ移行で **stagger** が入る（enemy.staggerUntil — 移行演出と息継ぎの時間）
- 効果は `apply(e)` で stats を直接書き換える。**累積する**（P1の効果はP2でも残る）

## 手順

1. **設計の背骨**: 「このフェーズギミックはどの瞬間の緊張を生むか」— 答えられない効果は入れない。モンハン式「刻んで戦い時々大きい一撃」のどこに効くかを言語化する
2. 既存部品の組み合わせで表現できないか先に考える — 新しい ENEMY_PHASE_EFFECTS を足すのは表現できない時だけ
3. 新部品なら: `ENEMY_PHASE_EFFECTS` に追加。倍率はハードコードせず `_BAL_EPH()` 経由でフォールバックつきに
4. ボスのテーブルエントリを `BOSS_PHASE_TABLE` に追加（名前は enemyNames のものと**一字一句一致**させる — キーはボス名文字列）
5. **検証は test_bosses.js / test_phases.js**: `npm run test:bosses` でフェーズ適用後の実効ステータスが出る。test_phases はフェーズ遷移ロジックのテスト

## ミラーハーネスでの検証（最も強力）

```js
// 実コードのまま「ボス戦でフェーズ移行後の実測ヒット」を取れる
const r = game.runBattle({ condition: "guardian", maxMs: 240000 });
// r.enemySnapshot.phase — 到達フェーズ
// events から敵ヒット分布の時系列変化を見る — P2で本当に脅威が増したか
```

sim_combat.js の行列にボス条件があるので、フェーズ改変の前後で実測比較できる（改変前の計測をJSON保存→改変後とdiff）。

## ゲート確認項目

- [ ] **帯バランスとの関係**: 敵クリ特大ヒットは 40-60% が「大きい一撃枠」。heavy_crit/keen の組み合わせでこれを大きく超えないか — sim_combat の実測で確認（帯の突破はプレイヤー側の特権で、敵側の一方的なワンショットは体験を壊す）
- [ ] stagger: フェーズ移行の stagger は `enemyAttack` の再スケジュール機構に乗っている（独自タイマー禁止 — タイマー衛生）
- [ ] NG+ スケーリングとの乗算: ngPlus で敵statが 1+0.3×ngPlus 倍される（enemy.js 640行〜）— フェーズ倍率と乗算的に組み合わさって後半で破綻しないか
- [ ] hpValidation の bossSecondWind 経路: second_wind を持つボスで死亡判定が正しく1回だけ発火するか（test_phases がカバー）
- [ ] bossEvery: 階層ボス判定は `guardFloor % bossEvery === 0`（off-by-one修正の経緯あり — lessons.md）
