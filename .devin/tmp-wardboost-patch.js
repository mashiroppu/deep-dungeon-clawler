const fs = require("fs");
const rd = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const wr = (p, s) => fs.writeFileSync(p, s.replace(/\n/g, "\r\n"));

// ---- balance.js: ward knob ----
let bal = rd("assets/js/balance.js");
const bAnchor = "    auto: { plans:";
if (!bal.includes(bAnchor)) { console.error("FAIL bal anchor"); process.exit(1); }
bal = bal.replace(bAnchor,
`    // ===== ワード（クリスタルで装備を死亡保護） =====
    //   affixBoostPct : ワード済み装備の通常アフィックス値を+%補正（superは対象外）
    ward: { affixBoostPct: 25 },

` + bAnchor);
wr("assets/js/balance.js", bal);
console.log("balance.js ok");

// ---- equipment.js ----
let e = rd("assets/js/equipment.js");

// 1. shared helper right before formatStatLine
const fslOld = "const formatStatLine = (stat, item) => {";
const fslNew = `// Ward affix boost: a warded item's NORMAL affix lines count stronger.
// Compute-time only — the item itself is never mutated, so unwarding or a
// knob change reverts cleanly and nothing can double-apply.
const wardAffixBoostPct = () => ((typeof BAL !== "undefined" && BAL.ward) || {}).affixBoostPct ?? 25;
const isWardBoostedKey = (item, key, isAffix) =>
    !!(item && item.warded && isAffix && !SUPER_AFFIX_KEYS.has(key) && wardAffixBoostPct() > 0);
const formatStatLine = (stat, item, statIdx) => {`;
if (!e.includes(fslOld)) { console.error("FAIL formatStatLine decl"); process.exit(1); }
e = e.replace(fslOld, fslNew);

// 2. display boost inside formatStatLine
const dispOld = `        const boosted = goldStats && goldStats.has(key) && goldMult > 1;
        let val = stat[key];
        if (boosted) val = PCT_STATS.has(key) ? val * goldMult : Math.round(val * goldMult);
        if (SUPER_AFFIX_KEYS.has(key)) return \`<span class="super-stat">\${label}</span>\`;
        const rx = /\\.0+$|(\\.[0-9]*[1-9])0+$/;
        const txt = PCT_STATS.has(key) ? val.toFixed(2).replace(rx, "$1") + "%" : String(val);
        return boosted ? \`<span class="gold-stat">\${label}+\${txt}</span>\` : \`\${label}+\${txt}\`;`;
const dispNew = `        const boosted = goldStats && goldStats.has(key) && goldMult > 1;
        let val = stat[key];
        if (boosted) val = PCT_STATS.has(key) ? val * goldMult : Math.round(val * goldMult);
        if (SUPER_AFFIX_KEYS.has(key)) return \`<span class="super-stat">\${label}</span>\`;
        // Ward boost mirrors applyEquipmentStats: affix lines only, never supers
        const _idx = typeof statIdx === "number" ? statIdx : -1;
        const _affixLine = _idx >= 0 && item && Array.isArray(item.stats)
            && _idx >= item.stats.length - (item.affixes || []).length;
        const warded = isWardBoostedKey(item, key, _affixLine);
        if (warded) {
            const wm = 1 + wardAffixBoostPct() / 100;
            val = PCT_STATS.has(key) ? val * wm : Math.round(val * wm);
        }
        const rx = /\\.0+$|(\\.[0-9]*[1-9])0+$/;
        const txt = PCT_STATS.has(key) ? val.toFixed(2).replace(rx, "$1") + "%" : String(val);
        if (boosted) return \`<span class="gold-stat">\${label}+\${txt}</span>\`;
        return warded ? \`<span class="ward-stat">\${label}+\${txt}</span>\` : \`\${label}+\${txt}\`;`;
if (!e.includes(dispOld)) { console.error("FAIL display block"); process.exit(1); }
e = e.replace(dispOld, dispNew);

// 3. pass index at both render call sites
const callOld = "item.stats.map(s => formatStatLine(s, item)).join('')";
const callNew = "item.stats.map((s, si) => formatStatLine(s, item, si)).join('')";
const callCount = e.split(callOld).length - 1;
if (callCount < 1) { console.error("FAIL formatStatLine call sites"); process.exit(1); }
e = e.split(callOld).join(callNew);
console.log("formatStatLine call sites updated:", callCount);

// 4. aggregation boost in applyEquipmentStats
const aggOld = `            for (const key in stat) {
                const v = Number(stat[key]);
                if (!Number.isFinite(v)) continue; // NaN stats would poison every derived stat
                player.equippedStats[key] = (player.equippedStats[key] || 0) + v * wProf * (goldStats.has(key) ? goldMult : 1);
            }`;
const aggNew = `            for (const key in stat) {
                const v = Number(stat[key]);
                if (!Number.isFinite(v)) continue; // NaN stats would poison every derived stat
                const wardM = isWardBoostedKey(item, key, isAffixStat) ? 1 + wardAffixBoostPct() / 100 : 1;
                player.equippedStats[key] = (player.equippedStats[key] || 0) + v * wProf * (goldStats.has(key) ? goldMult : 1) * wardM;
            }`;
if (!e.includes(aggOld)) { console.error("FAIL aggregation block"); process.exit(1); }
e = e.replace(aggOld, aggNew);

wr("assets/js/equipment.js", e);
console.log("equipment.js ok");
