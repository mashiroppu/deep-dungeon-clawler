// Probe: does a cheat-item-laden save pass the LIVE server validation?
const fs = require("fs");
const CLOUD_URL = "https://ykekifgcuywrphqrrptb.supabase.co";
const CLOUD_KEY = "sb_publishable_fZp_giftiZfTPzhz2X6pkg_HNW7zMXk";
const H = { apikey: CLOUD_KEY, Authorization: "Bearer " + CLOUD_KEY, "Content-Type": "application/json" };
const post = async (body) => {
    const r = await fetch(CLOUD_URL + "/rest/v1/rpc/save_game", { method: "POST", headers: H, body: JSON.stringify(body) });
    return (await r.json().catch(() => null)) || {};
};

const cheat = JSON.parse(fs.readFileSync("cheat-items.json", "utf8"));
// inventory stores items as JSON STRINGS; normalizeImportedItem adds uid/gift — emulate that shape
const asEntry = (raw) => JSON.stringify(Object.assign({}, raw, { uid: "probeuid0001", gift: true }));
const cheatStrings = cheat.items.map(asEntry);

const mkData = (items, playerExtra) => ({
    playerData: JSON.stringify(Object.assign({
        lvl: 10, gold: 5000, crystals: 50, kills: 100, deaths: 0, playtime: 3600000, ngPlus: 0,
        stats: { hp: 500, hpMax: 500, atk: 200 },
        inventory: { equipment: items }, equipped: [], dungeonSlots: [],
    }, playerExtra || {})),
    dungeonData: null, enemyData: null,
});

(async () => {
    const id = "pc" + Date.now().toString(36) + "zzzzzzzzzzzzzz";
    const tests = [
        ["baseline", mkData([], {})],
        ["cheat items x8 inventory", mkData(cheatStrings, {})],
        // player stats as they would be with full cheat set equipped (rough totals)
        ["cheat stats on player", mkData(cheatStrings, {
            stats: { hp: 9000000, hpMax: 9500000, atk: 1300000, def: 400000, atkSpd: 3.8, vamp: 80, critRate: 200, critDmg: 1100, dodge: 40, acc: 0 },
        })],
        // worst case: one item stat at exactly 10M boundary and above
        ["item stat 3M (armor hp)", mkData([asEntry({ type: "Armor", rarity: "Heirloom", category: "Plate", lvl: 999, tier: 10, value: 99999999, stats: [{ hp: 3000000 }, { def: 100000 }] })], {})],
        ["item value 99,999,999", mkData([asEntry({ type: "Weapon", rarity: "Heirloom", category: "Sword", lvl: 999, tier: 10, value: 99999999, stats: [{ atk: 500000 }] })], {})],
        ["item lvl 999 tier 10", mkData([asEntry({ type: "Weapon", rarity: "Heirloom", category: "Sword", lvl: 999, tier: 10, value: 1000, stats: [{ atk: 500000 }] })], {})],
        ["affix value 500", mkData([asEntry({ type: "Weapon", rarity: "Heirloom", category: "Sword", lvl: 999, tier: 10, value: 1000, stats: [{ atk: 500000 }], affixes: [{ key: "atkPct", value: 500, super: true }] })], {})],
    ];
    for (const [label, data] of tests) {
        const kb = Math.round(JSON.stringify(data).length / 1024);
        const r = await post({ p_id: id, p_data: data, p_flags: { suspect: 0 } });
        console.log((r.ok ? "OK  " : "REJ ") + label + " (" + kb + "KB)" + (r.error ? " err:" + r.error : ""));
        await new Promise(res => setTimeout(res, 1300));
    }
})().catch(e => console.error("ERR", e.message));
