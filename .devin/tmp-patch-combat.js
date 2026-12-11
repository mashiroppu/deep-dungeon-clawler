// Patch combat.js: enemy-side mitigations, decoy, flee/gemkill/crystal supers, startDash
const fs = require("fs");
let s = fs.readFileSync("assets/js/combat.js", "utf8");
const CRLF = s.includes("\r\n");
const nl = (t) => (CRLF ? t.replace(/\n/g, "\r\n") : t);
const rep = (a, b) => {
    a = nl(a); b = nl(b);
    if (!s.includes(a)) throw new Error("NOT FOUND: " + JSON.stringify(a.slice(0, 80)));
    s = s.split(a).join(b);
};

// ---- 1. applyPlayerHeal — LIFELINK super: player heals also reach the supporter ----
rep(`    // SURGE: healing empowers the next attack for a short window
    const surgePct = (player.equippedStats && player.equippedStats.healSurge) || 0;
    if (amount > 0 && surgePct > 0) {
        player.surgeNext = { pct: surgePct, expire: combatNow() + (((typeof BAL !== "undefined" && BAL.surge) || {}).windowSec ?? 5) * 1000 };
    }
};`,
`    // SURGE: healing empowers the next attack for a short window
    const surgePct = (player.equippedStats && player.equippedStats.healSurge) || 0;
    if (amount > 0 && surgePct > 0) {
        player.surgeNext = { pct: surgePct, expire: combatNow() + (((typeof BAL !== "undefined" && BAL.surge) || {}).windowSec ?? 5) * 1000 };
    }
    // LIFELINK (super): player healing also reaches the supporter — same share
    // of the player's max HP applied to the supporter's max HP.
    if (healed > 0 && ((player.equippedStats && player.equippedStats.saHealShare) > 0) && typeof supporterAlive === "function" && supporterAlive()) {
        const _sup = supporterCurrent();
        const share = Math.round(_sup.stats.hpMax * (healed / player.stats.hpMax));
        if (share > 0 && _sup.stats.hp < _sup.stats.hpMax) {
            _sup.stats.hp = Math.min(_sup.stats.hpMax, _sup.stats.hp + share);
            if (typeof supporterLoadStats === "function") supporterLoadStats();
        }
    }
};`);

// ---- 2. enemyAttack player-side: BULWARK / FRAGILE / FORTITUDE / decoy ----
// anchor: right before "Shield absorb"
rep(`    // Shield absorb
    let absorbed = 0;
    if (!sup && player.shield > 0) {`,
`    // BULWARK (super): all damage taken -33%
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

    // Shield absorb
    let absorbed = 0;
    if (!sup && player.shield > 0) {`);

// ---- 3. crystal drop — FORTUNE super ----
rep(`        if (enemy.crystalDrop || (enemy.named && Math.random() < 1 / 3)) {
            const gems = (enemy.crystalDrop ? 2 : 1) + diffTierOfFloor(dungeon.progress.floor);
            player.crystals = (player.crystals || 0) + gems;
            addCombatLog(tParams("cb.crystalDrop", { name: enemy.name, n: gems }));`,
`        // FORTUNE (super): any enemy has a 25% chance to drop an extra crystal
        const _saGemLuck = ((player.equippedStats && player.equippedStats.saGemDrop) > 0) && Math.random() * 100 < 25;
        if (enemy.crystalDrop || (enemy.named && Math.random() < 1 / 3) || _saGemLuck) {
            const gems = (enemy.crystalDrop ? 2 : 1) + diffTierOfFloor(dungeon.progress.floor);
            player.crystals = (player.crystals || 0) + gems;
            addCombatLog(tParams("cb.crystalDrop", { name: enemy.name, n: gems }));`);

// ---- 4. flee — ESCAPE super: available from combat start ----
rep(`    // Flee becomes available 60s into combat
    if (!enemyDead && !playerDead && combatSeconds >= 60) {`,
`    // Flee becomes available 60s into combat — ESCAPE (super) unlocks it from the start
    if (!enemyDead && !playerDead && (combatSeconds >= 60 || ((player.equippedStats && player.equippedStats.saQuickFlee) > 0))) {`);

// ---- 5. EXECUTOR super — crystal instant-kill button (same decision-panel pattern) ----
rep(`    // Flee becomes available 60s into combat — ESCAPE (super) unlocks it from the start
    if (!enemyDead && !playerDead && (combatSeconds >= 60 || ((player.equippedStats && player.equippedStats.saQuickFlee) > 0))) {
        let fleePanel = document.createElement("div");
        fleePanel.className = "decision-panel";
        fleePanel.innerHTML = \`<button id="fleeButton">\${t("cb.flee")}</button>\`;
        combatLogBox.appendChild(fleePanel);
    }`,
`    // Flee becomes available 60s into combat — ESCAPE (super) unlocks it from the start
    if (!enemyDead && !playerDead && (combatSeconds >= 60 || ((player.equippedStats && player.equippedStats.saQuickFlee) > 0))) {
        let fleePanel = document.createElement("div");
        fleePanel.className = "decision-panel";
        fleePanel.innerHTML = \`<button id="fleeButton">\${t("cb.flee")}</button>\`;
        combatLogBox.appendChild(fleePanel);
    }

    // EXECUTOR (super): spend 100 crystals to slay the enemy outright — bosses included
    if (!enemyDead && !playerDead && ((player.equippedStats && player.equippedStats.saGemKill) > 0) && (player.crystals || 0) >= 100) {
        let gemKillPanel = document.createElement("div");
        gemKillPanel.className = "decision-panel";
        gemKillPanel.innerHTML = \`<button id="gemKillButton">\${tParams("cb.gemKill", { c: 100 })}</button>\`;
        combatLogBox.appendChild(gemKillPanel);
    }`);

// ---- 6. gem kill click handler + executor implementation ----
rep(`        if (e.target.closest("#fleeButton") && player.inCombat && !enemyDead && !playerDead) fleeCombat();`,
`        if (e.target.closest("#fleeButton") && player.inCombat && !enemyDead && !playerDead) fleeCombat();
        if (e.target.closest("#gemKillButton") && player.inCombat && !enemyDead && !playerDead) gemKillExecute();`);

// anchor gemKillExecute next to fleeCombat
rep(`// Flee mid-combat: no rewards, return to dungeon exploration
const fleeCombat = () => {`,
`// EXECUTOR (super): spend 100 crystals — the enemy falls outright, victory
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
const fleeCombat = () => {`);

// ---- 7. startCombat: charge/decoy resets + START DASH + hate pin ----
rep(`    player.hunterStacks = 0;
    player.surgeNext = null;
    delete player.hot;`,
`    player.hunterStacks = 0;
    player.surgeNext = null;
    player.chargeBrakeStacks = 0;
    player.chargeBrakeEmpowered = false;
    player.decoyReady = false;
    delete player.hot;`);
rep(`    player.hate = hateCfg().base ?? 0;
    player.invulnUntil = 0;`,
`    player.hate = (player.equippedStats && player.equippedStats.saHateFix) > 0 ? 100 : (hateCfg().base ?? 0);
    player.invulnUntil = 0;`);
rep(`    // Supporter joins the fight at full HP (仮仕様: 死亡はその戦闘限り)
    supporterSetup();`,
`    // Supporter joins the fight at full HP (仮仕様: 死亡はその戦闘限り)
    supporterSetup();

    // START DASH (affix): player and supporter attack speed +X% for the first 15s
    const _sdPct = (player.equippedStats && player.equippedStats.startDash) || 0;
    if (_sdPct > 0) {
        pushPlayerBuff("atkSpdMult", 1 + _sdPct / 100, 15);
        if (supporterAlive()) pushSupporterBuff("atkSpdMult", 1 + _sdPct / 100, 15);
        spawnProcPop("startDash", "player");
        addCombatLog(tParams("cb.proc.startDash", { pct: Math.round(_sdPct) }));
    }`);

fs.writeFileSync("assets/js/combat.js", s);
console.log("combat.js patched");
