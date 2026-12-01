// ========== Achievements (special feats) ==========
// Meta-progression: player.achv = { unlocked: {id: true}, stats: {key: n}, run: {streak} }
// Stats persist across runs (progressReset does not touch player.achv).
// Track cumulative events with achvTrack(key, n) / achvFlag(key).
// Conditions may also read live player/dungeon state.
//
// Most achievements here are SPECIAL FEATS: they require an unusual
// condition (untouchable kills, reflect finishers, speed kills, feats of
// mortality...), not just "do X N times".

const achvStore = () => {
    player.achv = player.achv || { unlocked: {}, stats: {} };
    player.achv.unlocked = player.achv.unlocked || {};
    player.achv.stats = player.achv.stats || {};
    player.achv.run = player.achv.run || { streak: 0, streakMax: 0 };
    return player.achv;
};
const _astat = (k) => (p) => ((p.achv && p.achv.stats && p.achv.stats[k]) || 0);
const L = (o) => (typeof LANG !== "undefined" && LANG === "ja" && o.ja) ? o.ja : o.en;

const ACHV_CATS = {
    feat:    { ic: "fa-medal",               name: { en: "Feats",       ja: "偉業" } },
    boss:    { ic: "fa-crown",               name: { en: "Bosses",      ja: "ボス" } },
    foe:     { ic: "fa-bug",                 name: { en: "Foes",        ja: "敵" } },
    skill:   { ic: "fa-wand-magic-sparkles", name: { en: "Skills",      ja: "技" } },
    cls:     { ic: "fa-user-astronaut",      name: { en: "Classes",     ja: "クラス" } },
    floor:   { ic: "fa-layer-group",         name: { en: "Depth",       ja: "深淵" } },
    death:   { ic: "fa-skull-crossbones",    name: { en: "Mortality",   ja: "死" } },
    econ:    { ic: "fa-shop",                name: { en: "Trade",       ja: "交易" } },
    item:    { ic: "fa-box-open",            name: { en: "Loot",        ja: "戦利品" } },
    time:    { ic: "fa-hourglass-half",      name: { en: "Time",        ja: "時" } },
    gold:    { ic: "fa-coins",               name: { en: "Wealth",      ja: "富" } },
    crystal: { ic: "fa-gem",                 name: { en: "Crystals",    ja: "クリスタル" } },
};

const ACHV = [];
const _a = (id, cat, name, desc, reward, done, prog, ic) =>
    ACHV.push({ id, cat, name, desc, reward: reward || 0, done, prog, ic: ic || (ACHV_CATS[cat] && ACHV_CATS[cat].ic) || "fa-medal" });

// Milestone family: cumulative-stat thresholds. `get` is (player)=>number.
const ms = (prefix, cat, get, vals, nameFn, descFn, ic, rewFn) =>
    vals.forEach(v => _a(`${prefix}_${v}`, cat, nameFn(v), descFn(v), rewFn ? rewFn(v) : 0,
        p => get(p) >= v, p => [Math.min(get(p), v), v], ic));
const _statGet = (k) => (p) => _astat(k)(p);
const _statMax = (k) => (p) => _astat(k)(p); // same getter; max is recorded at event time

// =====================================================================
// FEAT — special kill-condition families
// Each family shares a special CONDITION; only the count differs.
// =====================================================================
ms("clean_kill", "feat", _statGet("clean_kill"),
    [1, 10, 50, 200],
    v => ({ en: `Untouchable x${v}`, ja: `無傷の勝利 ×${v}` }),
    v => ({ en: `Slay ${v} enemies without taking any damage in the fight.`, ja: `1戦もダメージを受けずに敵を${v}体倒す。` }),
    "fa-shield-halved", v => v >= 50 ? 5 : 0);

ms("clean_streak", "feat", _statGet("clean_streak"),
    [5, 10, 25],
    v => ({ en: `Untouchable Streak ${v}`, ja: `無傷連勝 ${v}` }),
    v => ({ en: `Chain ${v} damage-free kills in a row.`, ja: `ノーダメージ撃破を${v}連続で決める。` }),
    "fa-fire", v => v >= 25 ? 5 : 0);

ms("lowhp_kill", "feat", _statGet("lowhp_kill"),
    [1, 10, 50],
    v => ({ en: `Last Stand ${v}`, ja: `土壇場 ${v}` }),
    v => ({ en: `Slay ${v} enemies while below 10% HP.`, ja: `HP10%以下で敵を${v}体倒す。` }),
    "fa-heart-pulse", v => v >= 50 ? 3 : 0);

ms("desperate_kill", "feat", _statGet("desperate_kill"),
    [1, 10],
    v => ({ en: `Edge of Death ${v}`, ja: `死線 ${v}` }),
    v => ({ en: `Slay ${v} enemies while below 5% HP.`, ja: `HP5%以下で敵を${v}体倒す。` }),
    "fa-skull", v => 5);

ms("oneshot", "feat", _statGet("oneshot"),
    [1, 10, 50],
    v => ({ en: `One-shot ${v}`, ja: `一撃必殺 ×${v}` }),
    v => ({ en: `Kill ${v} enemies with your very first hit.`, ja: `一撃目で敵を${v}体倒す。` }),
    "fa-bolt", v => v >= 50 ? 3 : 0);

_a("oneshot_boss", "feat", { en: "Boss Roller", ja: "ボス一撃" },
    { en: "Kill a stage boss with a single hit.", ja: "ステージボスを一撃で倒す。" }, 10,
    _statGet("oneshot_boss"), null, "fa-bomb");

ms("swift_kill", "feat", _statGet("swift_kill"),
    [1, 25, 100],
    v => ({ en: `Swift ${v}`, ja: `迅速 ×${v}` }),
    v => ({ en: `Slay ${v} enemies in under 10 seconds.`, ja: `10秒以内に敵を${v}体倒す。` }),
    "fa-wind");

ms("blitz_kill", "feat", _statGet("blitz_kill"),
    [1, 25],
    v => ({ en: `Blink ${v}`, ja: `電光 ×${v}` }),
    v => ({ en: `Slay ${v} enemies in under 5 seconds.`, ja: `5秒以内に敵を${v}体倒す。` }),
    "fa-bolt", v => v >= 25 ? 5 : 0);

ms("marathon_kill", "feat", _statGet("marathon_kill"),
    [1, 10],
    v => ({ en: `Marathon ${v}`, ja: `マラソン ×${v}` }),
    v => ({ en: `Win ${v} battles lasting over 3 minutes.`, ja: `3分以上かかった戦闘に${v}勝する。` }),
    "fa-hourglass-end", v => 5);

ms("unarmed_kill", "feat", _statGet("unarmed_kill"),
    [1, 50, 250],
    v => ({ en: `Bare Hands ${v}`, ja: `素手 ×${v}` }),
    v => ({ en: `Slay ${v} enemies without using any ability.`, ja: `アビリティを使わずに敵を${v}体倒す。` }),
    "fa-hand-fist");

ms("ability_kill", "feat", _statGet("ability_kill"),
    [1, 50, 250],
    v => ({ en: `Spellblade ${v}`, ja: `魔法の刃 ×${v}` }),
    v => ({ en: `Land the killing blow with an ability ${v} times.`, ja: `アビリティでとどめを刺す×${v}。` }),
    "fa-wand-sparkles");

_a("six_abilities", "feat", { en: "Full Repertoire", ja: "全技一閃" },
    { en: "Cast 6 or more abilities in a single fight.", ja: "1戦でアビリティを6回以上使用。" }, 5,
    _statGet("six_abilities"), null, "fa-layer-group");

ms("reflect_kill", "feat", _statGet("reflect_kill"),
    [1, 10, 50],
    v => ({ en: `Mirror Soul ${v}`, ja: `鏡の魂 ×${v}` }),
    v => ({ en: `Kill ${v} enemies with reflected damage.`, ja: `反射ダメージで敵を${v}体倒す。` }),
    "fa-arrow-rotate-left", v => v >= 50 ? 5 : 0);

ms("thorns_kill", "feat", _statGet("thorns_kill"),
    [1, 10, 50],
    v => ({ en: `Thorned ${v}`, ja: `茨の衣 ×${v}` }),
    v => ({ en: `Kill ${v} enemies with thorns damage.`, ja: `トゲダメージで敵を${v}体倒す。` }),
    "fa-spider", v => v >= 50 ? 5 : 0);

ms("dot_kill", "feat", _statGet("dot_kill"),
    [1, 10, 50],
    v => ({ en: `Lingering ${v}`, ja: `残滓 ×${v}` }),
    v => ({ en: `Kill ${v} enemies to a damage-over-time effect.`, ja: `継続ダメージで敵を${v}体倒す。` }),
    "fa-droplet", v => v >= 50 ? 3 : 0);

ms("petrified_kill", "feat", _statGet("petrified_kill"),
    [1, 10, 50],
    v => ({ en: `Stone Killer ${v}`, ja: `石化の刃 ×${v}` }),
    v => ({ en: `Slay ${v} enemies while they are petrified.`, ja: `石化状態の敵を${v}体倒す。` }),
    "fa-gem", v => v >= 50 ? 3 : 0);

_a("secondwind_kill", "feat", { en: "Back from Death", ja: "死からの帰還" },
    { en: "Win a fight after Second Wind saves you from lethal damage.", ja: "セカンドウィンドで致死ダメージを耐えて勝利。" }, 5,
    _statGet("secondwind_kill"), null, "fa-heart-pulse");

ms("revived_kill", "feat", _statGet("revived_kill"),
    [1, 5, 20],
    v => ({ en: `Revival Victory ${v}`, ja: `復活勝利 ×${v}` }),
    v => ({ en: `Claim ${v} victories using a revive crystal.`, ja: `復活クリスタルで${v}回勝利を収める。` }),
    "fa-hands-praying");

ms("fled_boss", "feat", _statGet("fled_boss"),
    [1, 5, 20],
    v => ({ en: `Coward's Route ${v}`, ja: `臆病者の逃亡 ×${v}` }),
    v => ({ en: `Flee from ${v} boss battles (after 60s).`, ja: `ボス戦から${v}回逃走（60秒以降）。` }),
    "fa-person-running");

// =====================================================================
// BOSS — named slayers + boss feats
// =====================================================================
const BOSS_NAMES = [
    'Zaart, the Dominator Goblin', 'Banshee, Skeleton Lord', 'Molten Spider', 'Cerberus Ptolemaios',
    'Hellhound Inferni', 'Berthelot, the Undead King', 'Slime King', 'Zodiac Cancer', 'Alfadriel, the Light Titan',
    'Tiamat, the Dragon Knight', 'Nameless Fallen King', 'Zodiac Aries', 'Llyrrad, the Ant Queen',
    'Clockwork Spider', 'Aragorn, the Lethal Wolf',
    'Naizicher, the Spider Dragon', 'Ulliot, the Deathlord', 'Ifrit', 'Shiva', 'Behemoth',
    'Blood Manipulation Feral', 'Thanatos', 'Darkness Angel Reaper', 'Zalaras, the Dragon Emperor'
];
BOSS_NAMES.forEach(nm => {
    const slug = "bosskill_" + nm.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    _a(slug, "boss",
        { en: `${nm} Slayer`, ja: `${nm} 討伐` },
        { en: `Defeat ${nm}.`, ja: `${nm}を倒す。` },
        nm.length > 20 ? 5 : 3,
        _statGet(slug), null, "fa-crown");
});

ms("clean_boss", "boss", _statGet("clean_boss"),
    [1, 10, 50],
    v => ({ en: `Flawless Guardian ${v}`, ja: `無傷の守護者 ×${v}` }),
    v => ({ en: `Defeat ${v} bosses without taking damage.`, ja: `ボスをノーダメージで${v}体倒す。` }),
    "fa-shield-halved", v => v >= 50 ? 10 : 0);

ms("boss_lowhp", "boss", _statGet("boss_lowhp"),
    [1, 10],
    v => ({ en: `Desperate Boss ${v}`, ja: `土壇場のボス ×${v}` }),
    v => ({ en: `Slay ${v} bosses while below 30% HP.`, ja: `HP30%以下でボスを${v}体倒す。` }),
    "fa-skull", v => 5);

_a("boss_secondwind", "boss", { en: "Undying Foe", ja: "不死の敵" },
    { en: "Kill a boss that survived lethal damage via its own Second Wind.", ja: "セカンドウィンドで耐えたボスを仕留める。" }, 5,
    _statGet("boss_secondwind"), null, "fa-skull-crossbones");

ms("monarch_kill", "boss", _statGet("monarch_kill"),
    [1, 10, 25],
    v => ({ en: `Monarch Hunter ${v}`, ja: `モナークハンター ×${v}` }),
    v => ({ en: `Defeat ${v} Monarchs (special bosses).`, ja: `モナーク（特別ボス）を${v}体倒す。` }),
    "fa-chess-queen", v => v >= 25 ? 10 : 0);

ms("elite_kill", "boss", _statGet("elite_kill"),
    [1, 25, 100, 500],
    v => ({ en: `Giant Slayer ${v}`, ja: `巨人殺し ×${v}` }),
    v => ({ en: `Slay ${v} Elite enemies.`, ja: `エリート敵を${v}体倒す。` }),
    "fa-user-ninja", v => v >= 500 ? 10 : 0);

ms("crystal_kill", "boss", _statGet("crystal_kill"),
    [1, 10, 50],
    v => ({ en: `Gem Finder ${v}`, ja: `宝石発見 ×${v}` }),
    v => ({ en: `Slay ${v} Crystal bearers.`, ja: `クリスタル所持敵を${v}体倒す。` }),
    "fa-gem");

// =====================================================================
// FOE — enemy modifiers / mimics
// =====================================================================
["volatile", "regenerating", "armored", "frenzy", "vampiric", "burning"].forEach(mod => {
    ms("modkill_" + mod, "foe", _statGet("modkill_" + mod),
        [1, 25],
        v => ({ en: `${mod[0].toUpperCase() + mod.slice(1)} ${v}`, ja: `${{ volatile: "爆発", regenerating: "再生", armored: "装甲", frenzy: "激昂", vampiric: "吸血", burning: "灼熱" }[mod]} ×${v}` }),
        v => ({ en: `Slay ${v} ${mod} enemies.`, ja: `${mod}の敵を${v}体倒す。` }),
        mod === "volatile" ? "fa-bomb" : "fa-bug");
});

ms("kill_mimic", "foe", _statGet("kill_mimic"),
    [1, 25],
    v => ({ en: `Mimic Bane ${v}`, ja: `ミミック退治 ×${v}` }),
    v => ({ en: `Slay ${v} Mimics.`, ja: `ミミックを${v}体倒す。` }),
    "fa-mask");

ms("mimic_clean", "foe", _statGet("mimic_clean"),
    [1, 10],
    v => ({ en: `Mimic Survivor ${v}`, ja: `ミミック生還 ×${v}` }),
    v => ({ en: `Defeat ${v} Mimics without taking damage.`, ja: `ミミックをノーダメージで${v}体倒す。` }),
    "fa-mask", v => 5);

// =====================================================================
// SKILL — passive skill feats + ability feats
// =====================================================================
const SKILL_FEATS = [
    ["sk_secondwind",   "Second Wind",      { en: "Cheated Death", ja: "死の交渉" },       { en: "Win a fight after Second Wind triggers.", ja: "セカンドウィンド発動後に勝利。" }, 5],
    ["sk_adrenaline",   "Adrenaline",       { en: "Redline", ja: "レッドライン" },          { en: "Get a kill while below 30% HP with Adrenaline.", ja: "アドレナリンでHP30%以下のまま撃破。" }, 3],
    ["sk_executioner",  "Executioner",      { en: "Headsman's Due", ja: "処刑人の報い" },   { en: "Win a 15+ hit battle with Executioner.", ja: "エクスキューショナーで15打以上の戦闘に勝利。" }, 3],
    ["sk_glasscannon",  "Glass Cannon",     { en: "Paper Tiger", ja: "紙の虎" },            { en: "Get a kill below 25% HP with Glass Cannon.", ja: "グラスキャノンでHP25%以下のまま撃破。" }, 5],
    ["sk_rampager",     "Rampager",         { en: "Warmonger", ja: "戦争屋" },              { en: "Kill an enemy with 100+ Rampager ATK stacks.", ja: "ランパージャーのATKスタック100以上で撃破。" }, 3],
    ["sk_bladedance",   "Blade Dance",      { en: "Dance of Blades", ja: "刃の舞" },        { en: "Kill an enemy with 30+ Blade Dance stacks.", ja: "ブレードダンスのスタック30以上で撃破。" }, 3],
    ["sk_momentum",     "Momentum",         { en: "Rolling Thunder", ja: "怒涛の勢い" },   { en: "Kill an enemy with 15+ Momentum stacks.", ja: "モメンタムのスタック15以上で撃破。" }, 3],
    ["sk_leechlord",    "Leech Lord",       { en: "Blood Feast", ja: "血の饗宴" },          { en: "Heal 30% of max HP in one fight with Leech Lord.", ja: "リークロードで1戦に最大HPの30%回復。" }, 3],
    ["sk_ironwill",     "Iron Will",        { en: "Iron Soul", ja: "鉄の魂" },             { en: "Take hits below 80% HP and win with Iron Will.", ja: "アイアンウィルでHP80%以下になりながら勝利。" }, 3],
    ["sk_bloodtithe",   "Blood Tithe",      { en: "Tithe of Blood", ja: "血の十字架" },     { en: "Get a kill below 95% HP with Blood Tithe.", ja: "ブラッドタイスでHP95%以下のまま撃破。" }, 3],
    ["sk_titanswill",   "Titan's Will",     { en: "Titan's Triumph", ja: "巨人の勝利" },   { en: "Deal 120% of the enemy's max HP in one fight.", ja: "1戦で敵の最大HPの120%ダメージを与える。" }, 5],
    ["sk_remnant",      "Remnant Razor",    { en: "Razor Untouchable", ja: "無傷の剃刀" }, { en: "Win without damage using Remnant Razor.", ja: "レムナントレイザーで無傷勝利。" }, 5],
    ["sk_devastator",   "Devastator",       { en: "Slow Death", ja: "緩慢なる死" },       { en: "Win a fight in under 15s with Devastator.", ja: "デバステイターで15秒以内に勝利。" }, 3],
    ["sk_paladinsheart","Paladin's Heart",  { en: "Unbroken Oath", ja: "不壊の誓い" },     { en: "Win while above 90% HP with Paladin's Heart.", ja: "パラディンズハートでHP90%以上のまま勝利。" }, 3],
    ["sk_aegisthorns",  "Aegis Thorns",     { en: "Retribution", ja: "報復" },             { en: "Kill with Aegis Thorns reflect.", ja: "イージスソーンズの反射で撃破。" }, 3],
];
// secondwind is covered by the secondwind_kill feat above; keep 15 sk_* here
SKILL_FEATS.slice(1).forEach(([id, , name, desc, rew]) =>
    _a(id, "skill", name, desc, rew, _statGet(id), null, "fa-hand-fist"));

// Ability feats: max all 6 abilities of a class (30 AP) + all-in-one-battle
["warrior", "mage", "rogue", "lancer", "paladin"].forEach(cls => {
    _a(`abmaster_${cls}`, "skill",
        { en: `${cls[0].toUpperCase() + cls.slice(1)} AP Master`, ja: `${cls} APマスター` },
        { en: `Spend all 10 ability points on ${cls} abilities.`, ja: `${cls}のアビリティポイントを全て振り分ける。` }, 10,
        p => {
            if (typeof ABILITY_AP_PER_CLASS === "undefined") return false;
            const ranks = (p.abilityRanks || {})[cls] || {};
            return Object.values(ranks).reduce((s, r) => s + (r || 0), 0) >= ABILITY_AP_PER_CLASS;
        }, null, "fa-star");
});

// =====================================================================
// CLS — class feats
// =====================================================================
["warrior", "mage", "rogue", "lancer", "paladin"].forEach(cls => {
    [50, 100, 200].forEach(f => _a(`cls_${cls}_f${f}`, "cls",
        { en: `${cls[0].toUpperCase() + cls.slice(1)} to floor ${f}`, ja: `${cls}で${f}階` },
        { en: `Reach floor ${f} playing ${cls}.`, ja: `${cls}で${f}階に到達。` },
        f >= 200 ? 10 : f >= 100 ? 5 : 0,
        p => _astat(`cls_${cls}_f${f}`)(p) >= 1, null));
});

// =====================================================================
// FLOOR — depth / NG+ / flawless floors / speedruns
// =====================================================================
// Difficulty tier clears (10)
for (let t = 0; t < 10; t++) {
    const f = (t + 1) * 20;
    _a(`tier_${t}`, "floor",
        { en: `Tier ${t + 1} Clear`, ja: `ティア${t + 1}制覇` },
        { en: `Slay the stage boss on floor ${f}.`, ja: `${f}階のステージボスを撃破。` },
        t >= 5 ? 5 : 0,
        p => { const c = (dungeon.clearedTiers || {}); return !!c[t]; }, null, "fa-flag-checkered");
}
ms("maxTier", "floor", p => p.maxDiffTier || 0, [3, 5, 7, 9],
    v => ({ en: `Tier ${v} Unlocked`, ja: `ティア${v}解放` }),
    v => ({ en: `Unlock difficulty tier ${v}.`, ja: `難易度ティア${v}を解放。` }),
    null, v => v >= 7 ? 5 : 0);

ms("maxFloor", "floor", _statGet("maxFloor"),
    [69, 133, 200, 250, 300, 400, 500],
    v => ({ en: `Delver ${v}`, ja: `探索者 ${v}` }),
    v => ({ en: `Reach floor ${v}.`, ja: `${v}階に到達。` }),
    "fa-layer-group", v => v >= 300 ? 10 : v >= 200 ? 5 : 0);

ms("ngp", "floor", _statGet("ngp"),
    [1, 3, 5, 10, 25],
    v => ({ en: `Cycle ${v}`, ja: `サイクル ${v}` }),
    v => ({ en: `Complete NG+ cycle ${v}.`, ja: `NG+サイクルを${v}回完了。` }),
    "fa-infinity", v => v >= 10 ? 10 : v >= 5 ? 5 : 0);

ms("flawless_floor", "floor", _statGet("flawless_floor"),
    [1, 5, 20, 50],
    v => ({ en: `Flawless Floor ${v}`, ja: `無傷の階層 ×${v}` }),
    v => ({ en: `Clear ${v} floors without taking damage.`, ja: `ダメージを受けずに${v}階層を踏破。` }),
    "fa-shield-halved", v => v >= 50 ? 10 : 0);

ms("noability_floor", "floor", _statGet("noability_floor"),
    [1, 5, 20],
    v => ({ en: `Pacifist Floor ${v}`, ja: `非戦闘の階層 ×${v}` }),
    v => ({ en: `Clear ${v} floors without using abilities.`, ja: `アビリティを使わずに${v}階層を踏破。` }),
    "fa-hand-fist");

ms("replays", "floor", _statGet("replays"),
    [10, 100],
    v => ({ en: `Loop ${v}`, ja: `ループ ×${v}` }),
    v => ({ en: `Complete ${v} Floor Replay loops.`, ja: `フロアリプレイを${v}周する。` }),
    "fa-rotate");

// Speedruns: first-reach floor within a run-time budget
[["ft_50", 50, 1800, 3], ["ft_100", 100, 5400, 5], ["ft_200", 200, 14400, 10]].forEach(([key, f, secs, rew]) =>
    _a(`speed_${f}`, "floor",
        { en: `Speedrun ${f}`, ja: `${f}階速攻` },
        { en: `Reach floor ${f} within ${Math.round(secs / 60)} minutes of a run.`, ja: `ラン開始から${Math.round(secs / 60)}分以内に${f}階に到達。` },
        rew,
        p => { const t = _astat(key)(p); return t > 0 && t <= secs; },
        p => { const t = _astat(key)(p); return t > 0 ? [Math.min(t, secs), secs] : [0, secs]; },
        "fa-flag-checkered"));

// =====================================================================
// DEATH — feats of mortality
// =====================================================================
ms("maxDeathFloor", "death", _statGet("maxDeathFloor"),
    [50, 100, 200],
    v => ({ en: `Fallen at ${v}`, ja: `${v}階で転落` }),
    v => ({ en: `Die on floor ${v} or deeper.`, ja: `${v}階以深で死亡する。` }),
    "fa-skull-crossbones", v => v >= 200 ? 3 : 0);

_a("died_f1", "death", { en: "Floor One Casualty", ja: "1階の犠牲者" },
    { en: "Die on floor 1.", ja: "1階で死亡する。" }, 0,
    _statGet("died_f1"), null, "fa-skull");
ms("deaths", "death", p => p.deaths || 0,
    [10, 50, 100],
    v => ({ en: `Fallen ${v}`, ja: `転落 ${v}` }),
    v => ({ en: `Die ${v} times.`, ja: `${v}回死亡する。` }),
    null, v => v >= 100 ? 3 : 0);

[["died_mimic", "Mimic's Bite", "ミミックに殺される。", "Die to a Mimic."],
 ["died_boss", "Boss Slayer's Reward", "ボスに殺される。", "Die to a boss."],
 ["died_monarch", "Monarch's Due", "モナークに殺される。", "Die to a Monarch."],
 ["died_elite", "Giant's Feast", "エリートに殺される。", "Die to an Elite enemy."],
 ["died_volatile", "Volatile End", "爆発系の敵で死亡する。", "Die to a Volatile enemy's explosion."],
 ["died_ng", "NG+ Grave", "NG+サイクル中に死亡する。", "Die while in an NG+ cycle."],
 ["died_gold1m", "Golden Fall", "所持金100万G以上で死亡する。", "Die while holding 1M+ gold."],
 ["died_bless50", "Overblessed", "祝福レベル50以上で死亡する。", "Die at blessing level 50+."],
].forEach(([id, en, ja, desc]) =>
    _a(id, "death", { en, ja }, { en: desc, ja },
        id === "died_gold1m" || id === "died_bless50" ? 3 : 1,
        _statGet(id), null, "fa-skull-crossbones"));

// =====================================================================
// ECON — trade / economy
// =====================================================================
ms("goldPeak", "econ", _statGet("goldPeak"),
    [1e5, 1e6, 1e7, 1e8, 1e9],
    v => ({ en: `Purse ${v >= 1e9 ? (v / 1e9) + "B" : v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "K" : v}G`, ja: `財宝 ${v >= 1e9 ? (v / 1e9) + "B" : v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "K" : v}G` }),
    v => ({ en: `Hold ${nFormatter(v)} gold at once.`, ja: `一度に${nFormatter(v)}Gを所持する。` }),
    "fa-sack-dollar", v => v >= 1e8 ? 10 : 0);

ms("goldSpent", "econ", _statGet("goldSpent"),
    [1e5, 1e6, 1e7, 1e8],
    v => ({ en: `Spent ${v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "K" : v}G`, ja: `消費 ${v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "K" : v}G` }),
    v => ({ en: `Spend ${nFormatter(v)} gold total.`, ja: `累計${nFormatter(v)}Gを使う。` }),
    "fa-money-bill-wave", v => v >= 1e7 ? 5 : 0);

ms("warded", "econ", _statGet("warded"), [1, 3, 10],
    v => ({ en: `Warded ${v}`, ja: `ワード ${v}` }),
    v => ({ en: `Purchase item wards ${v} times.`, ja: `アイテムワードを${v}回購入。` }),
    "fa-shield-halved", v => v >= 10 ? 3 : 0);

ms("enhance", "econ", _statGet("enhance"), [10, 50, 150],
    v => ({ en: `Smith ${v}`, ja: `鍛冶師 ${v}` }),
    v => ({ en: `Purchase gold enhancements ${v} times.`, ja: `金強化を${v}回購入。` }),
    null, v => v >= 150 ? 3 : 0);

ms("rankup", "econ", _statGet("rankup"), [5, 20, 60],
    v => ({ en: `Attuned ${v}`, ja: `調律 ${v}` }),
    v => ({ en: `Purchase crystal rank-ups ${v} times.`, ja: `クリスタルランクアップを${v}回購入。` }),
    null, v => v >= 60 ? 5 : 0);
ms("capUpg", "econ", p => p.levelCapUpgrades || 0, [1, 3, 5],
    v => ({ en: `Cap+ ${v}`, ja: `上限+ ${v}` }),
    v => ({ en: `Buy level cap upgrade ${v} times.`, ja: `レベル上限強化を${v}回購入。` }),
    "fa-arrow-trend-up", v => v >= 5 ? 5 : 0);
ms("finalized", "econ", _statGet("finalized"), [1, 5, 20],
    v => ({ en: `Masterwork ${v}`, ja: `傑作 ${v}` }),
    v => ({ en: `Finalize ${v} items to MAX.`, ja: `アイテムを${v}個★MAX化。` }),
    "fa-certificate", v => v >= 20 ? 5 : 0);

// True if the player owns any warded item (per-item ward) or the legacy account ward
const _hasWardedItem = (p) => {
    if (p.crystalWard) return true;
    const pools = [p.equipped || [], p.inventory && p.inventory.equipment || [], p.wardedItems || []];
    for (const pool of pools) {
        for (const entry of pool) {
            try {
                const it = typeof entry === "string" ? JSON.parse(entry) : entry;
                if (it && it.warded) return true;
            } catch (e) {}
        }
    }
    return false;
};
_a("ward_1", "econ", { en: "Ward Bearer", ja: "守護の証" },
    { en: "Own a warded item (per-item Crystal Ward).", ja: "ワード付きアイテムを1つ以上所持。" }, 5,
    _hasWardedItem, null, "fa-shield-halved");

_a("sold_heirloom", "econ", { en: "Heirloom Trader", ja: "遺物の商人" },
    { en: "Sell a Heirloom item.", ja: "遺物（Heirloom）アイテムを売却。" }, 3,
    _statGet("sold_heirloom"), null, "fa-gem");
_a("sold_legendary", "econ", { en: "Legendary Trader", ja: "伝説の商人" },
    { en: "Sell a Legendary item.", ja: "レジェンダリーアイテムを売却。" }, 1,
    _statGet("sold_legendary"), null, "fa-gem");

ms("itemsSold", "econ", _statGet("itemsSold"), [100, 1000],
    v => ({ en: `Trader ${v}`, ja: `商人 ${v}` }),
    v => ({ en: `Sell ${v} items.`, ja: `アイテムを${v}個売却。` }),
    null, v => v >= 1000 ? 3 : 0);

ms("blessing", "econ", p => p.blessing || 0, [25, 50, 100],
    v => ({ en: `Blessed ${v}`, ja: `祝福 ${v}` }),
    v => ({ en: `Reach blessing level ${v}.`, ja: `祝福レベル${v}に到達。` }),
    "fa-hands-praying", v => v >= 100 ? 5 : 0);

// =====================================================================
// ITEM — loot feats
// =====================================================================
["Common", "Uncommon", "Rare", "Epic", "Legendary", "Heirloom"].forEach(r => {
    const key = "item_" + r.toLowerCase();
    _a(`first_${r.toLowerCase()}`, "item",
        { en: `First ${r}`, ja: `初めての ${r}` },
        { en: `Obtain your first ${r} item.`, ja: `初めて${r}アイテムを手に入れる。` },
        r === "Heirloom" ? 10 : r === "Legendary" ? 5 : 0,
        p => _astat(key)(p) >= 1, null);
    [[10, 25], [50, 50]].forEach(([v, rew]) => {
        if (r === "Common" && v > 10) return;
        if (r === "Uncommon" && v > 50) return;
        _a(`item_${r.toLowerCase()}_${v}`, "item",
            { en: `${r} x${v}`, ja: `${r} ×${v}` },
            { en: `Obtain ${v} ${r} items.`, ja: `${r}アイテムを${v}個獲得。` },
            rew,
            p => _astat(key)(p) >= v, p => [Math.min(_astat(key)(p), v), v]);
    });
});

_a("set_4pc", "item", { en: "Set Collector", ja: "セットコレクター" },
    { en: "Activate any 4-piece set bonus.", ja: "いずれかの4セットボーナスを発動。" }, 5,
    p => Object.values(p.activeSets || {}).some(n => n >= 4), null, "fa-layer-group");
_a("set_3diff", "item", { en: "Fashionplate", ja: "ファッションプレート" },
    { en: "Have 3 different sets active at once.", ja: "3種類のセットを同時に発動。" }, 5,
    p => Object.keys(p.activeSets || {}).length >= 3, null, "fa-shirt");

// =====================================================================
// TIME / GOLD / CRYSTAL
// =====================================================================
[24, 100, 400].forEach(v => _a(`hours_${v}`, "time",
    { en: `${v}h Delver`, ja: `${v}時間の探検者` },
    { en: `Play for ${v} total hours.`, ja: `累計プレイ時間${v}時間。` },
    v >= 400 ? 10 : 0,
    p => (p.playtime || 0) / 3600 >= v,
    p => [Math.min(Math.floor((p.playtime || 0) / 3600), v), v], "fa-hourglass-half"));

ms("goldKill", "gold", _statGet("goldKillMax"),
    [1e4, 1e5, 1e6],
    v => ({ en: `Jackpot ${v >= 1e6 ? "1M" : v >= 1e3 ? (v / 1e3) + "K" : v}G`, ja: `大当たり ${v >= 1e6 ? "100万" : v >= 1e3 ? (v / 1e3) + "K" : v}G` }),
    v => ({ en: `Earn ${nFormatter(v)} gold from a single kill.`, ja: `1体の撃破で${nFormatter(v)}Gを獲得。` }),
    "fa-coins", v => v >= 1e6 ? 10 : 0);

ms("crystalsEarned", "crystal", _statGet("crystalsEarned"),
    [10, 50, 250],
    v => ({ en: `Gems ${v}`, ja: `宝石 ${v}` }),
    v => ({ en: `Earn ${v} crystals in total.`, ja: `クリスタルを累計${v}個獲得。` }),
    null, v => v >= 250 ? 10 : 0);
ms("crystalPeak", "crystal", _statGet("crystalPeak"),
    [10, 50, 100],
    v => ({ en: `Gem Hoard ${v}`, ja: `宝石の山 ${v}` }),
    v => ({ en: `Hold ${v} crystals at once.`, ja: `一度にクリスタルを${v}個所持。` }),
    "fa-gem", v => v >= 100 ? 5 : 0);

// =====================================================================
// Tracking
// =====================================================================
const achvTrack = (key, n) => {
    const a = achvStore();
    a.stats[key] = (a.stats[key] || 0) + (n || 1);
    achvCheck();
};
const achvFlag = (key) => achvTrack(key, 1);

const achvCheck = () => {
    const a = achvStore();
    // Live peaks (gold/crystals held) are recorded here so done() stays pure
    a.stats.goldPeak = Math.max(a.stats.goldPeak || 0, player.gold || 0);
    a.stats.crystalPeak = Math.max(a.stats.crystalPeak || 0, player.crystals || 0);
    let changed = false;
    for (const d of ACHV) {
        if (a.unlocked[d.id]) continue;
        let ok = false;
        try { ok = d.done(player); } catch (e) { ok = false; }
        if (ok) {
            a.unlocked[d.id] = true;
            changed = true;
            const msg = tParams("achv.unlocked", { name: L(d.name) });
            if (player.inCombat) addCombatLog(`<span style="color:#ffd700">${msg}</span>`);
            else addDungeonLog(`<span style="color:#ffd700">${msg}</span>`);
            if (d.reward > 0) {
                player.crystals = (player.crystals || 0) + d.reward;
                addDungeonLog(tParams("achv.reward", { n: d.reward }));
            }
            if (typeof sfxLvlUp !== "undefined" && sfxLvlUp) sfxLvlUp.play();
        }
    }
    if (changed) saveData();
};

// Called on load and periodically so live-state conditions stay fresh
const achvInit = () => { achvCheck(); };

// ---------- Per-battle tracker ----------
// Reset on every startCombat; committed to per-floor stats on endCombat.
const achvBattle = {
    dmgDealt: 0, dmgTaken: 0, healed: 0,
    attacks: 0, hits: 0, crits: 0,
    casts: 0, castIds: {},
    lastSource: null, lastAbility: null, curAbility: null,
    minHpPct: 100, revived: false,
    reflectDealt: 0, thornsDealt: 0,
    afterimageMax: 0, startedAt: 0, committed: false
};
const achvBattleReset = () => {
    achvBattle.dmgDealt = achvBattle.dmgTaken = achvBattle.healed = 0;
    achvBattle.attacks = achvBattle.hits = achvBattle.crits = 0;
    achvBattle.casts = 0;
    for (const k in achvBattle.castIds) delete achvBattle.castIds[k];
    achvBattle.lastSource = achvBattle.lastAbility = achvBattle.curAbility = null;
    achvBattle.minHpPct = 100;
    achvBattle.revived = false;
    achvBattle.reflectDealt = achvBattle.thornsDealt = 0;
    achvBattle.afterimageMax = 0;
    achvBattle.startedAt = Date.now();
    achvBattle.committed = false;
    achvFloorEnsure().combats++;
};
// Enemy took damage from the player side. src: attack|ability|reflect|thorns|dot
const achvBattleDmg = (src, dmg, extra) => {
    if (!dmg || dmg <= 0) return;
    achvBattle.dmgDealt += dmg;
    achvBattle.hits++;
    achvBattle.lastSource = src;
    if (extra && extra.ability) achvBattle.lastAbility = extra.ability;
};
// Player landed a basic attack (counts even on 0-damage dodged? no — hits only)
const achvBattleAttack = (dmg, crit) => {
    achvBattle.attacks++;
    if (dmg > 0) {
        achvBattle.hits++;
        achvBattle.dmgDealt += dmg;
        achvBattle.lastSource = "attack";
        if (crit) achvBattle.crits++;
    }
};
// Player took damage
const achvBattleHurt = (dmg) => { if (dmg > 0) achvBattle.dmgTaken += dmg; };
// Player healed
const achvBattleHeal = (amount) => { if (amount > 0) achvBattle.healed += amount; };
// Ability cast (once per useAbility call, not per hit)
const achvBattleCast = (id) => {
    achvBattle.casts++;
    achvBattle.castIds[id] = (achvBattle.castIds[id] || 0) + 1;
    achvBattle.curAbility = id;
};
// Lowest HP% seen this battle — called from hpValidation which runs after
// every HP mutation, so it stays accurate without extra hooks.
const achvSyncHp = () => {
    if (!player || !player.stats || !player.stats.hpMax) return;
    const pct = (player.stats.hp / player.stats.hpMax) * 100;
    if (pct < achvBattle.minHpPct) achvBattle.minHpPct = pct;
};
// Commit battle totals into per-floor stats (flawless / no-ability floors)
const achvBattleCommit = () => {
    if (achvBattle.committed) return;
    achvBattle.committed = true;
    const f = achvFloorEnsure();
    f.dmg += achvBattle.dmgTaken || 0;
    f.casts += achvBattle.casts || 0;
};

// ---------- Per-floor stats ----------
let achvFloor = { key: "", dmg: 0, combats: 0, casts: 0 };
const achvFloorKey = () => `${(dungeon && dungeon.progress && dungeon.progress.floor) || 0}:${(dungeon && dungeon.loopCycle) || 0}`;
const achvFloorEnsure = () => {
    const key = achvFloorKey();
    if (achvFloor.key !== key) {
        if (achvFloor.combats > 0) {
            if (achvFloor.dmg === 0) achvTrack("flawless_floor");
            if (achvFloor.casts === 0) achvTrack("noability_floor");
        }
        achvFloor = { key, dmg: 0, combats: 0, casts: 0 };
    }
    return achvFloor;
};

// Enemy kill bookkeeping: per-species counters, boss kills, per-class kills,
// plus all the special kill-condition feats evaluated against achvBattle.
const achvOnKill = (enemy, battle) => {
    if (!enemy) return;
    const b = battle || achvBattle;
    const base = (enemy.name || "").replace(/^(Elite |Crystal )/, "");
    const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (slug) achvTrack("foe_" + slug);
    if (enemy.stageBoss || (enemy.named && !/mimic/i.test(base))) achvTrack("bossKills");
    if (player.cls) achvTrack("cls_kills_" + player.cls);

    // ===== Special kill feats =====
    const dmgTaken = b.dmgTaken || 0;
    const clean = dmgTaken === 0;
    const hits = b.hits || 0;
    const casts = b.casts || 0;
    const minHp = b.minHpPct ?? 100;
    const hpPctNow = player.stats && player.stats.hpMax ? (player.stats.hp / player.stats.hpMax) * 100 : 100;
    const isBoss = !!(enemy.isBoss || enemy.stageBoss);
    const combatSecs = (typeof combatSeconds !== "undefined") ? combatSeconds : 0;

    // Untouchable kill + streak
    if (clean) {
        achvTrack("clean_kill");
        if (isBoss) achvTrack("clean_boss");
        const run = achvStore().run;
        run.streak = (run.streak || 0) + 1;
        run.streakMax = Math.max(run.streakMax || 0, run.streak);
        a_stats_max("clean_streak", run.streakMax);
    } else {
        achvStore().run.streak = 0;
    }
    if (minHp <= 10) achvTrack("lowhp_kill");
    if (minHp <= 5) achvTrack("desperate_kill");
    if (hits === 1 && (b.dmgDealt || 0) > 0) {
        achvTrack("oneshot");
        if (isBoss) achvTrack("oneshot_boss");
    }
    if (combatSecs > 0 && combatSecs <= 10) achvTrack("swift_kill");
    if (combatSecs > 0 && combatSecs <= 5) achvTrack("blitz_kill");
    if (combatSecs >= 180) achvTrack("marathon_kill");
    if (casts === 0) achvTrack("unarmed_kill");
    if (b.lastSource === "ability") achvTrack("ability_kill");
    if (b.lastSource === "reflect") achvTrack("reflect_kill");
    if (b.lastSource === "thorns") achvTrack("thorns_kill");
    if (b.lastSource === "dot") achvTrack("dot_kill");
    if (enemy.petrifiedUntil && enemy.petrifiedUntil > combatNow()) achvTrack("petrified_kill");
    if (player.secondWindUsed) achvTrack("secondwind_kill");
    if (b.revived) achvTrack("revived_kill");
    if (isBoss && minHp <= 30) achvTrack("boss_lowhp");
    if (enemy.bossSecondWindUsed) achvTrack("boss_secondwind");
    if (enemy.bossKind === "sboss") achvTrack("monarch_kill");
    if (enemy.elite) achvTrack("elite_kill");
    if (/^crystal /i.test(enemy.name || "")) achvTrack("crystal_kill");
    if (/mimic/i.test(base)) {
        achvTrack("kill_mimic");
        if (clean) achvTrack("mimic_clean");
    }
    if (casts >= 6) achvTrack("six_abilities");
    // Named boss slayer counters
    if (BOSS_NAMES.includes(base)) {
        achvTrack("bosskill_" + base.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""));
    }
    // Enemy modifier kills
    (enemy.mods || []).forEach(m => { if (m) achvTrack("modkill_" + m); });

    // ===== Passive skill feats =====
    const has = (s) => (player.skills || []).includes(s);
    if (has("Adrenaline") && minHp < 30) achvTrack("sk_adrenaline");
    if (has("Executioner") && hits >= 15) achvTrack("sk_executioner");
    if (has("Glass Cannon") && hpPctNow < 25) achvTrack("sk_glasscannon");
    if ((player.tempStats && player.tempStats.atk) >= 100) achvTrack("sk_rampager");
    if ((player.bladeDanceStacks || 0) >= 30) achvTrack("sk_bladedance");
    if ((player.momentumStacks || 0) >= 15) achvTrack("sk_momentum");
    if (has("Leech Lord") && (b.healed || 0) >= (player.stats.hpMax || 0) * 0.3) achvTrack("sk_leechlord");
    if (has("Iron Will") && dmgTaken > 0 && minHp < 80) achvTrack("sk_ironwill");
    if (has("Blood Tithe") && hpPctNow < 95) achvTrack("sk_bloodtithe");
    if (has("Titan's Will") && (b.dmgDealt || 0) >= (enemy.stats.hpMax || 0) * 1.2) achvTrack("sk_titanswill");
    if (has("Remnant Razor") && clean) achvTrack("sk_remnant");
    if (has("Devastator") && combatSecs > 0 && combatSecs <= 15) achvTrack("sk_devastator");
    if (has("Paladin's Heart") && hpPctNow > 90 && dmgTaken > 0) achvTrack("sk_paladinsheart");
    if (has("Aegis Thorns") && b.lastSource === "reflect") achvTrack("sk_aegisthorns");

    achvCheck();
};
// helper: record a max-value stat (clean streak)
const a_stats_max = (key, val) => {
    const a = achvStore();
    if (val > (a.stats[key] || 0)) a.stats[key] = val;
};

// Single-kill gold record
const achvGoldKill = (g) => {
    if (!g || g <= 0) return;
    const a = achvStore();
    if (g > (a.stats.goldKillMax || 0)) { a.stats.goldKillMax = g; achvCheck(); }
};

// Death bookkeeping — called only when the run actually ends (not on revive)
const achvOnDeath = (enemy) => {
    const f = (dungeon && dungeon.progress && dungeon.progress.floor) || 0;
    const a = achvStore();
    if (f > (a.stats.maxDeathFloor || 0)) a.stats.maxDeathFloor = f;
    if (f <= 1) achvTrack("died_f1");
    if (f >= 50) achvTrack("died_f50");
    if (f >= 100) achvTrack("died_f100");
    if (f >= 200) achvTrack("died_f200");
    if ((player.ngPlus || 0) > 0) achvTrack("died_ng");
    if ((player.gold || 0) >= 1e6) achvTrack("died_gold1m");
    if ((player.blessing || 0) >= 50) achvTrack("died_bless50");
    if (enemy) {
        const base = (enemy.name || "").replace(/^(Elite |Crystal )/, "");
        if (/mimic/i.test(base)) achvTrack("died_mimic");
        if (enemy.isBoss || enemy.stageBoss) achvTrack("died_boss");
        if (enemy.bossKind === "sboss") achvTrack("died_monarch");
        if (enemy.elite) achvTrack("died_elite");
        if ((enemy.mods || []).includes("volatile")) achvTrack("died_volatile");
    }
};

// Flee bookkeeping (pre-combat flee + mid-combat flee after 60s)
const achvOnFlee = (enemy) => {
    achvTrack("flees");
    if (enemy && (enemy.isBoss || enemy.stageBoss)) achvTrack("fled_boss");
};

// Floor-advance bookkeeping: deepest floor, first-reach times, replay loops,
// per-class floor milestones, and per-floor flawless/no-ability evaluation.
const achvOnFloor = (f) => {
    if (!f) return;
    const a = achvStore();
    if (f > (a.stats.maxFloor || 0)) { a.stats.maxFloor = f; achvCheck(); }
    // First time reaching each floor: record run-time for speedrun feats
    const ftKey = "ft_" + f;
    if (!a.stats[ftKey]) { a.stats[ftKey] = (dungeon && dungeon.statistics && dungeon.statistics.runtime) || 0; }
    if ((dungeon.loopCycle || 0) > (a.stats.replays || 0)) a.stats.replays = dungeon.loopCycle;
    if (player.cls) {
        for (const m of [50, 100, 200]) {
            const key = `cls_${player.cls}_f${m}`;
            if (f >= m && !a.stats[key]) { a.stats[key] = 1; achvCheck(); }
        }
    }
    achvFloorEnsure();
};

// ---------- UI ----------
const achvProgress = (d) => {
    if (!d.prog) return "";
    const [cur, max] = d.prog(player);
    return `<span class="achv-prog">${nFormatter(cur)}/${nFormatter(max)}</span>`;
};

const showAchievementsModal = () => {
    sfxOpen.play();
    const a = achvStore();
    const unlockedCount = Object.keys(a.unlocked).length;
    let html = `
    <div class="content" id="achv-tab">
        <div class="content-head">
            <h3>${t("achv.title")}</h3>
            <p id="achv-close"><i class="fa fa-xmark"></i></p>
        </div>
        <p class="achv-count">${tParams("achv.count", { u: unlockedCount, t: ACHV.length })}</p>`;
    for (const catKey of Object.keys(ACHV_CATS)) {
        const list = ACHV.filter(d => d.cat === catKey);
        if (!list.length) continue;
        const catUnlocked = list.filter(d => a.unlocked[d.id]).length;
        html += `<h4 class="achv-cat"><i class="fas ${ACHV_CATS[catKey].ic}"></i> ${L(ACHV_CATS[catKey].name)} <span class="achv-cat-count">${catUnlocked}/${list.length}</span></h4>`;
        for (const d of list) {
            const un = !!a.unlocked[d.id];
            html += `
            <div class="achv-row ${un ? "unlocked" : ""}">
                <i class="fas ${d.ic}"></i>
                <div class="achv-info">
                    <b>${L(d.name)}${d.reward ? ` <span class="achv-reward"><i class="fas fa-gem"></i>${d.reward}</span>` : ""}</b>
                    <span>${L(d.desc)}</span>
                    ${achvProgress(d)}
                </div>
            </div>`;
        }
    }
    html += `</div>`;
    defaultModalElement.innerHTML = html;
    defaultModalElement.style.display = "flex";
    defaultModalElement.querySelector("#achv-close").onclick = () => {
        sfxDecline.play();
        defaultModalElement.style.display = "none";
        defaultModalElement.innerHTML = "";
    };
};

// NOTE: the load-time retroactive check runs from enterDungeon() AFTER
// initialDungeonLoad() — running it here would saveData() the still-default
// dungeon/enemy globals over the real save.
