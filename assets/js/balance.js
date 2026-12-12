// ============================================================
// バランス調整シート (balance.js)
// ------------------------------------------------------------
// このファイルの数値を書き換えるだけでゲームバランスを調整できます。
// ビルド不要 — ブラウザをリロードすれば即反映されます。
// キーを消した場合はゲーム内の既定値(=このファイルの初期値)に戻ります。
// ============================================================
const BALANCE = {

    // ===== 敵クリティカルの上限 =====
    //   crit率 = rateBase + tier*ratePerTier %、crit倍率 = dmgBase + tier*dmgPerTier %
    enemyCrit: { rateBase: 15, ratePerTier: 2, dmgBase: 150, dmgPerTier: 7 },

    // 敵の自動回復の上限(最大HPに対する割合/秒)
    enemyRegenCapPct: 0.02,

    // 敵ステータス全体への最終バフ(生成時に乗算。討伐報酬は影響を受けない)
    enemyStatBuff: { hpMax: 1.7, atk: 1.25, def: 2.0 },

    // ===== 回避・命中 =====
    dodgeCap: 75,    // 回避率の実効上限%(プレイヤー・サポーター。敵に命中/回避ステータスは無い)
    critRateCap: 100, // クリティカル率の実効上限%(プレイヤー・サポーター)

    // ===== サポーター =====
    // 装備不可・カスタマイズ不可の代わりに素の性能が高い設計。
    //   hp/atk/def : 主人公ステータスへの乗算
    //   growth     : 成長係数 — hp/atk/def が ×(1+growth×(lv-1))。例:0.01でlv100時約2倍(0=現行連動のみ)
    //   atkSpd/critRate/critDmg : サポーター自身の副ステータス
    //   gearEq     : 装備相当の補正(係数と乗算 + 副ステータス加算)
    //   dmgTaken   : 常時被ダメ軽減(0.8 = 20%カット)
    //   hate       : 開始ヘイト値。被弾率 = hate/(両者のhate合計) — 値が大きいほど盾
    //   hatePerAtk : 攻撃1回ごとのヘイト上昇(両側が増えてshareが動く)
    //   playerHateStart : このサポーター同行時のプレイヤー開始ヘイト
    //     省略時は hate と同値 → 開始share 50/50。0ならサポーター100%スタート
    //   partyRegen : 主人公への回復(最大HP%/秒)
    //   ab         : アビリティ威力・持続時間(説明文もこの値から生成される)
    //     guardian: slamPct=攻撃倍率% bulwarkPct=被ダメカット% bulwarkSec=軽減秒数 provokeSec=挑発秒数
    //     cleric  : healPct=回復% blessingPct=与ダメ+% blessingSec=付与秒数 smitePct=攻撃倍率%
    //   abDef      : アビリティ個別調整(cd=秒 uses=回数 rec=発動後硬直秒)
    supporter: {
        guardian: {
            hp: 1.3, atk: 0.55, def: 2.3, dmgTaken: 0.8, hate: 20, hatePerAtk: 4, playerHateStart: 0, growth: 0,
            atkSpd: 0.9, critRate: 5, critDmg: 50,
            gearEq: { hp: 1.4, atk: 1.2, def: 1.4, critRate: 10, critDmg: 40, dodge: 5 },
            ab: { slamPct: 300, bulwarkPct: 50, bulwarkSec: 8, provokeSec: 10 },
            abDef: {
                s_provoke: { cd: 14, uses: 2, rec: 1.5 },
                s_bulwark: { cd: 14, uses: 2, rec: 1.5 },
                s_slam:    { cd: 8,  uses: 4, rec: 0.75 },
            },
        },
        cleric: {
            hp: 0.85, atk: 0.7, def: 1.0, dmgTaken: 0.9, partyRegen: 1.0, hate: 5, hatePerAtk: 1, playerHateStart: 5, growth: 0,
            atkSpd: 0.8, critRate: 5, critDmg: 50,
            gearEq: { hp: 1.2, atk: 1.3, def: 1.2, critRate: 10, critDmg: 40, dodge: 10 },
            ab: { healPct: 35, blessingPct: 20, blessingSec: 10, smitePct: 150 },
            abDef: {
                s_heal:     { cd: 16, uses: 2, rec: 2 },
                s_blessing: { cd: 16, uses: 1, rec: 0.5 },
                s_smite:    { cd: 8,  uses: 4, rec: 0.75 },
            },
        },
    },

    // ===== 敵ランク・成長倍率 =====
    //   elite/guardian/sboss : そのランクへのステータス乗算(eliteのrewardはEXP/GOLD倍率)
    //   floorDiv : 敵HPのフロア伸び = floor/floorDiv(小さいほど序盤からHPが伸びる)
    //   ngPlus   : NG+1周毎の強化率(stat=ステータス reward=報酬)
    enemyRank: {
        elite:    { hp: 1.6, atk: 1.4, def: 1.4, atkSpd: 1.15, reward: 2.2 },
        guardian: { hp: 1.5, atk: 1.3, def: 1.3, critRate: 1.1, critDmg: 1.2 },
        sboss:    { hp: 6, atk: 2, def: 2, critRate: 1.1, critDmg: 1.3 },
        floorDiv: 3,
        ngPlus: { stat: 0.3, reward: 0.15 }, // 廃止: 週毎強化はngPlusFloor方式に置換わり未使用
    },

    // ===== 敵モッド =====
    // 敵にランダム付与される特殊モッドの強さ。
    //   burningPct/volatilePct はプレイヤー最大HPに対する割合
    //   ※モッドの説明文は固定テキストのため、値を変えても表示は変わりません
    enemyMods: {
        burningPct: 0.03,        // 被弾毎に+3%
        volatilePct: 0.08,       // 撃破時に8%爆発
        frenzyAtkSpd: 1.35,      // 敵攻撃速度×1.35
        vampiricVamp: 8,         // 敵吸血+8
        regeneratingRegen: 0.01, // 敵リジェネ毎秒1%
        armoredDef: 1.6,         // 敵DEF×1.6
    },

    // ===== 経済(経験値/ゴールド) =====
    //   expDiv   : 敵ステータス合計→EXPの圧縮率(小さいほどEXPが多い)
    //   lvlBonus : 敵lv毎のEXP加算率
    //   expCap   : 1匹のEXP上限
    //   goldMult : ゴールド = EXP×この値(expDivとセットで調整すること)
    economy: { expDiv: 200, lvlBonus: 0.1, expCap: 1000000, goldMult: 15 },

    // ===== レベルアップ =====
    //   picks        : 3択それぞれの上昇値
    //   defIronWill  : Iron Will習得時のdef pick値
    //   healPct      : レベルアップ時のHP回復%
    //   nAtkChance   : nAtkが3択に混ざる確率(0-1) / nAtkCap : 累積上限
    //   thornsCap    : thorns累積上限 / rerollBase : リロール費用(回数毎に加算)
    levelUp: {
        picks: { hp: 12, atk: 10, def: 10, atkSpd: 3.5, vamp: 0.7, critDmg: 8, thorns: 0.15, nAtk: 5 },
        defIronWill: 10,
        healPct: 20,
        nAtkChance: 0.2, nAtkCap: 200,
        thornsCap: 10,
        rerollBase: 50,
    },

    // ===== クラス基礎倍率 =====
    // 初期ステータスへの乗算。強化したいクラスの値を上げる
    classes: {
        warrior: { hp: 1.25, atk: 1.1,  def: 1.2,  atkSpd: 1 },
        mage:    { hp: 0.85, atk: 1.15, def: 0.9,  atkSpd: 1 },
        rogue:   { hp: 0.9,  atk: 1.05, def: 0.95, atkSpd: 1.3 },
        lancer:  { hp: 1.0,  atk: 1.08, def: 1.05, atkSpd: 1.2 },
        paladin: { hp: 1.3,  atk: 0.95, def: 1.25, atkSpd: 0.95 },
    },

    // ===== アビリティ(プレイヤー) =====
    //   basePower  : 全アビリティ威力の基礎倍率(0.35 = 元の35%)
    //   rankStep   : 強化1段毎の威力加算 / maxRank : 強化上限 / apPerClass : 強化P
    //   cdrCap     : CDR上限% / cdFloorSec : クールダウン最短秒 / cdMult : 全CD乗算
    ability: {
        basePower: 0.35, rankStep: 0.2, maxRank: 5, apPerClass: 10,
        cdrCap: 50, cdFloorSec: 0.5, cdMult: 1,
    },

    // ===== その他 =====
    misc: {
        victoryHealPct: 20,  // 敵撃破毎のHP回復%
        critDmgCap: 400,     // プレイヤーcritDmg%上限
        enemyAtkSpdCap: 2.5, // 敵攻撃速度の上限
    },

    // ===== ログインボーナス =====
    //   dailyCrystals        : 1日1回の付与量(端末のローカル日付基準)
    //   streakDays           : 連続ログインボーナスの到達日数
    //   streakBonusCrystals  : streakDays ちょうどに到達した時だけ daily に追加される量
    //     連続8日目以降では追加されず、1日欠かしてstreakが1に戻った後の再到達では再度付く
    loginBonus: { dailyCrystals: 50, streakDays: 7, streakBonusCrystals: 100 },

    // ===== 装備affix範囲(全キー列挙) =====
    //   min/max : 値の抽選範囲 / w : 抽選の重み(大きいほど出やすい)
    //   hpRegen    : 単体REGEN(通常affix。旧TRIALペア行もここに合流)
    //   trialRegen : hpTradeDmg(TRIAL)のペアaffix(<50%ゲート・抽選対象外)
    affixRanges: {
        atkPct:    { min: 4,  max: 10, w: 3 },
        hpPct:     { min: 5,  max: 12, w: 3 },
        defPct:    { min: 5,  max: 12, w: 2 },
        atkSpd:    { min: 3,  max: 8,  w: 2 },
        vamp:      { min: 1,  max: 3,  w: 2 },
        critRate:  { min: 1,  max: 4,  w: 2 },
        critDmg:   { min: 5,  max: 25, w: 2 },
        penPct:    { min: 1,  max: 5,  w: 1 },
        thorns:    { min: 0.1,max: 0.3,w: 1 },
        dodge:     { min: 2,  max: 6,  w: 1 },
        goldFind:  { min: 8,  max: 20, w: 1 },
        expFind:   { min: 8,  max: 20, w: 1 },
        cdr:       { min: 4,  max: 12, w: 1 },
        abRegen:   { min: 2,  max: 6,  w: 1 },
        abDmg:     { min: 3,  max: 9,  w: 1 },
        burst:       { min: 2,    max: 5,  w: 0.35 },
        fullHpDmg:   { min: 15,   max: 35, w: 0.35 },
        lowHpDmg:    { min: 10,   max: 26, w: 0.35 },
        attackInvuln:{ min: 1,    max: 3,  w: 0.35 },
        hpTradeDmg:  { min: 8,    max: 20, w: 0.35 },
        hpRegen:     { min: 0.25, max: 0.75, w: 1 },  // 通常affix(単体REGEN)
        trialRegen:  { min: 0.3,  max: 2 },          // hpTradeDmg(TRIAL)のペア(抽選対象外・w不要)
        bloodOath:   { min: 0.05, max: 0.13,w: 0.35 },
        normAtkPct:  { min: 2,    max: 4,  w: 1 },
        opener:      { min: 15,   max: 45, w: 0.35 },
        siphon:      { min: 0.3,  max: 1.2,w: 0.35 },
        flourish:    { min: 10,   max: 25, w: 0.35 },
        hunterMark:  { min: 1,    max: 3,  w: 0.35 },
        critHeal:    { min: 2,    max: 8,  w: 0.35 },
        thornViper:  { min: 0.5,  max: 2,  w: 0.35 },
        vampThorns:  { min: 7,    max: 25, w: 0.35 },
        healSurge:   { min: 14,   max: 28, w: 0.35 },
        warded75:    { min: 10,   max: 20, w: 0.35 },
        fury75:      { min: 7,    max: 17, w: 0.35 },
        rapidRegen:  { min: 0.05, max: 0.2,w: 0.35 },
        vengeance:   { min: 10,   max: 40, w: 0.35 },
        bleeder:     { min: 8,    max: 20, w: 0.35 },
        hateGain:    { min: 20,   max: 50, w: 0.35 },
        hateDmg:     { min: 5,    max: 25, w: 0.35 },
        resonate:    { min: 5,    max: 12, w: 0.35 }, // RSON: 敵強化1個毎の+X%ダメ(合計はprocCaps.resonateでcap)
        secretAtk:   { min: 2,    max: 2,  w: 1 },   // 隠し: 表示されない+2%通常攻撃
    },

    // ===== 装備ドロップ・レベル =====
    //   lvlPerFloor/lvlBase/lvlSpread : 装備レベル帯
    //     最大lv = floor*lvlPerFloor + lvlBase、最小lv = 最大lv - lvlSpread
    //     既定(5/0/4) → floor1でLv1-5、floor20でLv96-100(敵レベル式と同じ伸び)
    //     「フロア毎にどのレベル帯の装備が出るか」はここで調整
    //   rarity        : レアリティ排出率(変更したいキーだけ書けばOK)
    //   statRolls     : レア度別のステータス抽選回数
    //   statRollCaps  : 上限超過ロールの制限(上振れ抑制)
    //   attributeRoll : 属性確率 damage=武器率 / defense=防具の累積閾値(damage以上必須) / 残り=MagicStone
    //     例 {damage:0.4, defense:0.85} → 武器40%・防具45%・MS15%
    loot: {
        lvlPerFloor: 1, lvlBase: 3, lvlSpread: 3,
        rarity: { Common: 0.7, Uncommon: 0.2, Rare: 0.04, Epic: 0.03, Legendary: 0.02, Heirloom: 0.01 },
        statRolls: { Common: 2, Uncommon: 3, Rare: 4, Epic: 5, Legendary: 6, Heirloom: 8 },
        statRollCaps: { Common: 3, Uncommon: 4, Rare: 5, Epic: 6, Legendary: 7, Heirloom: 9 },
        attributeRoll: { damage: 0.40, defense: 0.85 },
    },

    // ===== 装備ステータス量 =====
    //   hpBase等      : ステータス基礎量(実際は ×0.5〜1.5 の乱数)
    //   caps          : 1ロールで出うる上限(超過時は制限+再抽選)
    //   gearScaleFloor/Cap : 装備lv→ステータス伸び係数の上下限
    //   affixCount    : レア度別のaffix付与数
    //   heirloomAffixMult : Heirloomのaffix値倍率
    //   valueMults    : 売価係数(ステータス種別毎/affix/最終倍率)
    gearStats: {
        hpBase: 40, atkDefBase: 16, atkSpdBase: 3, crVampBase: 2,
        caps: { atkSpd: 15, vamp: 8, critRate: 10 },
        // critDmgだけはレベルスケーリングせず、基礎ステータスもaffixも1行5-25%に固定
        critDmgRoll: { min: 5, max: 25 },
        gearScaleFloor: 1.1, gearScaleCap: 2,
        affixCount: { Rare: 1, Epic: 2, Legendary: 3, Heirloom: 4 },
        heirloomAffixMult: 1.5,
        // slowアフィックス(敵攻撃速度低下)の装備合計キャップ%。値の抽選テーブルは
        // equipment.js AFFIXES の valueWeights(1:18,2:22,3:16,4:14,5:12,6:10,7:6,8:2)
        slowCap: 55,
        // superアフィックス独立抽選の確率%。通常アフィックス枠を消費しない別枠
        superAffixChance: 1,
        valueMults: { atkDef: 2.5, atkSpd: 8.33, crVamp: 20.83, affix: 25, final: 3 },
    },

    // ===== 敵レベル・成長 =====
    //   lvlPerFloor/lvlBase/lvlSpread : 敵レベル帯(装備とは別に調整可)
    //   scalingDiv : (enemyScaling-1)/この値 ×敵lv が atkSpd/crit 系の伸び
    //   atkSpdBase/critDmgBase : 敵atkSpd・critDmgの基礎値
    enemyGrowth: {
        lvlPerFloor: 1, lvlBase: 3, lvlSpread: 3,
        scalingDiv: { atkSpd: 4, critRate: 4, critDmg: 4 },
        atkSpdBase: 0.4, critDmgBase: 50,
    },

    // ===== 探索イベント =====
    //   blacksmithChance : 鍛冶屋出現率/action / challengeChance : チャレンジ部屋率
    //   weights : 抽選イベントの重み(enemy=戦闘 nothing=空振り monarch=ボス遭遇等)
    //     ※整数カウントとして扱う(0.5→1, 0.4→0)。表に無いキーは無視
    //   door    : 扉を開けた結果の重み(mimic=敵 chest=宝箱 empty=無事通過)。全0→常にempty
    //   killReq : ルーム進行に必要な撃破数の抽選重み(キー=体数、値=重み)
    //     ボス部屋(room==roomLimit)はノルマ免除。weights側の撃破可能イベントが
    //     全0の場合はソフトロック防止でノルマ自動達成扱い
    dungeonEvents: {
        blacksmithChance: 0.03, challengeChance: 0.01,
        weights: { blessing: 1, warhorn: 1, treasure: 1, enemy: 2, nothing: 4, monarch: 1 },
        door: { mimic: 1, chest: 1, empty: 1 },
        killReq: { 3: 30, 4: 50, 5: 20 },
    },

    // ===== トレジャーゴブリン (treasure goblin event) =====
    //   chance    : 探索tick毎の出現確率(確率0-1表記・0.005=0.5%)
    //   escapeSec : 逃走までの秒数  hpMult/defMult : DPSレース用の耐久倍率
    //   goldMult/expMult : 報酬倍率  superBoost : ドロップのsuper排出%への加算値
    goblin: { chance: 0.005, escapeSec: 8, hpMult: 6, defMult: 2, goldMult: 10, expMult: 5, superBoost: 9 },

    // ===== オート探索 =====
    //   plans : 前払い時間パック(min=付与分数 cost=消費クリスタル)
    //           実働時間のみ消費・ポーズ中は止まる。残り0でオート停止
    //   castMs : オートアビリティの発射間隔ms（左から順にローテーション選出）
    //   pressDelayMs : 選択パネルが出てからオートが押すまでの最低待機ms
    //   enemyBoostPct : オート探索ONの間、敵のHP/ATK/DEFを+%（全計算後の最終乗算）
    // Auto-pilot: paid rescue+auto-gear system — cost per arm, one arm
    // per day, consumed when the rescue fires once
    autoPilot: { cost: 50, fleeHpPct: 30, equipSec: 60, checkMs: 250 },
    // ===== ワード（クリスタルで装備を死亡保護） =====
    //   affixBoostPct : ワード済み装備の通常アフィックス値を+%補正（superは対象外）
    ward: { affixBoostPct: 25 },

    auto: { plans: [ { min: 10, cost: 10 }, { min: 30, cost: 25 }, { min: 60, cost: 50 }, { min: 120, cost: 100 } ], castMs: 1000, pressDelayMs: 250, enemyBoostPct: 25 },

    // ===== ウォーホーン(敵強化⇄報酬) =====
    //   maxPicks : 各ステータスの最大回数 / rewardPerPick : 1回毎の報酬+5%
    //   hpTable/sdTable : 段階毎の強化%表(hp / atk&def)
    //   hpPerPick/sdPerPick : 1回毎の強化%(hp / atk&def共通)
    //   capHp/capSd : 累積上限% — 報酬+5%/回は rewardPerPick
    warhorn: {
        rewardPerPick: 0.05,
        hpPerPick: 30, sdPerPick: 20,
        capHp: 300, capSd: 200,
        cooldownActions: 5, // 発生後この回数だけイベント抽選から外れる(連続出現防止)
    },

    // ===== クリスタル経済 =====
    //   cap : 貯蔵上限。入手は全経路1個固定・アフィックス/難易度で変動しない
    crystals: { cap: 9999 },

    // ===== 難易度ティア(全キー列挙) =====
    //   いずれかのキーを消すと既定値に戻る(部分上書きは可能)
    //   ティア名: normal hard terror abyss inferno eclipse oblivion genesis apocalypse omega
    //   hp/atkSpd/atk/def : 敵ステータス倍率 / reward : 報酬倍率
    //   dropRoll : ドロップ抽選回数 / critRate : 敵クリ率加算% / critDmg : 敵クリダメ倍率
    diffTiers: {
        normal:     { hp: 1.00, atkSpd: 1.00, atk: 1.00, def: 1.00, reward: 1.00, dropRoll: 3, critRate: 0,  critDmg: 1.00 },
        hard:       { hp: 1.15, atkSpd: 1.10, atk: 1.05, def: 1.10, reward: 1.15, dropRoll: 3, critRate: 2,  critDmg: 1.05 },
        terror:     { hp: 1.25, atkSpd: 1.15, atk: 1.10, def: 1.15, reward: 1.30, dropRoll: 3, critRate: 4,  critDmg: 1.10 },
        abyss:      { hp: 1.40, atkSpd: 1.20, atk: 1.25, def: 1.20, reward: 1.45, dropRoll: 3, critRate: 6,  critDmg: 1.15 },
        inferno:    { hp: 1.50, atkSpd: 1.25, atk: 1.30, def: 1.25, reward: 1.60, dropRoll: 2, critRate: 8,  critDmg: 1.20 },
        eclipse:    { hp: 1.60, atkSpd: 1.30, atk: 1.40, def: 1.30, reward: 1.75, dropRoll: 2, critRate: 10, critDmg: 1.25 },
        oblivion:   { hp: 1.80, atkSpd: 1.30, atk: 1.50, def: 1.35, reward: 1.90, dropRoll: 2, critRate: 12, critDmg: 1.30 },
        genesis:    { hp: 2.00, atkSpd: 1.50, atk: 1.60, def: 1.40, reward: 2.05, dropRoll: 2, critRate: 14, critDmg: 1.35 },
        apocalypse: { hp: 2.30, atkSpd: 1.60, atk: 1.80, def: 1.45, reward: 2.20, dropRoll: 2, critRate: 16, critDmg: 1.40 },
        omega:      { hp: 2.60, atkSpd: 1.75, atk: 2.00, def: 1.50, reward: 2.40, dropRoll: 2, critRate: 20, critDmg: 1.50 },
    },

    // ===== 鍛冶屋 =====
    //   goldTiers : ゴールド強化の段階表(cost=価格G pct=強化率)
    //   wardCost  : ワード付与のクリスタル価格
    //   rankUpCost : クリスタルレベル強化の初回価格 / rankUpCostStep : 1回毎の価格上昇
    //   levelUpMax: 1アイテムのクリスタル強化上限 / levelUpPct : 1回のlv上昇率
    //   levelUpMinGain/levelUpMaxGain : 1回のlv上昇量の下限/上限
    smith: {
        goldTiers: [ { cost: 10000, pct: 1 / 10 }, { cost: 25000, pct: 1 / 8 }, { cost: 50000, pct: 1 / 6 }, { cost: 100000, pct: 1 / 4 }, { cost: 500000, pct: 1 / 2 } ],
        wardCost: 50, rankUpCost: 10, rankUpCostStep: 5,
        levelUpMax: 5, levelUpPct: 0.25, levelUpMinGain: 5, levelUpMaxGain: 50,
        // 合成: レアリティ毎の費用(gold) / 打ち直し費用 / 合成済みクリスタル上限ボーナス
        fusionCost: { Rare: 10000000, Epic: 25000000, Legendary: 50000000, Heirloom: 100000000 },
        reforgeCost: 100000000,
        fusedBonusLevels: 5,
    },

    // ===== 敵出現率 =====
    //   elite   : 通常敵がエリート化する確率 / crystal : クリスタルドロップ敵
    spawn: { elite: 0.12, crystal: 0.04 },

    // ===== 構造・上限 =====
    //   ※floorLimitはNG+サイクル(10階毎)で伸長。旧セーブの初期値200のみロード時に再計算される
    //   floorLimit : NG+開始フロア(100=OMEGA到達点。以降10階毎にNG+1) / roomLimit : 1Fの部屋数
    //   bossEvery  : N階毎のステージボス(10の倍数のみ) / levelCap : プレイヤーlv上限
    limits: { floorLimit: 100, roomLimit: 10, bossEvery: 10, levelCap: 150 },

    // ===== 処理間隔 =====
    //   eventMs : 探索イベント抽選の間隔ms / abilityMs : アビリティCD回復tick
    //   counterMs : プレイ時間カウンタ
    tick: { eventMs: 500, abilityMs: 200, counterMs: 1000 },

    // ===== 経験値曲線 =====
    //   次レベル必要量 += floor(expMax*growth + flat - expMax)。capLv到達後はincCap固定
    //   growth 1.12: 実測simで floor20~35 / floor100~82 (実プレイは+追加EXP源でやや高い)。
    //   1.1 だと floor100 で lvl95+ になり終盤レベルが過剰に伸びた (2025-07 実測調整)
    expCurve: { growth: 1.12, flat: 100, incCap: 1000000 },

    // ===== レベル毎の自動成長 =====
    lvlGain: { hp: 4, atk: 2, def: 2, atkSpd: 0.15, critRate: 0.1, critDmg: 0.25 },

    // ===== NG+ フロア強化 =====
    //   cap超過nフロアで (1+rate)^n を敵hpMax/atk/defに乗算(複利)
    //   (n=1: hp x1.05 / n=2: x1.1025 / n=10: x1.63)
    //   敵レベル・装備ドロップはcap時点で凍結、報酬も増えない純粋耐久構造
    ngPlusFloor: { hp: 0.05, atk: 0.025, def: 0.025 },

    // ===== 初期ステータス配分(新規作成時) =====
    //   points : 割り振りポイント / *Per : 1ptあたり上昇量 / atkSpdBase+Per : 攻速式
    init: { points: 20, hpPer: 50, atkPer: 10, defPer: 10, atkSpdBase: 0.4, atkSpdPer: 0.02 },

    // ===== 祝福の像 =====
    //   cost式 : blessing * (costScale * blessing * costRate) + costBase
    //   gains  : 1回で得られるボーナス(永久蓄積)
    blessing: {
        costBase: 750, costScale: 500, costRate: 0.5,
        gains: { hp: 10, atk: 8, def: 8, atkSpd: 3, vamp: 0.5, critRate: 1, critDmg: 6 },
    },

    // ===== 宝箱 =====
    //   重み mimic=ミミック / equip=装備 / gold=金貨 / empty=空っぽ
    //   goldMin/Max : 金貨量(×フロア数)
    chest: { mimic: 1, equip: 1, gold: 1, empty: 1, goldMin: 50, goldMax: 500 },

    // ===== チャレンジ部屋 =====
    //   statBoost : モナークの強化倍率 / skip : 報酬としてのスキップ戦闘数(キルクォータに消費)
    challenge: { statBoost: 1.33, skip: 10 },

    // ===== スキル(新規作成時の選択肢)効果値 =====
    // 説明文(cc.skill.*)もこの値から生成されるので整合が保たれる
    skills: {
        remnantRazor: { dmg: 20, curHp: 2 },       // 与dmg+%, 敵現在HP%追加
        titansWill:   { hpMax: 6 },                // 自最大HP%追加dmg
        devastator:   { dmg: 40, spd: 30 },        // dmg+% / 基礎攻速-%
        rampager:     { atk: 5 },                  // 攻撃毎にATK+
        bladeDance:   { spd: 5 },                  // 命中毎に攻速+%(上限突破)
        paladinsHeart:{ red: 25 },                 // 被dmg-%軽減
        aegisThorns:  { ref: 20 },                 // 被dmg%反射
        bloodTithe:   { cost: 2, heal: 6 },        // 攻撃コスト自HP% / 被dmg時回復%
        // secondWind/adrenaline の無敵秒は invuln セクション、ironWill の lvup DEF+ は levelUp.defIronWill
        adrenaline:   { thresh: 30, spd: 40, dmg: 20 },
        executioner:  { thresh: 66, dmg: 33 },     // 敵HP%以下にdmg+%
        glassCannon:  { dmg: 35, hp: 25 },         // dmg+% / 最大HP-%
        ironWill:     { thresh: 80, red: 30 },     // HP%以下で被dmg-%軽減
        momentum:     { dmg: 3, max: 20 },         // 連続命中毎+%(最大スタック)
        leechLord:    { heal: 5, dmg: 5 },         // 命中で最大HP%回復 + dmg+%
    },

    // ===== 石化(mage Petrify) =====
    //   stacks : 石化に必要な蓄積 / sec : 石化秒数 / dmgTaken : 石化中被dmg+%
    //   castStacks : 発動毎の蓄積 / linkSec : 通常攻撃でも蓄積できる猶予秒
    petrify: { stacks: 5, sec: 4, dmgTaken: 25, castStacks: 2, linkSec: 15 },

    // ===== アビリティ固有機構 =====
    //   executeBelow : Execute強化発動の敵HP%閾値 / cutsHits : Thousand Cutsのhit数
    mech: { executeBelow: 30, cutsHits: 7 },

    // ===== 吸血(vamp) =====
    //   実効吸収% = min(vamp, statCap) / div、pctCap%上限
    vamp: { statCap: 500, div: 20, cap: 25 },

    // ===== 無敵 =====
    //   attackCap : PHASE affixの最大秒 / piercePct : 最大HP%以上の一撃は無敵貫通
    //   adrenalineSec/secondWindSec : スキル無敵秒
    invuln: { attackCap: 3, piercePct: 10, adrenalineSec: 6, secondWindSec: 8 },

    // ===== アビリティ個別調整(全アビリティ列挙) =====
    //   cd=チャージ回復秒 / uses=スタック数 / rec=発動後硬直秒
    //   lvl=解放レベル / vals=説明文{0}{1}の元となる効果値(説明文はここから自動生成)
    //   hate=発動時のヘイト上昇量(プレイヤーhate加算。防御/挑発系は高め)
    abilityOverrides: {
        // ===== Warrior =====
        cleave:         { cd: 3.2, uses: 4, rec: 0.75,  lvl: 1,  vals: [260], hate: 3 },
        temporal_snare: { cd: 6,   uses: 3, rec: 1, lvl: 8,  vals: [150, 50], hate: 2 },
        shield_wall:    { cd: 5.5, uses: 2, rec: 1,    lvl: 5,  vals: [25, 25], hate: 9 },
        warcry:         { cd: 5,   uses: 3, rec: 1,    lvl: 12, vals: [35], hate: 4 },
        undying_oath:   { cd: 6.5, uses: 2, rec: 1.25, lvl: 20, vals: [100, 3], hate: 6 },
        execute:        { cd: 7.5, uses: 2, rec: 1.25, lvl: 25, vals: [220, 550], hate: 6 },
        // ===== Mage =====
        fireball:       { cd: 3.5, uses: 4, rec: 0.75, lvl: 1,  vals: [350], hate: 4 },
        petrify:        { cd: 6,   uses: 3, rec: 1, lvl: 8,  vals: [150], hate: 3 },
        flame_nova:     { cd: 4,   uses: 3, rec: 0.75, lvl: 5,  vals: [200, 15], hate: 4 },
        frostbolt:      { cd: 4,   uses: 3, rec: 0.75, lvl: 12, vals: [180, 35], hate: 3 },
        stasis:         { cd: 8,   uses: 2, rec: 1.25, lvl: 15, vals: [95], hate: 2 },
        mana_shield:    { cd: 5.5, uses: 3, rec: 1,    lvl: 25, vals: [45], hate: 7 },
        // ===== Rogue =====
        backstab:        { cd: 3.2, uses: 4, rec: 0.75, lvl: 1,  vals: [350], hate: 2 },
        fan_of_knives:   { cd: 3.8, uses: 5, rec: 0.75, lvl: 1,  vals: [180, 30], hate: 4 },
        venom_dagger:    { cd: 4.8, uses: 3, rec: 1, lvl: 5,  vals: [120, 12.5], hate: 4 },
        godspeed:        { cd: 7,   uses: 2, rec: 1.25, lvl: 12, vals: [100], hate: 1 },
        deadly_precision:{ cd: 5,   uses: 2, rec: 1, lvl: 18, vals: [300, 30], hate: 2 },
        thousand_cuts:   { cd: 6,   uses: 5, rec: 1, lvl: 25, vals: [70], hate: 5 },
        // ===== Lancer =====
        impale:        { cd: 3.2, uses: 4, rec: 0.75, lvl: 1,  vals: [300], hate: 4 },
        dragon_thrust: { cd: 3.8, uses: 4, rec: 0.75, lvl: 1,  vals: [220, 40], hate: 4 },
        afterimage:    { cd: 5.5, uses: 3, rec: 1, lvl: 8,  vals: [100, 30, 50], hate: 2 },
        sky_piercer:   { cd: 6.5, uses: 2, rec: 1.25, lvl: 5,  vals: [280], hate: 5 },
        dragon_roar:   { cd: 5,   uses: 3, rec: 1, lvl: 15, vals: [180, 40], hate: 7 },
        dragon_fall:   { cd: 8,   uses: 2, rec: 1.25,  lvl: 25, vals: [450], hate: 6 },
        // ===== Paladin =====
        holy_strike:      { cd: 3.5, uses: 4, rec: 0.75, lvl: 1,  vals: [240, 8], hate: 4 },
        judgment_counter: { cd: 6,   uses: 2, rec: 1,    lvl: 15, vals: [200, 30], hate: 8 },
        thorns_nova:      { cd: 5.5, uses: 3, rec: 1, lvl: 10, vals: [150, 50], hate: 7 },
        aegis_oath:       { cd: 6,   uses: 2, rec: 1,    lvl: 12, vals: [30, 50], hate: 9 },
        divine_judgement: { cd: 7.5, uses: 2, rec: 1.25, lvl: 20, vals: [300, 500], hate: 6 },
        sanctuary:        { cd: 8,   uses: 2, rec: 1.25, lvl: 25, vals: [30, 20, 40], hate: 9 },
    },

    // ===== 回復サージ(healSurge affix) =====
    //   windowSec : 回復後に次撃強化が残る秒数
    surge: { windowSec: 5 },

    // ===== 装備効果の実効上限 =====
    //   nAtk/abDmg/vengeance : 該当affixの合計%上限 / pen : DEF貫通%上限
    //   burstStacks : BURST蓄積上限 / hunterStacks : MARK連続命中上限
    //   afterimageMax : Afterimageの最大連鎖数
    procCaps: { nAtk: 200, abDmg: 40, vengeance: 40, pen: 90, burstStacks: 5, hunterStacks: 20, afterimageMax: 10, guard: 25, critGuard: 75, hpRegen: 3, trialRegen: 3, resonate: 60 },

    // ===== ヘイト(敵の攻撃対象) =====
    //   両者のhate値が戦闘中に増え続け、被弾率 = hate/(合計) で100%に正規化される。
    //   値自体に上限は無い(インフレしてもshareだけが動く)。
    //   base      : プレイヤー開始ヘイト(0 = 最初はサポーター/敵の自由攻撃)
    //   normalAtk : プレイヤー通常攻撃1回ごとのヘイト上昇
    hate: { base: 0, normalAtk: 1 },

    // ===== ダメージ乱数 =====
    //   全攻撃ダメージに掛かる乱数幅(min 〜 min+range)。プレイヤー・敵共通
    dmgRoll: { min: 0.9, range: 0.2 },

    // ===== プレイヤー攻撃速度 =====
    //   cap : 攻速の実効上限 / floor : 下限(0以下は攻撃不能化するため必須)
    playerAtkSpd: { cap: 3, floor: 0.1 },

    // ===== 祝福イベントの抽選 =====
    //   offer : 祝福の申し出(ゴールド消費) / nothing : 空振り(フレーバー文のみ)
    blessingSplit: { offer: 1, nothing: 1 },

    // ===== 派生エフェクト係数 =====
    //   burstFrag : BURST蓄積1段あたりの破片dmg% / thornAtkDiv : THORN反射のATK除数
    procFx: { burstFrag: 10, fullHpThreshold: 70, thornAtkDiv: 10, poisonChance: 33, durabilityDecay: 2, moodyDownDiv: 4, moodyTakenDiv: 5 },
};

// ゲームコードは globalThis.BAL 経由で読む。
// balance.js が未ロードでも、各所のフォールバックで初期値に戻るので安全。
globalThis.BAL = BALANCE;
