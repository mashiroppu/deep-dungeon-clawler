// Final probe on ONE reused id (updates don't consume mint quota; 1.3s gaps beat the 1s rule).
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };
const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return (await r.json().catch(() => null)) || {};
};
const item = (extra) => JSON.stringify(Object.assign({
    type: "sword", rarity: "epic", category: "weapon", lvl: 5, tier: 1, value: 500,
    stats: [{ atk: 120 }],
}, extra || {}));
const mkData = (items, slots) => ({
    playerData: JSON.stringify({
        lvl: 10, gold: 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
        stats: { hp: 500, hpMax: 500, atk: 200 },
        inventory: { equipment: items }, equipped: [], dungeonSlots: slots || [],
    }),
    dungeonData: null, enemyData: null,
});
(async () => {
    const id = "pf" + Date.now().toString(36) + "zzzzzzzzzzzzzz";
    const tests = [
        ["baseline", mkData([item()], [])],
        ["super affix", mkData([item({ affixes: [{ key: "saCrysGain", value: 25, super: true }] })], [])],
        ["9 affixes", mkData([item({ affixes: new Array(9).fill({ key: "atkPct", value: 5 }) })], [])],
        ["tag len 10", mkData([item({ tags: ["0123456789"] })], [])],
        ["stats value 1e7+", mkData([item({ stats: [{ atk: 10000001 }] })], [])],
        ["big slots 600KB", mkData([item()], new Array(5).fill({
            dungeon: { progress: { floor: 3 }, backlog: new Array(50).fill("y".repeat(1800)) },
            player: { lvl: 5, _equipment: new Array(100).fill(item()) }, savedAt: 1,
        }))],
    ];
    for (const [label, data] of tests) {
        const kb = Math.round(JSON.stringify(data).length / 1024);
        const r = await post({ p_id: id, p_data: data, p_flags: { suspect: 0 } });
        console.log((r.ok ? "OK  " : "REJ ") + label + " (" + kb + "KB)" + (r.error ? " err:" + r.error : ""));
        await new Promise(res => setTimeout(res, 1300));
    }
})().catch(e => console.error("ERR", e.message));
