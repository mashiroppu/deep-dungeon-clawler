// Probe live save_game RPC behavior with synthetic payloads.
// Purpose: identify WHY saves get rejected for a shallow-progress player.
// Uses throwaway random IDs (orphan rows, auto-pruned server-side).
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };

const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => null) };
};

const mkItem = () => JSON.stringify({
    type: "sword", rarity: "epic", category: "weapon", lvl: 5, tier: 1, value: 500,
    stats: { atk: 120, durabilityCur: 44, durabilityMax: 50, saSpdOver: 1 },
    affixes: [{ key: "saCrysGain", value: 25, super: true }],
    tags: ["abc"], customName: null,
});

const mkPlayer = (slots) => JSON.stringify({
    lvl: 10, gold: 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
    stats: { hp: 500, hpMax: 500, atk: 200, def: 100, atkSpd: 1.5, vamp: 0, critRate: 20, critDmg: 150 },
    inventory: { equipment: [mkItem()] }, equipped: [JSON.parse(mkItem())],
    dungeonSlots: slots || [],
});

const mkData = (slots) => ({
    playerData: mkPlayer(slots),
    dungeonData: JSON.stringify({ progress: { floor: 3, room: 2, floorLimit: 100, roomLimit: 10 }, backlog: ["x"] }),
    enemyData: null,
});

(async () => {
    const id1 = "probe" + Date.now().toString(36) + "aaaaaaaaaaaa";
    // T1: minimal valid payload incl super-affix/durability item — does validation accept current-gen items?
    const r1 = await post({ p_id: id1, p_data: mkData([]), p_flags: { suspect: 0 } });
    console.log("T1 valid+super/dura items:", r1.status, JSON.stringify(r1.json));

    await new Promise(r => setTimeout(r, 1500));

    // T2: same ID, now with 5 bulky slots — measure size threshold behavior
    const slot = {
        dungeon: JSON.parse(JSON.stringify({ progress: { floor: 3, room: 2 }, backlog: new Array(50).fill("y".repeat(500)) })),
        player: { lvl: 10, stats: { hp: 1 }, _equipment: new Array(80).fill(0).map(() => mkItem()) },
        savedAt: Date.now(),
    };
    const slots = new Array(5).fill(0).map(() => JSON.parse(JSON.stringify(slot)));
    const big = mkData(slots);
    const kb = Math.round(JSON.stringify(big).length / 1024);
    const r2 = await post({ p_id: id1, p_data: big, p_flags: { suspect: 0 } });
    console.log("T2 with 5 slots (" + kb + "KB):", r2.status, JSON.stringify(r2.json));
})().catch(e => console.error("ERR", e.message));
