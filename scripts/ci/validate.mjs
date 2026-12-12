import fs from "node:fs";

const main = fs.readFileSync("Badge-Addon_BP/scripts/main.js","utf8");
const badges = fs.readFileSync("Badge-Addon_BP/scripts/badges.js","utf8");
const config = fs.readFileSync("Badge-Addon_BP/scripts/config.js","utf8");
const bp = JSON.parse(fs.readFileSync("Badge-Addon_BP/manifest.json","utf8"));
const rp = JSON.parse(fs.readFileSync("Badge-Addon_RP/manifest.json","utf8"));
const errors = [];

const check = (condition,message) => {
    if (!condition) errors.push(message);
};

check(bp.header.uuid === "c6b9bd43-0784-4657-9515-318ed84c777c","Behavior Pack header UUID changed.");
check(bp.modules.some(module => module.uuid === "756e879c-da4e-4e29-bb0f-6a82b1d77a73"),"Script module UUID changed.");
check(bp.dependencies.some(dependency => dependency.uuid === rp.header.uuid),"Behavior Pack Resource Pack dependency UUID mismatch.");
check(JSON.stringify(bp.header.version) === JSON.stringify(rp.header.version),"Behavior Pack and Resource Pack versions differ.");
check(config.includes("MAX_DISPLAY_BADGES = 10"),"Displayed badge limit is not ten.");
check(!/(?:addTag|removeTag|hasTag)\(tagFor\(/.test(main),"Badge possession still uses badge tags.");
check(main.includes("const ownsBadge = (player, id) => getOwnedBadgeIds(player).includes(id);"),"Internal badge ownership source is missing.");
check(main.includes("function migrateOldBadgeTags(player)"),"Legacy badge migration is missing.");
check(main.includes("function createManualBackup(admin)"),"Manual backup is missing.");
check(main.includes("function restoreManualBackup(admin,backupId)"),"Manual restore is missing.");
check(main.includes("function applyPendingRestore(player)"),"Offline restore queue is missing.");
check(main.includes("function restorePlayerSnapshot(player,snapshot)"),"Per-player rollback is missing.");
check(main.includes("const SYSTEM_LOG_LIMIT = 500;"),"System log limit is not 500.");
check(main.includes("const MAX_MANUAL_BACKUPS = 5;"),"Manual backup retention is not five.");
check(main.includes("function isMaintenanceMode()"),"Maintenance mode is missing.");
check(main.includes("async function showProfileSettings(player)"),"Profile privacy settings are missing.");
check(main.includes("async function showRankingPage(viewer,definition)"),"Ranking page is missing.");
check(main.includes("async function showRankSettings(player)"),"Rank selection settings are missing.");
check((badges.match(/rarity: "common", rarityColor: "§f"/g) ?? []).length === (badges.match(/\{ id:/g) ?? []).length,"Every badge must have editable rarity and color fields.");
check((badges.match(/permanent: false/g) ?? []).length === 10,"Expected ten non-permanent movement/placement badges.");

const extractFunction = name => {
    const start = main.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`Missing function: ${name}`);
    const end = main.indexOf("\\n}",start);
    if (end < 0) throw new Error(`Unclosed function: ${name}`);
    return main.slice(start,end + 2);
};

try {
    const helperSource = ["toUtf8Bytes","sha256Bytes","bytesToHex","splitUtf8String"].map(extractFunction).join("\\n");
    const helpers = new Function(`${helperSource}; return {toUtf8Bytes,sha256Bytes,bytesToHex,splitUtf8String};`)();
    const abcHash = helpers.bytesToHex(helpers.sha256Bytes(helpers.toUtf8Bytes("abc")));
    check(abcHash === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad","SHA-256 implementation failed the known abc vector.");
    const sample = "a日本語🙂b";
    const chunks = helpers.splitUtf8String(sample,5);
    check(chunks.join("") === sample,"UTF-8 chunking changed the source text.");
    check(chunks.every(chunk => helpers.toUtf8Bytes(chunk).length <= 5),"UTF-8 chunking exceeded the requested byte limit.");
} catch (error) {
    errors.push(`Storage helper tests failed: ${error.message}`);
}

if (errors.length > 0) {
    for (const error of errors) console.error(error);
    process.exitCode = 1;
} else {
    console.log("Badge Add-on beta static invariants passed.");
}
