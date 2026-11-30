/* ambience.js — ambient layer driver
   塵パーティクルを生成し、探索/休憩/戦闘の状態を body クラスに反映する。
   表現は全て ambience.css 側。ここでは状態検出と粒子のばらつきだけ。 */
(() => {
    const rand = (min, max) => min + Math.random() * (max - min);

    // ---- 塵パーティクル生成 ----
    const dust = document.getElementById("ambience-dust");
    if (dust) {
        const count = window.matchMedia("(pointer: coarse)").matches ? 16 : 30;
        const frag = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
            const p = document.createElement("i");
            const gold = Math.random() < 0.35;
            p.style.setProperty("--x", rand(0, 100) + "%");
            p.style.setProperty("--s", rand(2, 5) + "px");
            p.style.setProperty("--dur", rand(14, 30) + "s");
            // 負のdelayで途中から漂い始め、最初から満遍なく散らす
            p.style.setProperty("--delay", -rand(0, 30) + "s");
            p.style.setProperty("--sw", rand(-34, 34) + "px");
            p.style.setProperty("--tw", rand(0.25, 0.8));
            p.style.background = gold
                ? "radial-gradient(circle, rgba(255,232,170,.95), rgba(255,214,140,.30) 60%, transparent 75%)"
                : "radial-gradient(circle, rgba(214,222,225,.55), rgba(200,205,210,.12) 60%, transparent 75%)";
            frag.appendChild(p);
        }
        dust.appendChild(frag);
    }

    // ---- 状態検出: 戦闘パネル表示 / ダンジョンの pause 状態 ----
    const combatPanel = document.getElementById("combatPanel");
    const tick = () => {
        const inCombat = !!combatPanel && getComputedStyle(combatPanel).display !== "none";
        const paused =
            typeof dungeon !== "undefined" &&
            dungeon &&
            dungeon.status &&
            dungeon.status.paused === true;
        document.body.classList.toggle("in-combat", inCombat);
        document.body.classList.toggle("is-paused", !inCombat && paused);
        document.body.classList.toggle("is-exploring", !inCombat && !paused);
    };
    tick();
    setInterval(tick, 700);
})();
