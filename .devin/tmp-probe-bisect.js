// Bisect WHICH field the server validation rejects.
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };
const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return (await r.json().catch(() => null)) || {};
};

const baseItem = () => ({ type: "sword", rarity: "epic", category: "weapon", lvl: 5, tier: 1, value: 500, stats: [{ atk: 120 }] });
const mkData = (itemObj) => ({
    playerData: JSON.stringify({
        lvl: 10, gold: 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
        stats: { hp: 500, hpMax: 500, atk: 200, def: 100, atkSpd: 1.5 },
        inventory: { equipment: itemObj ? [JSON.stringify(itemObj)] : [] },
        equipped: [], dungeonSlots: [],
    }),
    dungeonData: null, enemyData: null,
});

(async () => {
    const variants = [
        ["no items at all", null],
        ["plain item", baseItem()],
        ["+durability stats", { ...baseItem(), stats: [{ atk: 120 }, { durabilityCur: 44 }, { durabilityMax: 50 }] }],
        ["+saSpdOver stat", { ...baseItem(), stats: [{ atk: 120 }, { saSpdOver: 1 }] }],
        ["+affix plain", { ...baseItem(), affixes: [{ key: "atkPct", value: 10 }] }],
        ["+affix super flag", { ...baseItem(), affixes: [{ key: "saCrysGain", value: 25, super: true }] }],
        ["+tags", { ...baseItem(), tags: ["abc"] }],
        ["+customName null", { ...baseItem(), customName: null }],
    ];
    for (const [label, item] of variants) {
        const id = "pb" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + "xxxxxxxx";
        const r = await post({ p_id: id, p_data: mkData(item), p_flags: { suspect: 0 } });
        console.log((r.ok ? "OK  " : "REJ ") + label + (r.error ? " (" + r.error + ")" : ""));
        await new Promise(res => setTimeout(res, 300));
    }
})().catch(e => console.error("ERR", e.message));
