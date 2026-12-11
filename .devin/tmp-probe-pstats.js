// Probe player-stats magnitude limits on the live server.
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };
const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return (await r.json().catch(() => null)) || {};
};
const mkData = (stats, gold) => ({
    playerData: JSON.stringify({
        lvl: 10, gold: gold ?? 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
        stats, inventory: { equipment: [] }, equipped: [], dungeonSlots: [],
    }),
    dungeonData: null, enemyData: null,
});
(async () => {
    const id = "ps" + Date.now().toString(36) + "zzzzzzzzzzzzzz";
    const base = { hp: 500, hpMax: 500, atk: 200 };
    const tests = [
        ["hpMax 10M", Object.assign({}, base, { hpMax: 10000000, hp: 10000000 })],
        ["hpMax 100M", Object.assign({}, base, { hpMax: 100000000, hp: 100000000 })],
        ["hpMax 1e9", Object.assign({}, base, { hpMax: 1000000000, hp: 1000000000 })],
        ["hpMax 1e10-1", Object.assign({}, base, { hpMax: 9999999999, hp: 9999999999 })],
        ["hpMax 1e10+1", Object.assign({}, base, { hpMax: 10000000001, hp: 10000000001 })],
        ["atk 100M", Object.assign({}, base, { atk: 100000000 })],
        ["gold 1e9", base, 1000000000],
        ["gold 1e10+1", base, 10000000001],
    ];
    for (const [label, stats, gold] of tests) {
        const r = await post({ p_id: id, p_data: mkData(stats, gold), p_flags: { suspect: 0 } });
        console.log((r.ok ? "OK  " : "REJ ") + label + (r.error ? " err:" + r.error : ""));
        await new Promise(res => setTimeout(res, 1300));
    }
})().catch(e => console.error("ERR", e.message));
