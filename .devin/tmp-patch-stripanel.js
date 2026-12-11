const fs = require("fs");
let src = fs.readFileSync("assets/js/main.js", "utf8");
const o = "__gameSnapshot.dungeonData = JSON.stringify(dungeon);";
if (!src.includes(o)) { console.error("MISS"); process.exit(1); }

const replacement = `__gameSnapshot.dungeonData = JSON.stringify((() => {
                // Strip loot-panel presentation HTML from the persisted copy only:
                // drop panels (stat lines with inline SVG + super-affix dust) exceed
                // the server backlog cap (2000 chars/entry) — every save after a
                // super drop was silently rejected. Live DOM keeps full panels;
                // reloaded logs show the text without the panel (acceptable).
                const cut = (s) => {
                    const i = typeof s === "string" ? s.indexOf('<div class="primary-panel loot-drop-panel') : -1;
                    return i === -1 ? s : s.slice(0, i);
                };
                return Array.isArray(dungeon.backlog) && dungeon.backlog.some(s => typeof s === "string" && s.includes("loot-drop-panel"))
                    ? Object.assign({}, dungeon, { backlog: dungeon.backlog.map(cut) })
                    : dungeon;
            })());`;

src = src.split(o).join(replacement);
fs.writeFileSync("assets/js/main.js", src);
console.log("panel strip wired");
