// ============================================================
// balance-override.js — balance-editor.html が生成した差分ファイル
// balance.js の直後にロードされ、BALANCE の値を差分で上書きします。
// ここに書かれていないキーは balance.js の初期値が使われます。
// 手で編集するより balance-editor.html から再生成するのが安全です。
// ============================================================
if (typeof BALANCE !== "undefined") {
    var __p = function (o, p) { for (var i = 0; i < p.length; i++) { var k = p[i]; if (!o[k] || typeof o[k] !== "object") o[k] = {}; o = o[k]; } return o; };
    __p(BALANCE, ["diffTiers","abyss"])["hp"] = 1.8;
    __p(BALANCE, ["diffTiers","apocalypse"])["hp"] = 3;
    __p(BALANCE, ["diffTiers","eclipse"])["hp"] = 2.2;
    __p(BALANCE, ["diffTiers","genesis"])["hp"] = 2.8;
    __p(BALANCE, ["diffTiers","hard"])["hp"] = 1.4;
    __p(BALANCE, ["diffTiers","inferno"])["hp"] = 2;
    __p(BALANCE, ["diffTiers","oblivion"])["hp"] = 2.6;
    __p(BALANCE, ["diffTiers","omega"])["hp"] = 3.4;
    __p(BALANCE, ["diffTiers","terror"])["hp"] = 1.6;
    __p(BALANCE, ["enemyStatBuff"])["hpMax"] = 1.5;
    __p(BALANCE, ["loot"])["lvlPerFloor"] = 4;
    __p(BALANCE, ["loot","rarity"])["Common"] = 0.6;
    __p(BALANCE, ["loot","rarity"])["Epic"] = 0.02;
    __p(BALANCE, ["loot","rarity"])["Heirloom"] = 0.005;
    __p(BALANCE, ["loot","rarity"])["Legendary"] = 0.015;
    __p(BALANCE, ["loot","rarity"])["Rare"] = 0.06;
    __p(BALANCE, ["loot","rarity"])["Uncommon"] = 0.3;
}
