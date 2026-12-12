const combatPanel = document.querySelector("#combatPanel")

// balance.js section accessors — {} when balance.js is missing so `??` fallbacks fire
const cbSkillsCfg = () => ((typeof BAL !== "undefined" && BAL.skills) || {});
const cbInvulnCfg = () => ((typeof BAL !== "undefined" && BAL.invuln) || {});
const cbProcFxCfg = () => ((typeof BAL !== "undefined" && BAL.procFx) || {});

// Battle speed multiplier (0 = combat time frozen: auto-attacks, cooldowns,
// dots and CC timers all pause; abilities can still be cast)
let _speedCache = 1, _speedCacheAt = 0;
let _freezeStart = 0, _frozenTotal = 0;
const combatSpeed = () => {
    const n = Date.now();
    if (n - _speedCacheAt > 250 || _speedCacheAt === 0) {
        const v = parseFloat(localStorage.getItem("battleSpeed"));
        _speedCache = Number.isFinite(v) ? Math.min(1.5, Math.max(0, v)) : 1;
        _speedCacheAt = n;
        if (_speedCache <= 0) { if (!_freezeStart) _freezeStart = n; }
        else if (_freezeStart) { _frozenTotal += n - _freezeStart; _freezeStart = 0; }
    }
    return _speedCache;
};
// Combat-time clock: like Date.now() but stops advancing while battle speed
// is 0, so cooldowns/buffs/dots/CC all freeze together on pause.
const combatNow = () => {
    combatSpeed();
    return _freezeStart ? _freezeStart - _frozenTotal : Date.now() - _frozenTotal;
};
const nextAtkDelay = (ms) => {
    const s = combatSpeed();
    return s > 0 ? ms / s : 250;
};
// Gear-driven permanent enemy ATK.SPD reduction (slow affix). Multiplicative
// with ability debuffs/momentum so it can never reach a freeze combo on its
// own; equipment total capped at BAL.gearStats.slowCap (default 55%).
const gearSlowMult = () => {
    const _sc = Number(((typeof BAL !== "undefined" && BAL.gearStats) || {}).slowCap);
    const cap = Number.isFinite(_sc) ? _sc : 55;
    const total = (player && player.equippedStats && player.equippedStats.slow) || 0;
    // Floor above zero: a slowCap >= 100 override must not produce a
    // zero/negative attack speed (1000/0 -> implementation-defined timers)
    return Math.max(0.05, 1 - Math.min(cap, total) / 100);
};
// Enemy attack speed with every live modifier — gear slow, ability debuffs.
// Single expression so no timing site can drift out of sync.
const enemyAtkSpdEff = () => enemy.stats.atkSpd * gearSlowMult() * enemyDebuffMult("atkSpdMult");
let enemyDead = false;
let playerDead = false;
let endCombatAction = null;
let playerRegenTimer = null;
let playerRapidTimer = null;
let combatTimer = null;
let dmgtype = "damage";

// Applies healing to the player. Blood Oath: while below 50% HP, healing cannot raise HP above 51%.
const applyPlayerHeal = (amount) => {
    const hpBefore = player.stats.hp;
    let hp = player.stats.hp + amount;
    if (((player.equippedStats && player.equippedStats.bloodOath) || 0) > 0 && player.stats.hp < player.stats.hpMax * 0.5) {
        hp = Math.min(hp, player.stats.hpMax * 0.51);
    }
    // SHIELD OVER (affix): X% of the healing that would overflow past max HP
    // hardens into shield instead of evaporating (shield cap in balance.js)
    const shieldoverPct = (player.equippedStats && player.equippedStats.shieldover) || 0;
    if (shieldoverPct > 0 && hp > player.stats.hpMax) {
        const overflow = hp - player.stats.hpMax;
        const shieldCap = Math.round(player.stats.hpMax * (((typeof BAL !== "undefined" && BAL.procFx) || {}).shieldoverCapPct ?? 50) / 100);
        // never shrink an existing shield that other sources pushed past the cap —
        // clamp the increment's result, not the total
        player.shield = Math.max(player.shield || 0, Math.min(shieldCap, (player.shield || 0) + Math.round(overflow * shieldoverPct / 100)));
    }
    player.stats.hp = Math.min(player.stats.hpMax, hp);
    const healed = Math.max(0, Math.round(player.stats.hp - hpBefore));
    if (healed > 0 && player.inCombat) spawnHealNumber(healed);
    // SURGE: healing empowers the next attack for a short window
    const surgePct = (player.equippedStats && player.equippedStats.healSurge) || 0;
    if (amount > 0 && surgePct > 0) {
        player.surgeNext = { pct: surgePct, expire: combatNow() + (((typeof BAL !== "undefined" && BAL.surge) || {}).windowSec ?? 5) * 1000 };
    }
    lifelinkShare(amount);
};

// LIFELINK (super): ANY player healing also reaches the supporter — the raw
// incoming amount (before the player's own hpMax cap) decides the share, so
// overhealing at full HP still flows. Same share of max HP applied both sides.
const lifelinkShare = (rawAmount) => {
    if (!(rawAmount > 0)) return;
    if (!((player.equippedStats && player.equippedStats.saHealShare) > 0)) return;
    if (typeof supporterAlive !== "function" || !supporterAlive()) return;
    if (!player.stats.hpMax) return;
    const _sup = supporterCurrent();
    if (!_sup || !_sup.stats) return;
    const share = Math.round(_sup.stats.hpMax * (rawAmount / player.stats.hpMax));
    if (share > 0 && _sup.stats.hp < _sup.stats.hpMax) {
        _sup.stats.hp = Math.min(_sup.stats.hpMax, _sup.stats.hp + share);
        if (typeof supporterLoadStats === "function") supporterLoadStats();
    }
};

// ========== Validation ==========
const hpValidation = () => {
    // Prioritizes player death before the enemy
    if (!playerDead && player.stats.hp < 1) {
        // Second Wind: survive lethal damage once per battle at 1 HP
        if (player.skills.includes("Second Wind") && !player.secondWindUsed) {
            const _swSec = cbInvulnCfg().secondWindSec ?? 8;
            player.secondWindUsed = true;
            player.stats.hp = 1;
            player.invulnTrueUntil = combatNow() + _swSec * 1000;
            addCombatLog(tParams("cb.secondWind", { name: player.name }));
            addCombatLog(tParams("cb.trueInvuln", { name: player.name, s: _swSec }));
            playerLoadStats();
            return;
        }
        player.stats.hp = 0;
        playerDead = true;
        player.deaths++;
        addCombatLog(t("cb.died"));
        endCombatAction = () => {
            sfxConfirm.play();
            playerDead = false;

            // Reset all the necessary stats and return to menu
            let dimDungeon = document.querySelector('#dungeon-main');
            dimDungeon.style.filter = "brightness(100%)";
            dimDungeon.style.display = "none";
            combatPanel.style.display = "none";

            const finishDeath = () => {
                // Close a level-up popup left open at death — otherwise it
                // survives into the next run as a zombie modal granting free
                // stat picks.
                const _lp = document.querySelector("#lvlupPanel");
                if (_lp) _lp.style.display = "none";
                const _cp = document.querySelector("#combatPanel");
                if (_cp) _cp.style.filter = "";
                clearInterval(dungeonTimer);
                clearInterval(playTimer);
                captureRunResult();
                progressReset();
                runLoad("title-screen", "flex");
                showDeathResult();
            };
            // Crystal Ward: warded gear is stashed for return next run; the rest is lost
            stashWardedItems();
            finishDeath();
        };
        endCombat();
    } else if (!enemyDead && enemy.stats.hp < 1) {
        // Gives out all the reward and show the claim button
        enemy.stats.hp = 0;
        enemyDead = true;
        if (enemy.mods && enemy.mods.includes("volatile")) {
            const boom = Math.round(player.stats.hpMax * (((typeof BAL !== "undefined" && BAL.enemyMods) || {}).volatilePct ?? 0.08));
            player.stats.hp -= boom;
            addCombatLog(tParams("cb.explode", { name: enemy.name, dmg: nFormatter(boom) }));
            if (player.stats.hp < 1) {
                player.stats.hp = 0;
                hpValidation();
                return;
            }
        }
        player.kills++;
        dungeon.statistics.kills++;
        // Room kill quota (the door's unlock condition). Floor-cap guardians
        // straddle the boundary — their fight starts after incrementRoom, so
        // the kill belongs to the floor just cleared, not the new room.
        if (enemy.bossKind !== "guardian" && (dungeon.progress.roomKillReq || 0) > 0) {
            dungeon.progress.roomKills = (dungeon.progress.roomKills || 0) + 1;
            if (dungeon.progress.roomKills === dungeon.progress.roomKillReq) {
                addDungeonLog(t("dgn.log.roomClear"));
            }
            loadDungeonProgress();
        }
        addCombatLog(tParams("cb.enemyDied", { name: enemy.name, time: new Date(combatSeconds * 1000).toISOString().substring(14, 19) }));
        addCombatLog(tParams("cb.earnedExp", { exp: nFormatter(enemy.rewards.exp) }))
        playerExpGain();
        const goldGain = Math.round(enemy.rewards.gold * (1 + ((player.equippedStats && player.equippedStats.goldFind) || 0) / 100));
        addCombatLog(tParams("cb.droppedGold", { name: enemy.name, icon: '<i class="fas fa-coins" style="color: #FFD700;"></i>', g: nFormatter(goldGain) }))
        player.gold += goldGain;
        dungeon.statistics.goldEarned = (dungeon.statistics.goldEarned || 0) + goldGain;
        playerLoadStats();
        if (enemy.rewards.drop) {
            createEquipmentPrint("combat");
        }
        // FORTUNE (super): any enemy has a 25% chance to drop an extra crystal
        const _saGemLuck = ((player.equippedStats && player.equippedStats.saGemDrop) > 0) && Math.random() * 100 < 25;
        if (enemy.crystalDrop || (enemy.named && Math.random() < 1 / 3) || _saGemLuck) {
            // Crystal economy is FIXED: exactly 1 per drop — never scaled by
            // affixes, difficulty tiers, or drop variance. Cap enforced centrally.
            const gems = 1;
            addCrystals(gems);
            addCombatLog(tParams("cb.crystalDrop", { name: enemy.name, n: gems }));
            saveData();
        }

        // Challenge Room: victory skips ahead by BATTLES, not rooms — the kill
        // budget is spent against each room's kill quota exactly as if the
        // fights had been won, carrying into the next room on completion.
        // Auto-advance stops one short of the boss room: crossing into it is
        // the player's own door choice, same as the old room skip.
        if (enemy.challengeSkip > 0) {
            let budget = enemy.challengeSkip;
            const spent = budget;
            enemy.challengeSkip = 0;
            while (budget > 0) {
                const req = dungeon.progress.roomKillReq || 0;
                if (req <= 0) break; // boss room / quota-less — nothing to spend on
                const need = req - (dungeon.progress.roomKills || 0);
                const use = Math.min(Math.max(need, 0), budget);
                if (use > 0) {
                    dungeon.progress.roomKills += use;
                    budget -= use;
                }
                if ((dungeon.progress.roomKills || 0) >= req) {
                    // Quota met. Budget left means we keep walking doors — except
                    // into the boss room, which stays the player's own choice.
                    if (budget > 0 && dungeon.progress.room + 1 < dungeon.progress.roomLimit) incrementRoom();
                    else break;
                } else break;
            }
            if (spent - budget > 0) {
                const n = spent - budget;
                addCombatLog(tParams("dgn.log.challengeClear", { n }));
                addDungeonLog(tParams("dgn.log.challengeClear", { n }));
                loadDungeonProgress();
            }
            updateRoomKillLabel();
        }

        // Recover % of players health on kill (balance.js: misc.victoryHealPct)
        applyPlayerHeal(Math.round((player.stats.hpMax * (((typeof BAL !== "undefined" && BAL.misc) || {}).victoryHealPct ?? 20)) / 100));
        playerLoadStats();

        // VAMP: recover HP equal to VAMP% of the defeated enemy's max HP on kill
        const vampPct = player.stats.vamp || 0;
        if (vampPct > 0) {
            const vampHeal = Math.round(enemy.stats.hpMax * vampPct / 100);
            if (vampHeal > 0) {
                applyPlayerHeal(vampHeal);
                addCombatLog(tParams("cb.drainKill", { name: player.name, hp: nFormatter(vampHeal) }));
            }
        }

        // Stage boss kill on a band-end floor clears that difficulty tier.
        // The tier comes from the floor the guardian guarded (captured before
        // incrementRoom advanced the counter), not the floor we stand on now.
        if (enemy.stageBoss) {
            const tier = diffTierOfFloor(enemy.guardFloor > 0 ? enemy.guardFloor : dungeon.progress.floor);
            dungeon.clearedTiers = dungeon.clearedTiers || {};
            if (tier >= DIFFICULTY_TIERS.length - 1 && dungeon.progress.floor === dungeon.progress.floorLimit && !(dungeon.replayFloor > 0)) {
                // Cap boss down: NG+ cycle — the floor limit extends by one
                // bossEvery-floor band every cycle, endlessly. Enemies/rewards
                // scale with ngPlus.
                dungeon.clearedTiers[tier] = true;
                player.ngPlus = (player.ngPlus || 0) + 1;
                dungeon.progress.floorLimit += Math.max(1, ((typeof BAL !== "undefined" && BAL.limits) || {}).bossEvery ?? 10);
                addCombatLog(tParams("cb.ngPlus", { n: player.ngPlus, floor: dungeon.progress.floorLimit }));
                saveData();
            } else if (!dungeon.clearedTiers[tier]) {
                // maxDiffTier() reads clearedTiers, so judge the unlock BEFORE
                // flagging this tier — afterwards the check can never pass.
                const unlocksNew = tier + 1 <= DIFFICULTY_TIERS.length - 1 && tier + 1 > maxDiffTier();
                dungeon.clearedTiers[tier] = true;
                if (unlocksNew) {
                    player.maxDiffTier = tier + 1;
                    addCombatLog(tParams("cb.diffUnlocked", { name: diffTierLabel(tier + 1) }));
                }
                saveData();
            }
        }

        // Close the battle panel
        endCombatAction = () => {
            sfxConfirm.play();

            // Clear combat backlog and transition to dungeon exploration
            let dimDungeon = document.querySelector('#dungeon-main');
            dimDungeon.style.filter = "brightness(100%)";
            restartCssAnim(dimDungeon, "victory-wipe");
            bgmDungeon.play();

            dungeon.status.event = false;
            combatPanel.style.display = "none";
            enemyDead = false;
            combatBacklog.length = 0;
        };
        endCombat();
    }
}

// ========== Attack Functions ==========
const playerAttack = () => {
    if (!player.inCombat || enemyDead) {
        return;
    }
    // Speed 0: auto-attack frozen — keep polling so combat resumes when speed rises
    if (combatSpeed() <= 0) {
        setTimeout(playerAttack, 250);
        return;
    }
    if (player.inCombat) {
        sfxAttack.play();
    }
    // All damage calculation, on-hit procs and combat logging live in the
    // shared engine (classes.js). This wrapper only owns the attack cadence.
    dealPlayerDamage({ normal: true, hitFx: "attack" });

    // Attack Timer
    if (player.inCombat) {
        setTimeout(() => {
            if (player.inCombat) {
                playerAttack();
            }
        }, nextAtkDelay(1000 / ((player.stats.atkSpd + (player.bladeDanceStacks || 0) * ((cbSkillsCfg().bladeDance || {}).spd ?? 5) / 100) * playerBuffMult("atkSpdMult") * (player.skills.includes("Adrenaline") && player.stats.hp < player.stats.hpMax * ((cbSkillsCfg().adrenaline || {}).thresh ?? 30) / 100 ? 1 + ((cbSkillsCfg().adrenaline || {}).spd ?? 40) / 100 : 1))));
    }
}

const enemyAttack = () => {
    if (!player.inCombat || playerDead || enemyDead) {
        return;
    }
    // Speed 0: enemy auto-attack frozen too — keep polling so combat resumes
    if (combatSpeed() <= 0) {
        setTimeout(enemyAttack, 250);
        return;
    }
    if (player.inCombat) {
        sfxAttack.play();
    }

    // Petrified enemies cannot attack — the swing is skipped entirely
    if (isEnemyPetrified()) {
        addCombatLog(tParams("cb.petrifiedNoAtk", { name: enemy.name }));
        if (player.inCombat) {
            setTimeout(() => {
                if (player.inCombat) {
                    enemyAttack();
                }
            }, nextAtkDelay(1000 / enemyAtkSpdEff()));
        }
        return;
    }

    restartCssAnim(document.querySelector("#enemy-sprite-wrap"), "enemy-windup");

    // Targeting: a live supporter tanks hits proportional to its hate share
    // (Provoke => 100%). Everything below then resolves on the chosen target —
    // player-only mitigations/procs are guarded by `!sup`.
    const sup = supporterAlive() && Math.random() < supporterHateShare() ? supporterCurrent() : null;

    // Calculates the damage and attacks the player
    let damage = enemy.stats.atk * (enemy.stats.atk / (enemy.stats.atk + (sup ? sup.stats.def : player.stats.def * playerBuffMult("defMult"))));
    damage *= enemyDebuffMult("atkMult");
    let lifesteal = Math.round(enemy.stats.atk * (enemy.stats.vamp / 100));
    // Randomizes the damage by 90% - 110%
    const _dr = ((typeof BAL !== "undefined" && BAL.dmgRoll) || {});
    let dmgRange = (_dr.min ?? 0.9) + Math.random() * (_dr.range ?? 0.2);
    damage = damage * dmgRange;
    // Check if the attack is a critical hit
    if (Math.floor(Math.random() * 100) < enemy.stats.critRate) {
        dmgtype = "crit damage";
        // C.GRD: equipment shaves the enemy's crit bonus, never the base hit
        const _cg = ((typeof BAL !== "undefined" && BAL.procCaps) || {}).critGuard ?? 75;
        const critGuardPct = sup ? 0 : Math.min(100, _cg, (player.equippedStats && player.equippedStats.critGuard) || 0);
        damage = Math.round(damage * (1 + (enemy.stats.critDmg / 100) * (1 - critGuardPct / 100)));
    } else {
        dmgtype = "damage";
        damage = Math.round(damage);
    }
    if (!sup) damage = Math.round(damage * playerBuffMult("damageTakenMult"));

    // GUARD: flat damage reduction (multiplicative, works on any hit)
    const _gc = ((typeof BAL !== "undefined" && BAL.procCaps) || {}).guard ?? 25;
    const guardPct = sup ? 0 : Math.min(100, _gc, (player.equippedStats && player.equippedStats.guard) || 0);
    if (guardPct > 0 && damage > 0) damage = Math.round(damage * (1 - guardPct / 100));

    // Iron Will: below threshold HP, take reduced damage
    const _iw = cbSkillsCfg().ironWill || {};
    if (!sup && player.skills.includes("Iron Will") && player.stats.hp < player.stats.hpMax * (_iw.thresh ?? 80) / 100) {
        damage = Math.round(damage * (1 - (_iw.red ?? 30) / 100));
    }

    // WARD: battles start at 75% HP — take reduced damage as compensation
    const warded75Pct = (player.equippedStats && player.equippedStats.warded75) || 0;
    if (!sup && damage > 0 && warded75Pct > 0) {
        damage = Math.round(damage * (1 - warded75Pct / 100));
    }

    // Dodge: only the player's dodge stat rolls (enemies have no accuracy
    // stat), capped at 75%.
    const dodgeChance = Math.max(0, Math.min(((typeof BAL !== "undefined" && BAL.dodgeCap) || 75), player.stats.dodge || 0));
    if (!sup && damage > 0 && dodgeChance > 0 && Math.random() * 100 < dodgeChance) {
        damage = 0;
        lifesteal = 0;
        addCombatLog(tParams("cb.attackMisses", { name: enemy.name, target: player.name }));
    }

    // Trial: above 50% HP you take increased damage
    if (!sup && damage > 0 && player.stats.hp > player.stats.hpMax * 0.5 && ((player.equippedStats && player.equippedStats.hpTradeDmg) || 0) > 0) {
        damage = Math.round(damage * (1 + player.equippedStats.hpTradeDmg / 100));
    }

    // Phase: invulnerable for a short window after attacking — but hits dealing piercePct%+ max HP pierce it
    if (!sup && damage > 0 && player.invulnUntil && combatNow() < player.invulnUntil) {
        if (damage >= player.stats.hpMax * (cbInvulnCfg().piercePct ?? 10) / 100) {
            addCombatLog(tParams("cb.piercesGuard", { name: enemy.name, target: player.name }));
        } else {
            damage = 0;
            lifesteal = 0;
            addCombatLog(tParams("cb.passesThrough", { name: enemy.name, target: player.name }));
        }
    }

    // True invulnerability (Adrenaline / Second Wind): negates all damage, no pierce
    if (!sup && damage > 0 && player.invulnTrueUntil && combatNow() < player.invulnTrueUntil) {
        damage = 0;
        lifesteal = 0;
    }

    // Skill effects
    if (!sup && player.skills.includes("Paladin's Heart")) {
        // You receive reduced damage
        damage = Math.round(damage - (((cbSkillsCfg().paladinsHeart || {}).red ?? 25) * damage) / 100);
    }

    // Burning modifier: bonus damage scaled on the hero's max HP
    if (enemy.mods && enemy.mods.includes("burning")) {
        damage += Math.round(player.stats.hpMax * (((typeof BAL !== "undefined" && BAL.enemyMods) || {}).burningPct ?? 0.03));
    }

    // BULWARK (super): all damage taken -33%
    if (!sup && damage > 0 && ((player.equippedStats && player.equippedStats.saDmgDown) > 0)) {
        damage = Math.round(damage * 0.67);
    }
    // FRAGILE (MUSCLE HEAD's pair): damage taken +X%
    const _mhtPct = (player.equippedStats && player.equippedStats.muscleHeadTaken) || 0;
    if (!sup && damage > 0 && _mhtPct > 0) {
        damage = Math.round(damage * (1 + _mhtPct / 100));
    }
    // FORTITUDE (super): no single hit can take more than 55% of max HP
    if (!sup && damage > 0 && ((player.equippedStats && player.equippedStats.saHpGuard) > 0)) {
        damage = Math.min(damage, Math.floor(player.stats.hpMax * 0.55));
    }
    // DECOY (affix): a held charge nullifies one enemy hit entirely
    if (!sup && damage > 0 && player.decoyReady) {
        player.decoyReady = false;
        damage = 0;
        lifesteal = 0;
        spawnProcPop("decoy", "player");
        addCombatLog(tParams("cb.proc.decoyBlock", { name: player.name }));
    }
    // DURABILITY (affix): damage taken -X%, wearing 2 points per hit received
    // until the protection is gone (dodged and decoyed hits never wear it).
    const _durCur = player.durabilityCur || 0;
    if (!sup && damage > 0 && _durCur > 0) {
        damage = Math.round(damage * (1 - Math.min(100, _durCur) / 100));
        player.durabilityCur = Math.max(0, _durCur - (((typeof BAL !== "undefined" && BAL.procFx) || {}).durabilityDecay ?? 2));
        if (player.durabilityCur <= 0) {
            spawnProcPop("worn", "player");
            addCombatLog(tParams("cb.proc.durabilityWorn", { name: player.name }));
        }
    }

    // GUARDIAN (affix): a living supporter covers X% of the damage meant for
    // the player — redirected pre-shield through the supporter's own mitigation
    if (!sup && damage > 0) {
        const guardianPct = (player.equippedStats && player.equippedStats.guardian) || 0;
        if (guardianPct > 0 && typeof supporterAlive === "function" && supporterAlive()) {
            const cover = Math.round(damage * guardianPct / 100);
            if (cover > 0) {
                const covRes = supporterTakeHit(cover, 0) || {};
                damage = Math.max(0, damage - cover);
                statistics.damageTaken = (statistics.damageTaken || 0) + (covRes.applied || 0);
                if ((covRes.applied || 0) > 0) addCombatLog(tParams("cb.proc.guardian", { name: t("sup." + ((supporterCurrent() || {}).id || "")), target: player.name }));
            }
        }
    }

    // TRENCH (affix): damage taken shrinks as the battle drags on — the
    // per-second accumulation lives in combatSecondTick, combat-scoped
    const _trenchCur = player.trenchCur || 0;
    if (!sup && damage > 0 && _trenchCur > 0) {
        damage = Math.round(damage * (1 - Math.min(90, _trenchCur) / 100));
    }

    // Shield absorb
    let absorbed = 0;
    if (!sup && player.shield > 0) {
        absorbed = Math.min(player.shield, damage);
        player.shield -= absorbed;
        damage -= absorbed;
    }

    // Supporter tanks the hit for the party (own mitigate + dodge inside supporterTakeHit)
    if (sup) {
        // SAFEGUARD (affix): the supporter takes X% less damage
        const safeguardPct = (player.equippedStats && player.equippedStats.safeguard) || 0;
        if (safeguardPct > 0 && damage > 0) damage = Math.round(damage * (1 - Math.min(90, safeguardPct) / 100));
        const supRes = supporterTakeHit(damage, lifesteal) || {};
        dungeon.statistics.damageTaken = (dungeon.statistics.damageTaken || 0) + (supRes.applied || 0);
        if (!supRes.dodged) addCombatLog(tParams("cb.dealtShield", {
            name: enemy.name,
            dmg: tParams("cb.dmgTypeLabel", { dmg: nFormatter(supRes.applied || 0), type: dmgtype === "crit damage" ? t("cb.dmgCrit") : t("cb.dmgNormal") }),
            target: t("sup." + sup.id),
            abs: (supRes.absorbed || 0) > 0 ? tParams("cb.shieldAbsorbed", { abs: nFormatter(supRes.absorbed) }) : ""
        }));
        enemyLoadStats();
        if (player.inCombat) {
            setTimeout(() => {
                if (player.inCombat) {
                    enemyAttack();
                }
            }, nextAtkDelay(1000 / enemyAtkSpdEff()));
        }
        return;
    }

    // Apply the calculations
    player.stats.hp -= damage;
    dungeon.statistics.damageTaken = (dungeon.statistics.damageTaken || 0) + damage;
    if (damage > 0) player.momentumStacks = 0;
    // Thorns: reflect % of damage taken (level growth + equipment)
    // Blood Oath: below 50% HP, THORN is increased by the affix value
    const oathThorns = player.stats.hp < player.stats.hpMax * 0.5 ? ((player.equippedStats && player.equippedStats.bloodOath) || 0) : 0;
    const thornsPct = ((player.bonusStats && player.bonusStats.thorns) || 0) + ((player.equippedStats && player.equippedStats.thorns) || 0) + oathThorns;
    if (thornsPct > 0 && damage > 0) {
        // THORN: damage taken × thorns% × (ATK/10) × ATK%
        const thornAtkPct = ((player.equippedStats && player.equippedStats.atkPct) || 0);
        let refDmg = Math.round(damage * (thornsPct / 100) * (player.stats.atk / Math.max(1, cbProcFxCfg().thornAtkDiv ?? 10)) * (1 + thornAtkPct / 100));
        // THORNLORD (super): reflected damage can critically strike — same
        // rate and multiplier as player hits (no log spam: thorns proc often)
        if (((player.equippedStats && player.equippedStats.saThornCrit) || 0) > 0
            && Math.floor(Math.random() * 100) < playerCritRate()) {
            refDmg = Math.round(refDmg * (1 + (player.stats.critDmg / 100)));
        }
        enemy.stats.hp -= refDmg;
        // THORN VIPER: thorns heal a % of max HP; VAMPTHORN: heal a % of reflected damage
        const thornViperPct = (player.equippedStats && player.equippedStats.thornViper) || 0;
        const vampThornsPct = (player.equippedStats && player.equippedStats.vampThorns) || 0;
        if (thornViperPct > 0) applyPlayerHeal(Math.round(player.stats.hpMax * thornViperPct / 100));
        if (vampThornsPct > 0) applyPlayerHeal(Math.round(refDmg * vampThornsPct / 100));
        // Thorns Nova: reflected damage bursts for a bonus (scales with ability rank)
        const novaBuff = (player.combatBuffs || []).find(b => b.type === "thornsNova" && b.expire > combatNow());
        if (novaBuff) {
            const novaDmg = Math.round(refDmg * 0.5 * (novaBuff.pow ?? 0.35));
            enemy.stats.hp -= novaDmg;
        }
    }
    // Aegis Thorns skill
    objectValidation(false);
    if (player.skills.includes("Aegis Thorns")) {
        // Enemies receive % of the damage they dealt
        const aegisDmg = Math.round((((cbSkillsCfg().aegisThorns || {}).ref ?? 20) * damage) / 100);
        enemy.stats.hp -= aegisDmg;
    }
    // Blood Tithe: taking damage heals % of max HP
    if (player.skills.includes("Blood Tithe") && damage > 0) {
        applyPlayerHeal(Math.round(player.stats.hpMax * ((cbSkillsCfg().bloodTithe || {}).heal ?? 6) / 100));
    }
    // Reflect buffs (Paladin abilities): reflect % of damage taken
    const reflectPct = buffAdd(player.combatBuffs, "reflectPct");
    if (reflectPct > 0 && damage > 0) {
        const refDmg = Math.round(damage * reflectPct / 100);
        enemy.stats.hp -= refDmg;
        addCombatLog(tParams("cb.reflects", { name: player.name, dmg: nFormatter(refDmg) }));
        spawnDamageNumber(refDmg, false);
    }
    // Lifesteal capped at max HP — uncapped overheal gave enemies free extra HP
    if (damage > 0) enemy.stats.hp = Math.min(enemy.stats.hpMax, enemy.stats.hp + lifesteal);
    addCombatLog(tParams("cb.dealtShield", {
        name: enemy.name,
        dmg: tParams("cb.dmgTypeLabel", { dmg: nFormatter(damage), type: dmgtype === "crit damage" ? t("cb.dmgCrit") : t("cb.dmgNormal") }),
        target: player.name,
        abs: absorbed > 0 ? tParams("cb.shieldAbsorbed", { abs: nFormatter(absorbed) }) : ""
    }));
    hpValidation();
    playerLoadStats();
    enemyLoadStats();

    // Damage effect
    let playerPanel = document.querySelector('#playerPanel');
    playerPanel.classList.add("animation-shake");
    playerPanel.classList.add("player-hit");
    setTimeout(() => {
        playerPanel.classList.remove("animation-shake");
        playerPanel.classList.remove("player-hit");
    }, 300);

    // Attack Timer
    if (player.inCombat) {
        setTimeout(() => {
            if (player.inCombat) {
                enemyAttack();
            }
        }, nextAtkDelay(1000 / enemyAtkSpdEff()));
    }
}

// ========== Combat Backlog ==========
const combatBacklog = [];

// Add a log to the combat backlog
const addCombatLog = (message) => {
    combatBacklog.push(message);
    // Bound the backlog: long boss fights would otherwise grow it without
    // limit and make every log update re-render hundreds of DOM nodes.
    if (combatBacklog.length > 200) combatBacklog.splice(0, combatBacklog.length - 200);
    updateCombatLog();
}

// Displays every combat activity
const updateCombatLog = () => {
    let combatLogBox = document.getElementById("combatLogBox");
    if (!combatLogBox) return; // panel not rendered (e.g. level-up outside combat view)
    combatLogBox.innerHTML = "";

    for (let message of combatBacklog.slice(-50)) {
        let logElement = document.createElement("p");
        logElement.innerHTML = message;
        combatLogBox.appendChild(logElement);
    }

    const combatEntries = combatLogBox.querySelectorAll("p");
    const combatLatest = combatEntries[combatEntries.length - 1];
    if (combatLatest) {
        combatLatest.classList.add("log-latest");
        if (/class="(?:Rare|Epic|Legendary|Heirloom)/.test(combatLatest.innerHTML)) combatLatest.classList.add("log-rare-flash");
    }

    if (enemyDead) {
        let button = document.createElement("div");
        button.className = "decision-panel";
        button.innerHTML = `<button id="battleButton">${t("cb.claim")}</button>`;
        combatLogBox.appendChild(button);
    }

    if (playerDead) {
        let button = document.createElement("div");
        button.className = "decision-panel";
        button.innerHTML = `<button id="battleButton">${t("cb.backToMenu")}</button>`;
        combatLogBox.appendChild(button);
        // Revive: once per 100-floor band, spend ALL gold (min 500K) to end the battle as a win
        if (reviveAvailable()) {
            let revivePanel = document.createElement("div");
            revivePanel.className = "decision-panel";
            revivePanel.innerHTML = `<button id="reviveButton">${tParams("cb.revive", { c: REVIVE_CRYSTAL_COST })}</button>`;
            combatLogBox.appendChild(revivePanel);
        }
    }

    // Flee becomes available 60s into combat — ESCAPE (super) unlocks it from the start
    if (!enemyDead && !playerDead && (combatSeconds >= 60 || ((player.equippedStats && player.equippedStats.saQuickFlee) > 0))) {
        let fleePanel = document.createElement("div");
        fleePanel.className = "decision-panel";
        fleePanel.innerHTML = `<button id="fleeButton">${t("cb.flee")}</button>`;
        combatLogBox.appendChild(fleePanel);
    }

    // EXECUTOR (super): spend 100 crystals to slay the enemy outright — bosses included
    if (!enemyDead && !playerDead && ((player.equippedStats && player.equippedStats.saGemKill) > 0) && (player.crystals || 0) >= 100) {
        let gemKillPanel = document.createElement("div");
        gemKillPanel.className = "decision-panel";
        gemKillPanel.innerHTML = `<button id="gemKillButton">${tParams("cb.gemKill", { c: 100 })}</button>`;
        combatLogBox.appendChild(gemKillPanel);
    }

    combatLogBox.scrollTop = combatLogBox.scrollHeight;
}

// Combat Timer
let combatSeconds = 0;

const startCombat = (battleMusic) => {
    bgmDungeon.pause();
    sfxEncounter.play();
    battleMusic.play();
    player.inCombat = true;
    player.combatBuffs = [];
    player.shield = 0;
    player.burstStacks = 0;
    player.hate = (player.equippedStats && player.equippedStats.saHateFix) > 0 ? 100 : (hateCfg().base ?? 0);
    player.invulnUntil = 0;
    player.abilityRecs = {};
    _freezeStart = 0;
    _frozenTotal = 0;
    _speedCacheAt = 0;
    player.momentumStacks = 0;
    player.secondWindUsed = false;
    player.adrenalineUsed = false;
    combatSeconds = 0;
    player.invulnTrueUntil = 0;
    player.bladeDanceStacks = 0;
    player.openerReady = true;
    player.hunterStacks = 0;
    player.surgeNext = null;
    player.chargeBrakeStacks = 0;
    player.chargeBrakeEmpowered = false;
    player.decoyReady = false;
    player.durabilityCur = (player.equippedStats && player.equippedStats.durability) || 0;
    player.trenchCur = 0;
    delete player.hot;
    if (enemy) { delete enemy.petrifyStacks; enemy.petrifiedUntil = 0; delete enemy.affixPoison; delete enemy.critBleedDot; }
    // ENTROPY (affix): the enemy's max HP crumbles X% at combat start —
    // bosses shake off most of it (boss cap lives in balance.js procFx).
    // One-shot per enemy: the flag persists in the save, so a mid-combat
    // reload re-running startCombat can never shred twice
    const entropyPct = (player.equippedStats && player.equippedStats.entropy) || 0;
    if (enemy && enemy.stats && entropyPct > 0 && enemy.stats.hpMax > 0 && !enemy.entropyShredded) {
        const bossCap = ((typeof BAL !== "undefined" && BAL.procFx) || {}).entropyBossCap ?? 5;
        const effPct = enemy.isBoss ? Math.min(entropyPct, bossCap) : entropyPct;
        const shred = Math.round(enemy.stats.hpMax * effPct / 100);
        if (shred > 0) {
            enemy.stats.hpMax = Math.max(1, enemy.stats.hpMax - shred);
            enemy.stats.hp = Math.min(enemy.stats.hp, enemy.stats.hpMax);
            enemy.stats.hpPercent = Math.round((enemy.stats.hp / enemy.stats.hpMax) * 100);
            enemy.entropyShredded = true;
            spawnProcPop("entropy");
            addCombatLog(tParams("cb.proc.entropy", { name: enemy.name }));
        }
    }
    // REGEN (standalone affix): recover % of max HP every 0.5s at any HP.
    // TRIAL's pair (trialRegen) keeps its original below-50% gate.
    if (playerRegenTimer) clearInterval(playerRegenTimer);
    playerRegenTimer = setInterval(() => {
        if (!player.inCombat || playerDead || enemyDead || combatSpeed() <= 0) return;
        if (player.stats.hp <= 0 || player.stats.hp >= player.stats.hpMax) return;
        const regen = (player.equippedStats && player.equippedStats.hpRegen) || 0;
        const trial = player.stats.hp < player.stats.hpMax * 0.5 ? ((player.equippedStats && player.equippedStats.trialRegen) || 0) : 0;
        if (regen + trial <= 0) return;
        applyPlayerHeal(Math.round(player.stats.hpMax * (regen + trial) / 100));
        refreshCombatHp();
    }, 500);
    endCombatAction = null;
    enemyDead = false;
    playerDead = false;
    if (enemy) {
        enemy.combatDebuffs = [];
        delete enemy.dot;
    }

    // Supporter joins the fight at full HP (仮仕様: 死亡はその戦闘限り)
    supporterSetup();

    // START DASH (affix): player and supporter attack speed +X% for the first 15s
    const _sdPct = (player.equippedStats && player.equippedStats.startDash) || 0;
    if (_sdPct > 0) {
        pushPlayerBuff("atkSpdMult", 1 + _sdPct / 100, 15);
        if (supporterAlive()) pushSupporterBuff("atkSpdMult", 1 + _sdPct / 100, 15);
        spawnProcPop("startDash", "player");
        addCombatLog(tParams("cb.proc.startDash", { pct: Math.round(_sdPct) }));
    }

    // Starts the timer for player and enemy attacks along with combat timer
    setTimeout(playerAttack, nextAtkDelay(1000 / player.stats.atkSpd));
    setTimeout(enemyAttack, nextAtkDelay(1000 / enemyAtkSpdEff()));
    if (supporterAlive()) {
        setTimeout(supporterAttack, nextAtkDelay(1000 / supporterCurrent().stats.atkSpd));
    }
    let dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(50%)";

    playerLoadStats();
    enemyLoadStats();

    // WARD / FURY: battles begin at no more than 75% HP
    if (((player.equippedStats && player.equippedStats.warded75) || 0) > 0 || ((player.equippedStats && player.equippedStats.fury75) || 0) > 0) {
        player.stats.hp = Math.min(player.stats.hp, Math.round(player.stats.hpMax * 0.75));
        playerLoadStats();
    }
    // RAPID: fast regen — heal a % of max HP every 0.1s
    if (playerRapidTimer) clearInterval(playerRapidTimer);
    playerRapidTimer = setInterval(() => {
        if (!player.inCombat || playerDead || enemyDead || combatSpeed() <= 0) return;
        const rapid = (player.equippedStats && player.equippedStats.rapidRegen) || 0;
        if (rapid <= 0 || player.stats.hp <= 0 || player.stats.hp >= player.stats.hpMax) return;
        applyPlayerHeal(Math.round(player.stats.hpMax * rapid / 100));
        refreshCombatHp();
    }, 100);

    dungeon.status.event = true;
    combatPanel.style.display = "flex";

    combatTimer = setInterval(combatCounter, 1000);
}

// Hard-stops every combat timer — used by endCombat and by run resets
// (quit/import/death) that bypass it. Phase flags (enemyDead/playerDead/
// endCombatAction) are deliberately NOT touched: hpValidation assigns the
// claim action and then calls endCombat, so clearing them here would
// soft-lock the battle.
const stopCombatTimers = () => {
    if (combatTimer) { clearInterval(combatTimer); combatTimer = null; }
    if (playerRegenTimer) { clearInterval(playerRegenTimer); playerRegenTimer = null; }
    if (playerRapidTimer) { clearInterval(playerRapidTimer); playerRapidTimer = null; }
    combatSeconds = 0;
    // 対象選択モードは戦闘スコープ — quit/import/death等endCombat迂回経路でも必ず解除
    clearAllyTargeting();
    // 譲渡到着トーストは戦闘中キューイング — 戦闘終了の合流点で放出
    if (typeof trFlushTransferToast === "function") trFlushTransferToast();
};

const endCombat = () => {
    bgmBattleMain.stop();
    bgmBattleGuardian.stop();
    bgmBattleBoss.stop();
    sfxCombatEnd.play();
    player.inCombat = false;
    // Skill validation
    if (player.skills.includes("Rampager")) {
        // Remove Rampager attack buff
        objectValidation();
        player.baseStats.atk -= player.tempStats.atk;
        player.tempStats.atk = 0;
        saveData();
    }
    // Stops every timer in combat
    stopCombatTimers();
    clearAllyTargeting();
    saveData();
}

// ===== Ally-target ability casting (パネルクリック式対象選択) =====
// 回復/バフ「のみ」の技(ally:true)は、自分かサポーターかを選んで発動する。
// 技ボタン→選択モード(対象パネルが光る)→メンバーパネルクリックで確定。
// Esc/右クリック/パネル外クリック/同じ技再押しでキャンセル。
let pendingAllyAbility = null; // { side: "player"|"supporter", id }

const clearAllyTargeting = () => {
    pendingAllyAbility = null;
    combatPanel.classList.remove("targeting");
    combatPanel.querySelectorAll(".party-card.targetable, .ability-btn.awaiting").forEach(el => el.classList.remove("targetable", "awaiting"));
};

const enterAllyTargeting = (side, id) => {
    pendingAllyAbility = { side, id };
    combatPanel.classList.add("targeting");
    const pp = document.querySelector("#playerPanel");
    if (pp) pp.classList.add("targetable");
    const sp = document.querySelector("#supporterPanel");
    if (sp && supporterAlive()) sp.classList.add("targetable");
    const btn = combatPanel.querySelector(`[data-${side === "player" ? "ab" : "sab"}="${id}"]`);
    if (btn) btn.classList.add("awaiting");
    addCombatLog(t("cb.ab.pickTarget"));
};

// プレイヤー技ボタン入口 — ally技&サポーター生存時は対象選択、それ以外は自分に即発動
const requestAbilityCast = (id) => {
    const a = ABILITIES[id];
    if (!a) return;
    if (pendingAllyAbility) {
        const same = pendingAllyAbility.side === "player" && pendingAllyAbility.id === id;
        clearAllyTargeting();
        if (same) return; // 同じ技を再押し = キャンセル
    }
    if (a.ally && supporterAlive()) {
        if (!abilityReady(id)) { sfxDeny.play(); return; }
        enterAllyTargeting("player", id);
    } else useAbility(id, "player");
};

// サポーター技ボタン入口 — ally技は常に2択(プレイヤー or 発動者自身)
const requestSupporterCast = (id) => {
    const def = supporterDef();
    const a = def && (def.abilities || []).find(x => x.id === id);
    if (!a) return;
    if (pendingAllyAbility) {
        const same = pendingAllyAbility.side === "supporter" && pendingAllyAbility.id === id;
        clearAllyTargeting();
        if (same) return;
    }
    if (a.ally) {
        if (!supporterAlive() || !supporterAbilityReady(id)) { sfxDeny.play(); return; }
        enterAllyTargeting("supporter", id);
    } else useSupporterAbility(id);
};

// メンバーパネルクリックで対象確定(combatPanelは永続div — delegatedで一度だけ)
combatPanel.addEventListener("click", (e) => {
    if (!pendingAllyAbility) return;
    if (e.target.closest(".ability-btn")) return; // ボタン自体のハンドラに任せる
    const panel = e.target.closest(".party-card");
    if (panel && panel.classList.contains("targetable")) {
        const target = panel.id === "supporterPanel" ? "supporter" : "player";
        if (target === "supporter" && !supporterAlive()) { clearAllyTargeting(); return; }
        const p = pendingAllyAbility;
        clearAllyTargeting();
        if (p.side === "player") useAbility(p.id, target);
        else useSupporterAbility(p.id, target);
    } else {
        clearAllyTargeting(); // パネル外クリック = キャンセル
    }
});
// パネル外(モーダル外)クリックでもキャンセル
document.addEventListener("click", (e) => {
    if (pendingAllyAbility && !e.target.closest("#combatPanel")) clearAllyTargeting();
});
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pendingAllyAbility) clearAllyTargeting();
});
document.addEventListener("contextmenu", (e) => {
    if (pendingAllyAbility && e.target.closest("#combatPanel")) { e.preventDefault(); clearAllyTargeting(); }
});

const combatCounter = () => {
    if (combatSpeed() <= 0) return; // combat time frozen: dots/regen/flee timer pause too
    combatSeconds++;
    combatSecondTick();
    updateSupporterBar();
    if (combatSeconds === 60 && player.inCombat && !enemyDead && !playerDead) {
        addCombatLog(t("combat.fleeReady"));
    }
}

// ========== Revive (once per 20-floor difficulty tier, costs 5 crystals) ==========
const REVIVE_CRYSTAL_COST = 5;
const reviveBand = () => diffTierOfFloor(dungeon.progress.floor);
const reviveAvailable = () => {
    player.reviveUsedBands = player.reviveUsedBands || {};
    // enemyDead: volatile kill already ended the fight — revive can't claim victory
    return !enemyDead && !player.reviveUsedBands[reviveBand()] && (player.crystals || 0) >= REVIVE_CRYSTAL_COST;
};
const reviveCombat = () => {
    if (!reviveAvailable()) { sfxDeny.play(); return; }
    sfxConfirm.play();
    player.reviveUsedBands[reviveBand()] = true;
    player.crystals -= REVIVE_CRYSTAL_COST;
    player.stats.hp = Math.max(1, Math.round(player.stats.hpMax * 0.5));
    player.stats.hpPercent = Math.round((player.stats.hp / player.stats.hpMax) * 100);
    playerDead = false;
    // The battle ends as a victory: enemy is defeated and rewards are granted
    enemy.stats.hp = 0;
    hpValidation();
    playerLoadStats();
    saveData();
};

// EXECUTOR (super): spend 100 crystals — the enemy falls outright, victory
// rewards flow through the normal hpValidation path.
const gemKillExecute = () => {
    if (((player.equippedStats && player.equippedStats.saGemKill) > 0) === false) { sfxDeny.play(); return; }
    if ((player.crystals || 0) < 100) { sfxDeny.play(); return; }
    sfxConfirm.play();
    player.crystals -= 100;
    addCombatLog(tParams("cb.proc.gemKill", { name: player.name, target: enemy.name }));
    enemy.stats.hp = 0;
    hpValidation();
    playerLoadStats();
    saveData();
};

// Flee mid-combat: no rewards, return to dungeon exploration
const fleeCombat = () => {
    sfxConfirm.play();
    endCombat();
    // Fleeing with the level-up popup open would strand it (and its 50%
    // brightness filter) over the exploration screen — close both.
    const _lpF = document.querySelector("#lvlupPanel");
    if (_lpF) _lpF.style.display = "none";
    combatPanel.style.filter = "";
    addDungeonLog(tParams("dgn.log.fleeFrom", { name: enemy.name }));

    // Guardian flee rewinds the pre-emptive room/floor advance — the boss is
    // unbeaten, so progression must not stand. guardRewind lives on the enemy
    // object, scoping it strictly to this guardian fight (it regenerates per
    // battle), and it survives save/reload mid-fight via enemyData.
    if (enemy && enemy.guardRewind) {
        dungeon.progress.floor = enemy.guardRewind.floor;
        dungeon.progress.room = enemy.guardRewind.room;
        dungeon.action = 0;
        resetRoomKillQuota();
        loadDungeonProgress();
    }

    let dimDungeon = document.querySelector('#dungeon-main');
    dimDungeon.style.filter = "brightness(100%)";
    bgmDungeon.play();

    dungeon.status.event = false;
    combatPanel.style.display = "none";
    enemyDead = false;
    combatBacklog.length = 0;
    saveData();
}

const showCombatInfo = () => {
    document.querySelector('#combatPanel').innerHTML = `
    <div class="content">
        <div class="battle-info-panel" id="enemyPanel">
            <div class="grid-room" role="img" aria-label="grid dungeon" aria-hidden="true"><img class="battle-bg" src="./assets/bg/battle.jpg" alt=""><div class="stage">
                <div class="fill f-left"></div>
                <div class="fill f-right"></div>
                <div class="fill f-top"></div>
                <div class="fill f-bottom"></div>
                <div class="back"></div>
                <div class="lines">
                <div class="back-grid"></div>
                <div class="ring" style="--k:1"></div>
                <div class="ring" style="--k:2"></div>
                <div class="ring" style="--k:3"></div>
                <div class="ring" style="--k:4"></div>
                <div class="ring" style="--k:5"></div>
                <div class="ring" style="--k:6"></div>
                <div class="ring" style="--k:7"></div>
                <div class="ring" style="--k:8"></div>
                <div class="frame"></div>
                <i class="ray" style="--a:-143.1301deg;--r:0.62500"></i>
                <i class="ray" style="--a:-135.0000deg;--r:0.53033"></i>
                <i class="ray" style="--a:-123.6901deg;--r:0.45069"></i>
                <i class="ray" style="--a:-108.4349deg;--r:0.39528"></i>
                <i class="ray" style="--a:-90.0000deg;--r:0.37500"></i>
                <i class="ray" style="--a:-71.5651deg;--r:0.39528"></i>
                <i class="ray" style="--a:-56.3099deg;--r:0.45069"></i>
                <i class="ray" style="--a:-45.0000deg;--r:0.53033"></i>
                <i class="ray" style="--a:-36.8699deg;--r:0.62500"></i>
                <i class="ray" style="--a:143.1301deg;--r:0.62500"></i>
                <i class="ray" style="--a:135.0000deg;--r:0.53033"></i>
                <i class="ray" style="--a:123.6901deg;--r:0.45069"></i>
                <i class="ray" style="--a:108.4349deg;--r:0.39528"></i>
                <i class="ray" style="--a:90.0000deg;--r:0.37500"></i>
                <i class="ray" style="--a:71.5651deg;--r:0.39528"></i>
                <i class="ray" style="--a:56.3099deg;--r:0.45069"></i>
                <i class="ray" style="--a:45.0000deg;--r:0.53033"></i>
                <i class="ray" style="--a:36.8699deg;--r:0.62500"></i>
                <i class="ray" style="--a:-153.4349deg;--r:0.55902"></i>
                <i class="ray" style="--a:-165.9638deg;--r:0.51539"></i>
                <i class="ray" style="--a:180.0000deg;--r:0.50000"></i>
                <i class="ray" style="--a:165.9638deg;--r:0.51539"></i>
                <i class="ray" style="--a:153.4349deg;--r:0.55902"></i>
                <i class="ray" style="--a:-26.5651deg;--r:0.55902"></i>
                <i class="ray" style="--a:-14.0362deg;--r:0.51539"></i>
                <i class="ray" style="--a:0.0000deg;--r:0.50000"></i>
                <i class="ray" style="--a:14.0362deg;--r:0.51539"></i>
                <i class="ray" style="--a:26.5651deg;--r:0.55902"></i>
                </div>
            </div></div>
            <p>${enemy.name} Lv.${enemy.lvl}${enemyModLabel()}</p>
            <div class="battle-bar empty-bar hp bb-hp${enemy.isBoss ? " boss-hp" : ""}">
                <div class="battle-bar dmg bb-hp" id="enemy-hp-dmg"></div>
                <div class="battle-bar current bb-hp" id="enemy-hp-battle"></div>
                <div class="bar-text" id="enemy-hp-text">&nbsp;${nFormatter(enemy.stats.hp)}/${nFormatter(enemy.stats.hpMax)} (${enemy.stats.hpPercent}%)</div>
            </div>
            <div id="dmg-container" class="dmg-container"></div>
            <div id="enemy-sprite-wrap"${enemy.image.name.startsWith('slime') ? ' class="is-slime"' : ''}>
                <img src="./assets/sprites/${enemy.image.name}${enemy.image.type}" alt="${enemy.name}" id="enemy-sprite">
            </div>
            <div id="speed-ctl">
                <span id="speed-label"><span class="speed-cap">${t("combat.speed")}</span><span id="speed-num">×${combatSpeed().toFixed(1)}</span></span>
                <div class="speed-gauge">
                    <div class="sg-track"><div class="sg-fill" id="speed-fill"></div></div>
                    <div class="sg-notch" id="speed-notch"></div>
                    <input type="range" id="battle-speed" min="0" max="1.5" step="0.1" value="${combatSpeed()}" title="${t("combat.speed")}" aria-label="${t("combat.speed")}">
                </div>
            </div>
        </div>
        <div id="partyRow">
            <div class="battle-info-panel primary-panel party-card" id="playerPanel">
                <div class="pc-head"><p id="player-combat-info"></p><span class="hate-chip" id="player-hate-chip"></span></div>
                <div class="battle-bar empty-bar bb-hp">
                    <div class="battle-bar dmg bb-hp" id="player-hp-dmg"></div>
                    <div class="battle-bar current bb-hp" id="player-hp-battle"></div>
                    <div class="bar-text" id="player-hp-text">&nbsp;${nFormatter(player.stats.hp)}/${nFormatter(player.stats.hpMax)} (${player.stats.hpPercent}%)</div>
                </div>
                <div class="battle-bar empty-bar bb-xb">
                    <div class="battle-bar current bb-xb" id="player-exp-bar"></div>
                </div>
                <div id="ability-bar"></div>
            </div>
            <div class="battle-info-panel primary-panel party-card" id="supporterPanel" style="display:none">
                <div class="pc-head"><p id="supporter-info"></p><span class="hate-chip" id="supporter-hate-chip"></span></div>
                <div class="battle-bar empty-bar bb-hp">
                    <div class="battle-bar dmg bb-hp" id="supporter-hp-dmg"></div>
                    <div class="battle-bar current bb-hp" id="supporter-hp-battle"></div>
                    <div class="bar-text" id="supporter-hp-text"></div>
                </div>
                <div class="battle-bar empty-bar bb-hate">
                    <div class="battle-bar current bb-hate" id="supporter-hate-bar"></div>
                </div>
                <div id="supporter-ability-bar"></div>
            </div>
        </div>
        <div class="logBox primary-panel">
            <div id="combatLogBox"></div>
        </div>
    </div>
    `;
    renderAbilityBar();
    supporterLoadStats();
    const speedSlider = document.querySelector("#battle-speed");
    if (speedSlider) {
        const speedFill = document.querySelector("#speed-fill");
        const speedNotch = document.querySelector("#speed-notch");
        const syncSpeedGauge = () => {
            const pct = Math.min(100, Math.max(0, (parseFloat(speedSlider.value) || 0) / 1.5 * 100));
            speedFill.style.height = pct + "%";
            speedNotch.style.bottom = "calc(" + pct + "% - 0.26rem)";
        };
        speedSlider.oninput = () => {
            const v = Math.min(1.5, Math.max(0, parseFloat(speedSlider.value) || 0));
            localStorage.setItem("battleSpeed", String(v));
            document.querySelector("#speed-num").textContent = "×" + v.toFixed(1);
            syncSpeedGauge();
        };
        syncSpeedGauge();
    }
    const logBox = document.getElementById("combatLogBox");
    logBox.addEventListener("click", (e) => {
        if (e.target.closest("#battleButton") && endCombatAction) {
            const action = endCombatAction;
            endCombatAction = null;
            action();
        }
        if (e.target.closest("#reviveButton") && playerDead) reviveCombat();
        if (e.target.closest("#fleeButton") && player.inCombat && !enemyDead && !playerDead) fleeCombat();
        if (e.target.closest("#gemKillButton") && player.inCombat && !enemyDead && !playerDead) gemKillExecute();
    });
}