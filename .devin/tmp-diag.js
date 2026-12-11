// Diagnose live server: does a plain valid save pass right now?
const fs = require("fs");
const creds = JSON.parse(fs.readFileSync("assets/js/cloudsave.js", "utf8").match(/supabaseUrl\s*=\s*"([^"]+)"[\s\S]*?supabaseKey\s*=\s*"([^"]+)"/) ? "{}" : "{}");
// read url/key directly from cloudsave.js
const src = fs.readFileSync("assets/js/cloudsave.js", "utf8");
const url = (src.match(/https:\/\/[a-z0-9]+\.supabase\.co/) || [])[0];
const key = (src.match(/eyJ[A-Za-z0-9_\-\.]{50,}/) || [])[0];
if (!url || !key) { console.log("no creds found"); process.exit(1); }
const id = "diagprobe" + Math.random().toString(36).slice(2, 12) + "xxxx";
const mk = (cheat) => {
  const item = { type: "Weapon", rarity: "heirloom", lvl: 99, stats: cheat ? [{ atk: 3000000 }] : [{ atk: 100 }], value: 1000, tier: 5, affixes: [], tags: [] };
  const pd = JSON.stringify({ lvl: 10, gold: 500, crystals: 0, kills: 5, deaths: 0, playtime: 100, stats: { hp: 100, hpMax: 100, atk: 10, def: 5, atkSpd: 1 }, inventory: { equipment: [JSON.stringify(item)] }, equipped: [] });
  return { playerData: pd, dungeonData: null, enemyData: null };
};
const save = async (idX, data) => {
  const r = await fetch(url + "/rest/v1/rpc/save_game", {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_id: idX, p_data: data, p_flags: {} }),
  });
  const t = await r.text();
  return t.slice(0, 200);
};
(async () => {
  console.log("baseline:", await save(id, mk(false)));
  await new Promise(r => setTimeout(r, 1300));
  console.log("cheat3M:", await save(id, mk(true)));
})();
