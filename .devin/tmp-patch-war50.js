const fs = require("fs");
let src = fs.readFileSync("assets/js/classes.js", "utf8");
src = src.split("zoomAlly: 0.821,").join("zoomAlly: 0.586,");
const o = "        if (fxDef.filter) sheet.style.filter = fxDef.filter;";
if (!src.includes(o)) { console.error("MISS filter"); process.exit(1); }
if (!src.includes("fxDef.mask")) {
    src = src.split(o).join(o + "\n        if (fxDef.mask) { sheet.style.maskImage = fxDef.mask; sheet.style.webkitMaskImage = fxDef.mask; }");
}
if (!src.includes('mask: "radial-gradient')) {
    src = src.split("frames: 15, delay: 55, zoomAlly: 0.586,").join('frames: 15, delay: 55, zoomAlly: 0.586, mask: "radial-gradient(circle, black 55%, transparent 72%)",');
}
fs.writeFileSync("assets/js/classes.js", src);
console.log("applied:",
    src.includes("zoomAlly: 0.586"),
    src.includes("fxDef.mask"),
    src.includes('mask: "radial-gradient'));
