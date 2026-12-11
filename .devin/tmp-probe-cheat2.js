// Re-probe: adjusted cheat set must pass the live server, incl. equipped state.
const fs = require("fs");
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };
const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return (await r.json().catch(() => null)) || {};
};
const cheat = JSON.parse(fs.readFileSync("cheat-items.json", "utf8"));
const asEntry = (raw) => JSON.stringify(Object.assign({}, raw, { uid: "probeuid0001", gift: true }));
const cheatStrings = cheat.items.map(asEntry);
const cheatObjs = cheat.items.map(raw => Object.assign({}, raw, { uid: "probeuid0001", gift: true }));

const mkData = (items, equipped, playerExtra) => ({
    playerData: JSON.stringify(Object.assign({
        lvl: 10, gold: 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
        stats: { hp: 500, hpMax: 500, atk: 200 },
        inventory: { equipment: items }, equipped: equipped || [], dungeonSlots: [],
    }, playerExtra || {})),
    dungeonData: null, enemyData: null,
});

(async () => {
    const id = "pd" + Date.now().toString(36) + "zzzzzzzzzzzzzz";
    // player stats with full set equipped: flat hp sum ~6.6M + multipliers, atk ~1.1M
    const cheatStats = { hp: 7500000, hpMax: 7500000, atk: 1100000, def: 380000, atkSpd: 3.8, vamp: 80, critRate: 200, critDmg: 1100, dodge: 40, acc: 0 };
    const tests = [
        ["baseline", mkData([], [], {})],
        ["8 cheat items in inventory", mkData(cheatStrings, [], {})],
        ["all equipped + cheat player stats", mkData([], cheatObjs, { stats: cheatStats })],
        ["equipped + deep-run state (lvl 500, floor-ish)", mkData([], cheatObjs, { stats: cheatStats, lvl: 500, kills: 90000, gold: 4000000 })],
    ];
    for (const [label, data] of tests) {
        const kb = Math.round(JSON.stringify(data).length / 1024);
        const r = await post({ p_id: id, p_data: data, p_flags: { suspect: 0 } });
        console.log((r.ok ? "OK  " : "REJ ") + label + " (" + kb + "KB)" + (r.error ? " err:" + r.error : ""));
        await new Promise(res => setTimeout(res, 1300));
    }
})().catch(e => console.error("ERR", e.message));
