// Runs every test suite in sequence, stopping at the first failure.
//
// Why this exists: on Windows, npm executes scripts through CMD.EXE, and
// CMD.EXE cannot use a UNC working directory — when the repo lives on a
// network share it silently falls back to C:\Windows, so relative entry
// paths like `node test_phases.js` resolve there and fail with
// MODULE_NOT_FOUND. package.json invokes this runner by an ABSOLUTE path
// derived from npm_package_json, and each suite is spawned with an explicit
// cwd, so `npm test` works from any working directory. Node itself handles
// UNC paths fine — only the CMD shim does not.
const { execFileSync } = require("child_process");
const path = require("path");

const suites = [
    "test_bosses",
    "test_smoke",
    "test_hate",
    "test_targeting",
    "test_itemimport",
    "test_progression",
    "test_boot",
    "test_auto",
    "test_affixes",
    "test_slots",
    "test_versioncheck",
    "test_fusion",
    "test_transfer",
];

for (const s of suites) {
    console.log(`\n===== ${s} =====`);
    execFileSync(process.execPath, [path.join(__dirname, s + ".js")], {
        cwd: path.join(__dirname, ".."),
        stdio: "inherit",
    });
}
