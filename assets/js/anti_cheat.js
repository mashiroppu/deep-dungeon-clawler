// ===== Client-side anti-cheat signals =====
// Honest scope: a bookmarklet/devtools console OWNS this page — no client
// check can truly prevent tampering, and anything that blocks gameplay on
// suspicion punishes false positives. These layers only (a) raise the
// effort for casual console edits and (b) feed a flag into the cloud save
// payload (p_flags.suspect) that server-side review can consume.

let __suspectCount = 0; // read by cloud_save.js when building the save payload

// 1) Freeze the balance table after balance_override.js has applied its
// diffs. In-memory knob edits (BAL.loot.rarity.Legendary = 1) silently
// no-op in sloppy mode instead of skewing the whole game.
(function freezeBalance() {
    const deep = (o) => {
        if (!o || typeof o !== "object") return;
        Object.values(o).forEach(deep);
        try { Object.freeze(o); } catch (e) {}
    };
    try { if (typeof BAL !== "undefined" && BAL) deep(BAL); } catch (e) {}
})();

// 2) Devtools timing trap. `debugger` is a no-op when devtools are closed;
// with them open it pauses execution, making the measured delta jump.
// Throttled (~45 s) so legitimate devs are only mildly interrupted; it
// never blocks or alters state beyond the suspect counter.
setInterval(() => {
    try {
        const t0 = performance.now();
        debugger;
        if (performance.now() - t0 > 120) __suspectCount++;
    } catch (e) {}
}, 45000);

// 3) Self-XSS console banner — cheap deterrent against paste-and-run scams
// ("paste this code for free crystals"). Cosmetic by design.
try {
    console.log("%cSTOP — ここにコードを貼り付けないでください", "font-size:22px;color:#c0392b;font-weight:bold;");
    console.log("%cPasting code here can steal your save or corrupt your game. There are no cheat codes.", "color:#c0392b;");
} catch (e) {}
