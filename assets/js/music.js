// Volume settings
let volume;
let savedVolume = null;
try { savedVolume = JSON.parse(localStorage.getItem("volumeData")); } catch (e) {}
// Saved volume may be missing keys or hold out-of-range values — normalize
const VOL_DEFAULTS = { master: 1, bgm: 0.4, sfx: 1 };
const volNum = (v, dflt) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : dflt;
};
volume = {
    master: volNum(savedVolume && savedVolume.master, VOL_DEFAULTS.master),
    bgm: volNum(savedVolume && savedVolume.bgm, VOL_DEFAULTS.bgm),
    sfx: volNum(savedVolume && savedVolume.sfx, VOL_DEFAULTS.sfx),
};


// BGM
let bgmDungeon;
let bgmBattleMain;
let bgmBattleBoss;
let bgmBattleGuardian;

// SFX
let sfxEncounter;
let sfxCombatEnd;
let sfxEnemyDeath;
let sfxAttack;
let sfxLvlUp;
let sfxConfirm;
let sfxDecline;
let sfxDeny;
let sfxEquip;
let sfxUnequip;
let sfxOpen;
let sfxPause;
let sfxUnpause;
let sfxSell;
let sfxItem;
let sfxBuff;
let sfxAbility;
let sfxHolyStrike;
let sfxThornsNova;
let sfxAegisOath;
let sfxJudgmentCounter;
let sfxDivineJudgement;
let sfxSanctuary;
let sfxCleave;
let sfxTemporalSnare;
let sfxWarcry;
let sfxUndyingOath;
let sfxExecute;
let sfxShieldWall;

const setVolume = () => {
    // Recreating Howls on volume-apply / title re-entry: unload the previous
    // set first — a playing Howl is never garbage-collected, so the old BGM
    // would keep looping on top of the new one.
    for (const h of [bgmDungeon, bgmBattleMain, bgmBattleBoss, bgmBattleGuardian,
        sfxEncounter, sfxCombatEnd, sfxAttack, sfxLvlUp, sfxConfirm, sfxDecline,
        sfxDeny, sfxEquip, sfxUnequip, sfxOpen, sfxPause, sfxUnpause, sfxSell,
        sfxItem, sfxBuff, sfxAbility, sfxHolyStrike, sfxThornsNova, sfxAegisOath,
        sfxCleave, sfxTemporalSnare, sfxWarcry, sfxUndyingOath, sfxExecute, sfxShieldWall,
        sfxJudgmentCounter, sfxDivineJudgement, sfxSanctuary]) {
        try { if (h) h.unload(); } catch (e) {}
    }
    // ===== BGM =====
    bgmDungeon = new Howl({
        html5: true,
        src: ['./assets/bgm/dungeon.webm', './assets/bgm/dungeon.mp3'],
        volume: volume.bgm * volume.master,
        loop: true
    });

    bgmBattleMain = new Howl({
        html5: true,
        src: ['./assets/bgm/battle_main.webm', './assets/bgm/battle_main.mp3'],
        volume: volume.bgm * volume.master,
        loop: true
    });

    bgmBattleBoss = new Howl({
        html5: true,
        src: ['./assets/bgm/battle_boss.webm', './assets/bgm/battle_boss.mp3'],
        volume: volume.bgm * volume.master,
        loop: true
    });

    bgmBattleGuardian = new Howl({
        html5: true,
        src: ['./assets/bgm/battle_guardian.webm', './assets/bgm/battle_guardian.mp3'],
        volume: volume.bgm * volume.master,
        loop: true
    });

    // ===== SFX =====
    sfxEncounter = new Howl({
        html5: true,
        src: ['./assets/sfx/encounter.wav'],
        volume: volume.sfx * volume.master
    });

    sfxCombatEnd = new Howl({
        html5: true,
        src: ['./assets/sfx/combat_end.wav'],
        volume: volume.sfx * volume.master
    });

    sfxAttack = new Howl({
        html5: true,
        src: ['./assets/sfx/attack.wav'],
        volume: volume.sfx * volume.master
    });

    sfxLvlUp = new Howl({
        html5: true,
        src: ['./assets/sfx/level_up.wav'],
        volume: volume.sfx * volume.master
    });

    sfxConfirm = new Howl({
        html5: true,
        src: ['./assets/sfx/confirm.wav'],
        volume: volume.sfx * volume.master
    });

    sfxDecline = new Howl({
        html5: true,
        src: ['./assets/sfx/decline.wav'],
        volume: volume.sfx * volume.master
    });

    sfxDeny = new Howl({
        html5: true,
        src: ['./assets/sfx/denied.wav'],
        volume: volume.sfx * volume.master
    });

    sfxEquip = new Howl({
        html5: true,
        src: ['./assets/sfx/equip.wav'],
        volume: volume.sfx * volume.master
    });

    sfxUnequip = new Howl({
        html5: true,
        src: ['./assets/sfx/unequip.wav'],
        volume: volume.sfx * volume.master
    });

    sfxOpen = new Howl({
        html5: true,
        src: ['./assets/sfx/hover.wav'],
        volume: volume.sfx * volume.master
    });

    sfxPause = new Howl({
        html5: true,
        src: ['./assets/sfx/pause.wav'],
        volume: volume.sfx * volume.master
    });

    sfxUnpause = new Howl({
        html5: true,
        src: ['./assets/sfx/unpause.wav'],
        volume: volume.sfx * volume.master
    });

    sfxSell = new Howl({
        html5: true,
        src: ['./assets/sfx/sell.wav'],
        volume: volume.sfx * volume.master
    });

    sfxItem = new Howl({
        html5: true,
        src: ['./assets/sfx/item_use.wav'],
        volume: volume.sfx * volume.master
    });

    sfxBuff = new Howl({
        html5: true,
        src: ['./assets/sfx/buff.wav'],
        volume: volume.sfx * volume.master
    });

    sfxAbility = new Howl({
        html5: true,
        src: ['./assets/sfx/attack.wav'],
        volume: volume.sfx * volume.master,
        rate: 0.6
    });

    sfxHolyStrike = new Howl({
        html5: true,
        src: ['./assets/sfx/holy_strike.mp3'],
        volume: volume.sfx * volume.master
    });

    sfxThornsNova = new Howl({
        html5: true,
        src: ['./assets/sfx/thorns_nova.mp3'],
        volume: volume.sfx * volume.master * 0.6
    });

    sfxAegisOath = new Howl({
        html5: true,
        src: ['./assets/sfx/aegis_oath.mp3'],
        volume: volume.sfx * volume.master
    });

    sfxJudgmentCounter = new Howl({
        html5: true,
        src: ['./assets/sfx/judgment_counter.mp3'],
        volume: volume.sfx * volume.master
    });

    sfxDivineJudgement = new Howl({
        html5: true,
        src: ['./assets/sfx/divine_judgement.mp3'],
        volume: volume.sfx * volume.master
    });

    sfxSanctuary = new Howl({
        html5: true,
        src: ['./assets/sfx/sanctuary.mp3'],
        volume: volume.sfx * volume.master
    });

    sfxCleave = new Howl({
        html5: true,
        src: ['./assets/sfx/cleave.mp3'],
        volume: volume.sfx * volume.master * 0.5
    });

    sfxTemporalSnare = new Howl({
        html5: true,
        src: ['./assets/sfx/temporal_snare.mp3'],
        volume: volume.sfx * volume.master * 0.64
    });

    sfxWarcry = new Howl({
        html5: true,
        src: ['./assets/sfx/warcry.mp3'],
        volume: volume.sfx * volume.master * 0.63
    });

    sfxUndyingOath = new Howl({
        html5: true,
        src: ['./assets/sfx/undying_oath.mp3'],
        volume: volume.sfx * volume.master * 0.95
    });

    sfxExecute = new Howl({
        html5: true,
        src: ['./assets/sfx/execute.mp3'],
        volume: volume.sfx * volume.master * 0.78
    });

    sfxShieldWall = new Howl({
        html5: true,
        src: ['./assets/sfx/shield_wall.mp3'],
        volume: volume.sfx * volume.master * 0.38
    });
}

document.querySelector("#title-screen").addEventListener("click", function () {
    setVolume();
    sfxOpen.play();
});
