const fs = require("fs");
let s = fs.readFileSync("test_auto.js", "utf8").replace(/\r\n/g, "\n");

// Rewrite Test 10 timing to derive from BAL.auto.castMs dynamically
const oldBlock = `    T.autoCast(1000);
    const after1 = chargesOf();
    ok(before !== after1, \`first autoCast consumed a charge (\${before} -> \${after1})\`);
    const used1 = abil.filter((id, i) => (P.abilityCharges[id] ?? 0) !== 2);
    ok(used1.length === 1, \`exactly one ability fired (got \${used1})\`);
    T.autoCast(1200); // +200ms < 500ms cadence
    const after2 = chargesOf();
    ok(after2 === after1, \`cadence gate blocks second cast within 500ms (\${after2})\`);
    T.autoCast(1501); // +501ms >= 500ms
    ok(chargesOf() !== after1, \`cast resumes after castMs elapsed (\${chargesOf()})\`);
    const after3 = chargesOf();
    T.autoCast(1951); // exactly +450ms = 0.9 * castMs boundary -> allowed
    ok(chargesOf() !== after3, \`cast at exactly +450ms allowed by jitter tolerance (\${chargesOf()})\`);
    ok(__intervalDelays.filter(d => d === 500).length === 1,
        \`dedicated auto-cast timer registered once at castMs=500 (delays: \${__intervalDelays})\`);`;

const newBlock = `    const CM = ((globalThis.BAL || {}).auto || {}).castMs ?? 500;
    const T0 = CM * 4; // comfortably past the initial gate
    T.autoCast(T0);
    const after1 = chargesOf();
    ok(before !== after1, \`first autoCast consumed a charge (\${before} -> \${after1})\`);
    const used1 = abil.filter((id, i) => (P.abilityCharges[id] ?? 0) !== 2);
    ok(used1.length === 1, \`exactly one ability fired (got \${used1})\`);
    T.autoCast(T0 + Math.floor(CM * 0.5)); // half a cadence later — inside the gate
    const after2 = chargesOf();
    ok(after2 === after1, \`cadence gate blocks second cast within castMs (\${after2})\`);
    T.autoCast(T0 + CM + 1); // a full cadence + 1ms after the successful cast
    ok(chargesOf() !== after1, \`cast resumes after castMs elapsed (\${chargesOf()})\`);
    const after3 = chargesOf();
    T.autoCast(T0 + CM + 1 + Math.round(CM * 0.9)); // exactly the 0.9 boundary -> allowed
    ok(chargesOf() !== after3, \`cast at exactly the 0.9 boundary allowed by jitter tolerance (\${chargesOf()})\`);
    ok(__intervalDelays.filter(d => d === CM).length === 1,
        \`dedicated auto-cast timer registered once at castMs=\${CM} (delays: \${__intervalDelays})\`);`;

if (!s.includes(oldBlock)) { console.error("FAIL: Test 10 block not found"); process.exit(1); }
s = s.replace(oldBlock, newBlock);

// The later gate checks reuse absolute times (2100/2600/3000/3600) — those are
// all far beyond any cadence, so they stay valid. Pin the production knob too:
const pinBlock = `// Production knob regression: balance.js must carry the user-tuned cadence
{
    const balSrc = fs.readFileSync(path.join(__dirname, "assets/js/balance.js"), "utf8");
    const m = balSrc.match(/castMs:\\s*(\\d+)/);
    ok(m && Number(m[1]) === 1000, \`balance.js castMs is 1000 (got \${m && m[1]})\`);
}

T.stopTimers();`;
if (!s.includes("T.stopTimers();")) { console.error("FAIL: stopTimers not found"); process.exit(1); }
s = s.replace("T.stopTimers();", pinBlock);

fs.writeFileSync("test_auto.js", s.replace(/\n/g, "\r\n"));
console.log("test_auto.js patched");
