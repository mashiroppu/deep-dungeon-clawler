// Bisect the live server's item-stat magnitude limit.
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };
const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return (await r.json().catch(() => null)) || {};
};
const item = (stats) => JSON.stringify({
    type: "Weapon", rarity: "Heirloom", category: "Sword", lvl: 999, tier: 10, value: 1000,
    stats, uid: "probeuid0001", gift: true,
});
const mkData = (items) => ({
    playerData: JSON.stringify({
        lvl: 10, gold: 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
        stats: { hp: 500, hpMax: 500, atk: 200 },
        inventory: { equipment: items }, equipped: [], dungeonSlots: [],
    }),
    dungeonData: null, enemyData: null,
});
(async () => {
    const id = "pb" + Date.now().toString(36) + "zzzzzzzzzzzzzz";
    const tests = [
        ["atk 600k", [item([{ atk: 600000 }])]],
        ["atk 1M exactly", [item([{ atk: 1000000 }])]],
        ["atk 1M+1", [item([{ atk: 1000001 }])]],
        ["atk 2M", [item([{ atk: 2000000 }])]],
        ["hp 1M", [item([{ hp: 1000000 }])]],
        ["two entries 500k+100k", [item([{ atk: 500000 }, { def: 100000 }])]],
        ["negative -2M", [item([{ atk: -2000000 }])]],
    ];
    for (const [label, items] of tests) {
        const r = await post({ p_id: id, p_data: mkData(items), p_flags: { suspect: 0 } });
        console.log((r.ok ? "OK  " : "REJ ") + label + (r.error ? " err:" + r.error : ""));
        await new Promise(res => setTimeout(res, 1300));
    }
})().catch(e => console.error("ERR", e.message));
