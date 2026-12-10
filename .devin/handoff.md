# Handoff: 血の祭壇 + トレジャーゴブリン実装

## 決定済み設計（ユーザー承認済み）
- 祭壇: HP20%コスト → ランダムstat +8-12%(+floor×0.5%) bonusStats永続(ラン中)、フロア1回、decision panel、autoChoice=decline
- ゴブリン: レア(w 0.3)・8秒制限(passive・攻撃しない)・高HP高DEFのDPSレース・逃げたら無報酬・倒せばgold/exp数倍+装備確定+クリスタル+super確率boost(1→10%)
- balance.jsノブ化必須、i18n日英両方

## 実装の罠（deep-search調査済み）
- enemyは使い回し: isGoblin/escapeIn/passive をgenerateRandomEnemy L169-181でリセット必須
- enemy.image.nameはリセットされない: goblinは直接image代入（assets/sprites/goblin.png存在）
- truthy conditionはmod 2個付く → enemy.mods=[]をクリア
- atkSpd=0はsetTimeout(Infinity)スパム → passiveフラグでenemyAttack早期スキップ
- カウントダウンは整数enemy.escapeInをcombatCounter(combat.js:828)で減算（速度0凍結・セーブ安全）
- hp<=0はリロード時progressResetされる → 祭壇はfloor 1必須、hpValidationを戦闘外で呼ぶな
- autoChoice必須（オート探索ソフトロック防止）・_evDefaultsにキー必須
- bonusStatsはobjectValidation/RUN_SLOT_FIELDS/progressReset対応済み＝セーブ互換ゼロ
- 報酬パイプライン: combat.js:124-262 hpValidation内、crystalDrop=trueで2+tier個
- super boost実装方針: rollAffixesでglobalThis.__saBoostNext加算・使用後delete

## 実装順序: balance/i18n → dungeon(祭壇) → enemy+combat(ゴブリン) → テスト → reviewer
