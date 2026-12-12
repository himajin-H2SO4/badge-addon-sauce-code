import {
    world,
    system,
    PlayerPermissionLevel,
    EquipmentSlot
} from "@minecraft/server";

import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

import {
    BETA_PLAYER_IDS,
    ADMIN_TAG,
    SERVER_ADMIN_TAG,
    MENU_ITEM_ID,
    SERVER_ADMIN_MENU_ITEM_ID,
    MAX_DISPLAY_BADGES,
    CURRENT_OP_BADGE_ID,
    FORMER_OP_BADGE_ID,
    DISCORD_AUTH_SECRET,
    DISCORD_AUTH_STEP_MINUTES,
    DISCORD_AUTH_CODE_LENGTH,
    BADGE_ICONS,
    NORMAL_BADGE_SOUND,
    HIDDEN_BADGE_SOUND
} from "./config.js";

import { BADGES, BADGE_RARITIES } from "./badges.js";
import { runLegacyMigrationV4 } from "./legacy-migration-runner-v4.js";
import { addBadgeOwnership,appendBadgeManagementHistory,getBadgeDisplayOrder,getBadgeEarnedAt,getBadgeManagementHistory,getWasOperator,isBadgeStateLoaded,loadBadgeState,ownsBadge,removeBadgeOwnership,setBadgeDisplayOrder,setBadgeEarnedAt,setWasOperator,unloadBadgeState } from "./badge-state-v4.js";
import { formatRankTag,getDisplayedRank,getRankState,getSelectedRank,selectRank,setRankDisplayEnabled,syncRankState } from "./rank-state-v4.js";
import { getProfileVisibility,loadProfileState,setProfileVisibility,unloadProfileState } from "./profile-state-v4.js";
import { DEFAULT_LUMINOTE_VOLUME,getDiscordLinkState,getLuminoteMusicOff,getLuminoteVolume,loadIntegrationState,setDiscordLinkState,setLuminoteMusicOff,setLuminoteVolume,unloadIntegrationState } from "./integration-state-v4.js";
import { adjustProgressNumber,getProgressArray,getProgressNumber,incrementProgressNumber,loadProgressState,unloadProgressState,updateProgressArray } from "./progress-state-v4.js";
import { getLastLoginDate,getLoginStreak,getTotalLoginDays,loadStatsState,setLoginDayState,unloadStatsState } from "./stats-state-v4.js";
import { applyViolationAdjustment,getViolationPoints,getViolationRecord,getViolationRecordCount,getViolationRecords,getViolationState,loadViolationState,unloadViolationState,updateViolationDecay } from "./violation-state-v4.js";
import { calculateLoginDayUpdate } from "./login-state-v4.js";
import { buildCompetitionRanking } from "./ranking-state-v4.js";
import { advancePlaytimeState,commitPlaytimeState,createPlaytimeState,deferPlaytimeFlush,isPlaytimeFlushReady } from "./playtime-state-v4.js";

const VERSION = "v4.0.0-dev";
const yieldMigrationTick = () => new Promise(resolve => system.run(resolve));



const PLAYTIME_PROPERTY = "badge:playtime_seconds";
const DISTANCE_PROPERTY = "badge:move_distance";
const PLACE_PROPERTY = "badge:placed_blocks";
const BREAD_PROPERTY = "badge:bread_collection";
const BUG_REPORT_PROPERTY = "badge:approved_bug_reports";
const BROKEN_PROPERTY = "badge:broken_blocks";
const BLOCK_CATEGORY_PROPERTY = "badge:block_category_counts";
const IDEA_ADOPTION_PROPERTY = "badge:idea_adoptions";
const APPROVED_GRIEF_REPORT_PROPERTY = "badge:approved_grief_reports";
const UNHEALTHY_BREAD_PROPERTY = "badge:unhealthy_bread_collection_v1";
const VIOLATION_DECAY_MS = 180 * 24 * 60 * 60 * 1000;
const playtimeStates = new Map();

const STAMP_COUNT = 10;
const SECRET_COMMAND_COUNT = 5;
const BREAD_TARGET_COUNT = 100;
const BREAD_MAX_ID = 250;
const XMAS_BREAD_COUNT = 10;
const XMAS_BREAD_PROPERTY = "badge:xmas_bread_collection";
const XMAS_SNOWMAN_PROPERTY = "badge:xmas_snowman_count";
const XMAS_START = "2026-12-01";
const XMAS_END = "2026-12-25";

const UNHEALTHY_BREAD_IDS = new Set([
    "neta:pan_003","neta:pan_015","neta:pan_025","neta:pan_028","neta:pan_030","neta:pan_031","neta:pan_045","neta:pan_046","neta:pan_047","neta:pan_052","neta:pan_056","neta:pan_071","neta:pan_073","neta:pan_082","neta:pan_084","neta:pan_088","neta:pan_101","neta:pan_114","neta:pan_116","neta:pan_118","neta:pan_120","neta:pan_134","neta:pan_137","neta:pan_138","neta:pan_139","neta:pan_141","neta:pan_151","neta:pan_164","neta:pan_165","neta:pan_166","neta:pan_175","neta:pan_178","neta:pan_181","neta:pan_182","neta:pan_190","neta:pan_193","neta:pan_195","neta:pan_196","neta:pan_198","neta:pan_199","neta:pan_200","neta:pan_216","neta:pan_223","neta:pan_227","neta:pan_229","neta:pan_239","neta:pan_240","neta:pan_243","neta:pan_203","neta:pan_211","neta:pan_222","neta:pan_220","neta:pan_279"
]);

const IDEA_BADGE_TIERS = [
    { id: "idea-1", threshold: 1 },
    { id: "idea-2", threshold: 5 },
    { id: "idea-3", threshold: 10 },
    { id: "idea-4", threshold: 15 },
    { id: "idea-5", threshold: 30 }
];

const GRIEF_BADGE_TIERS = [
    { id: "grief-1", threshold: 1 },
    { id: "grief-2", threshold: 5 },
    { id: "grief-3", threshold: 10 },
    { id: "grief-4", threshold: 15 },
    { id: "grief-5", threshold: 30 }
];

const MANAGED_BADGE_IDS = new Set([
    "idea-1","idea-2","idea-3","idea-4","idea-5",
    "grief-1","grief-2","grief-3","grief-4","grief-5",
    "unhealthy","server-head"
]);

const BADGE_TIERS = [
    ["play-1", "play-2", "play-3", "play-4", "play-5", "play-6", "play-7"],
    ["days-1", "days-2", "days-3", "days-4", "days-5", "days-6"],
    ["place-1", "place-2", "place-3", "place-4", "place-5", "place-6"],
    ["move-1", "move-2", "move-4", "move-3"],
    ["xmas-visitor", "xmas-blessing"],
    ["stamp-1", "stamp-2", "stamp-3", "stamp-4"],
    ["secret-cmd-1", "secret-cmd-2", "secret-cmd-3", "secret-cmd-4", "secret-cmd-5", "secret-cmd-master"],
    ["bug-1", "bug-2", "bug-3"],
    ["collect-1", "collect-2", "collect-3"],
    ["idea-1", "idea-2", "idea-3", "idea-4", "idea-5"],
    ["grief-1", "grief-2", "grief-3", "grief-4", "grief-5"]
];

const getOwnedBadges = player => BADGES.filter(b => ownsBadge(player,b.id));

const glyphFor = id =>
    BADGE_ICONS[id] === undefined
        ? ""
        : String.fromCodePoint(BADGE_ICONS[id]);

const getBadgeRarity = badge => BADGE_RARITIES[badge?.rarity] ?? BADGE_RARITIES.common ?? { name: String(badge?.rarity ?? "未設定"), color: "§7" };
const getBadgeColor = badge => String(getBadgeRarity(badge).color ?? "§7");
const formatBadgeIcon = badge => `${getBadgeColor(badge)}${glyphFor(badge.id)}§r`;
const formatBadgeName = badge => `${getBadgeColor(badge)}${badge.name}§r`;
const formatBadgeLabel = badge => `${formatBadgeIcon(badge)} ${formatBadgeName(badge)}`;

function applyJapaneseCounterSpacing(player,text) {
    const value = String(text);
    try {
        if (player.clientSystemInfo?.locale === "ja_JP") {
            return value.split("\n").map(line => /\d+件/.test(line) ? `     ${line}` : line).join("\n");
        }
    } catch {}
    return value;
}

function sha256Bytes(asciiOrUtf8Bytes) {
    const K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const msg = Array.from(asciiOrUtf8Bytes);
    const bitLen = msg.length * 8;

    msg.push(0x80);
    while ((msg.length % 64) !== 56) msg.push(0);

    const hiLen = Math.floor(bitLen / 0x100000000);
    const loLen = bitLen >>> 0;
    msg.push(
        (hiLen >>> 24) & 0xff, (hiLen >>> 16) & 0xff, (hiLen >>> 8) & 0xff, hiLen & 0xff,
        (loLen >>> 24) & 0xff, (loLen >>> 16) & 0xff, (loLen >>> 8) & 0xff, loLen & 0xff
    );

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    const w = new Uint32Array(64);
    for (let offset = 0; offset < msg.length; offset += 64) {
        for (let i = 0; i < 16; i++) {
            const idx = offset + i * 4;
            w[i] = ((msg[idx] << 24) | (msg[idx + 1] << 16) | (msg[idx + 2] << 8) | msg[idx + 3]) >>> 0;
        }
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
            const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }

        let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
            const ch = (e & f) ^ ((~e) & g);
            const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
            const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const temp2 = (S0 + maj) >>> 0;

            h = g; g = f; f = e; e = (d + temp1) >>> 0;
            d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
        }

        h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
        h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const words = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 8; i++) {
        out[i * 4] = (words[i] >>> 24) & 0xff;
        out[i * 4 + 1] = (words[i] >>> 16) & 0xff;
        out[i * 4 + 2] = (words[i] >>> 8) & 0xff;
        out[i * 4 + 3] = words[i] & 0xff;
    }
    return out;
}

function toUtf8Bytes(str) {
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
        let code = str.charCodeAt(i);
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else {
            if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
                const next = str.charCodeAt(i + 1);
                if (next >= 0xdc00 && next <= 0xdfff) {
                    code = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
                    i++;
                }
            }
            if (code <= 0xffff) {
                bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
            } else {
                bytes.push(
                    0xf0 | (code >> 18),
                    0x80 | ((code >> 12) & 0x3f),
                    0x80 | ((code >> 6) & 0x3f),
                    0x80 | (code & 0x3f)
                );
            }
        }
    }
    return new Uint8Array(bytes);
}

function hmacSha256Bytes(keyStr, msgStr) {
    const blockSize = 64;
    let key = toUtf8Bytes(keyStr);
    if (key.length > blockSize) key = sha256Bytes(key);

    const paddedKey = new Uint8Array(blockSize);
    paddedKey.set(key);

    const oKeyPad = new Uint8Array(blockSize);
    const iKeyPad = new Uint8Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
        oKeyPad[i] = paddedKey[i] ^ 0x5c;
        iKeyPad[i] = paddedKey[i] ^ 0x36;
    }

    const msg = toUtf8Bytes(msgStr);
    const innerInput = new Uint8Array(iKeyPad.length + msg.length);
    innerInput.set(iKeyPad);
    innerInput.set(msg, iKeyPad.length);
    const innerHash = sha256Bytes(innerInput);

    const outerInput = new Uint8Array(oKeyPad.length + innerHash.length);
    outerInput.set(oKeyPad);
    outerInput.set(innerHash, oKeyPad.length);
    return sha256Bytes(outerInput);
}

const AUTH_ALPHABET = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const AUTH_CODE_LEN = Math.min(Math.max(Number(DISCORD_AUTH_CODE_LENGTH) || 10, 1), 30);

function generateDiscordAuthToken(gamertag, discordUsername, slot) {
    const normalizedTag = String(gamertag ?? "").trim().toLowerCase();
    const normalizedUser = String(discordUsername ?? "").trim().toLowerCase();
    const digest = hmacSha256Bytes(
        DISCORD_AUTH_SECRET,
        `${normalizedTag}:${normalizedUser}:${slot}`
    );
    let token = "";
    for (let i = 0; i < AUTH_CODE_LEN; i++) {
        token += AUTH_ALPHABET[digest[i] % AUTH_ALPHABET.length];
    }
    return token;
}

function parseBundledDiscordAuthCode(rawInput) {
    const trimmed = String(rawInput ?? "").trim();
    if (!trimmed) return null;

    const lastColon = trimmed.lastIndexOf(":");
    if (lastColon <= 0) return null;

    const discordUsername = trimmed.slice(0, lastColon).trim();
    const token = trimmed.slice(lastColon + 1).trim().toUpperCase();
    if (!discordUsername || !token) return null;

    return { discordUsername, token };
}

function createBundledDiscordAuthCode(player, discordUsername) {
    const cleanUser = String(discordUsername ?? "").trim();
    if (!cleanUser) return null;
    const stepMs = DISCORD_AUTH_STEP_MINUTES * 60 * 1000;
    const currentSlot = Math.floor(Date.now() / stepMs);
    const token = generateDiscordAuthToken(player.name, cleanUser, currentSlot);
    return `${cleanUser}:${token}`;
}

function verifyBundledDiscordAuthCode(player, rawInput) {
    const parsed = parseBundledDiscordAuthCode(rawInput);
    if (!parsed) return null;

    const stepMs = DISCORD_AUTH_STEP_MINUTES * 60 * 1000;
    const currentSlot = Math.floor(Date.now() / stepMs);

    const tokenCurrent = generateDiscordAuthToken(player.name, parsed.discordUsername, currentSlot);
    const tokenPrev = generateDiscordAuthToken(player.name, parsed.discordUsername, currentSlot - 1);

    if (parsed.token === tokenCurrent || parsed.token === tokenPrev) {
        return parsed.discordUsername;
    }
    return null;
}

function getLinkedDiscordUsername(player) {
    const state = getDiscordLinkState(player);
    if (state.linked && state.username.length > 0) return state.username;
    if (ownsBadge(player,"discord")) return state.username.length > 0 ? state.username : "連携済み";
    return null;
}
async function unlinkDiscord(player,{ notifyPlayer = true } = {}) {
    const hadBadge = ownsBadge(player,"discord");
    const linkState = getDiscordLinkState(player);
    const hadLinked = linkState.linked;
    const hadUsername = linkState.username.length > 0;

    if (!hadBadge && !hadLinked && !hadUsername) {
        return false;
    }

    if (hadBadge) {
        const ownership = await removeBadgeOwnership(player,"discord");
        if (ownership.status !== "ok") return false;
    }

    const cleared = await setDiscordLinkState(player,false,"");
    if (cleared.status !== "ok") {
        player.sendMessage("§cDiscord連携情報を解除できませんでした。もう一度お試しください。");
        return false;
    }

    const currentOrder = getDisplayOrder(player).filter(id => id !== "discord");
    await saveDisplayOrder(player,currentOrder);
    refreshNameTag(player);

    if (notifyPlayer) {
        player.sendMessage("§eDiscord連携を解除しました。");
    }

    return true;
}

function getNumberProperty(player, property) {
    const value = player.getDynamicProperty(property);
    return typeof value === "number" ? value : 0;
}

function getBlockCategory(typeId) {
    const id = String(typeId ?? "").replace(/^minecraft:/,"");
    const woodPrefix = /^(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|bamboo|crimson|warped)_/;
    const strippedWoodPrefix = /^stripped_(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|crimson|warped)_/;
    if ((woodPrefix.test(id) || strippedWoodPrefix.test(id)) && /(log|wood|planks|stairs|slab|fence|fence_gate|door|trapdoor|button|pressure_plate|sign|hanging_sign|boat|chest_boat|mosaic)$/.test(id)) return "wood";
    if (id === "bamboo_block" || id === "bamboo_mosaic") return "wood";
    if (/(^|_)(ore)$/.test(id) || id === "ancient_debris") return "ore";
    if (/(leaves|sapling|flower|tulip|orchid|allium|daisy|poppy|roots|fungus|mushroom|grass|fern|vine|cactus|bamboo|sugar_cane|seagrass|kelp|coral|azalea|moss|lily_pad|crop|wheat|carrots|potatoes|beetroots|pumpkin_stem|melon_stem)/.test(id)) return "plant";
    if (/(^|_)(dirt|grass_block|podzol|mycelium|coarse_dirt|rooted_dirt|mud|clay|sand|gravel|snow|ice|packed_ice|blue_ice|soul_sand|soul_soil)$/.test(id)) return "ground";
    if (/(stone|cobblestone|deepslate|blackstone|brick|sandstone|quartz|prismarine|tuff|calcite|granite|diorite|andesite|basalt|end_stone|netherrack|obsidian|purpur|copper|iron_block|gold_block|diamond_block|emerald_block|lapis_block|redstone_block|amethyst)/.test(id)) return "stone";
    if (/(glass|concrete|terracotta|wool|candle|lantern|torch|banner|carpet|glazed)/.test(id)) return "decor";
    return "other";
}

const statisticWarnings = new Set();

function warnStatisticFailure(player,key,reason) {
    const warningKey = player.id + ":" + key;
    if (statisticWarnings.has(warningKey)) return;
    statisticWarnings.add(warningKey);
    console.warn(`[Badge] statistic update skipped for ${player.name} (${key}): ${reason}`);
}

function clearStatisticWarning(player,key) {
    statisticWarnings.delete(player.id + ":" + key);
}

function updateBlockCategoryCount(player,typeId,kind) {
    let raw;
    try {
        raw = player.getDynamicProperty(BLOCK_CATEGORY_PROPERTY);
    } catch (error) {
        warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,String(error?.message ?? error));
        return false;
    }
    let data = {};
    if (raw !== undefined) {
        if (typeof raw !== "string") {
            warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,"invalid_property_type");
            return false;
        }
        try {
            data = JSON.parse(raw);
        } catch {
            warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,"invalid_json");
            return false;
        }
        if (!data || typeof data !== "object" || Array.isArray(data)) {
            warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,"invalid_object");
            return false;
        }
        for (const [storedKind,categories] of Object.entries(data)) {
            if ((storedKind !== "placed" && storedKind !== "broken") || !categories || typeof categories !== "object" || Array.isArray(categories)) {
                warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,"invalid_category_group");
                return false;
            }
            for (const [storedCategory,count] of Object.entries(categories)) {
                if (!["wood","ore","plant","ground","stone","decor","other"].includes(storedCategory) || typeof count !== "number" || !Number.isFinite(count) || count < 0) {
                    warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,"invalid_category_count");
                    return false;
                }
            }
        }
    }
    if (kind !== "placed" && kind !== "broken") {
        warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,"invalid_statistic_kind");
        return false;
    }
    const category = getBlockCategory(typeId);
    if (!data[kind]) data[kind] = {};
    const current = data[kind][category] ?? 0;
    data[kind][category] = current + 1;
    try {
        player.setDynamicProperty(BLOCK_CATEGORY_PROPERTY,JSON.stringify(data));
        clearStatisticWarning(player,BLOCK_CATEGORY_PROPERTY);
        return true;
    } catch (error) {
        warnStatisticFailure(player,BLOCK_CATEGORY_PROPERTY,String(error?.message ?? error));
        return false;
    }
}

function getJSTDate() {
    return new Date(Date.now() + 9 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
}

function getPreviousDate(date) {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() - 1);
    return value.toISOString().slice(0, 10);
}

function getHighestTierBadge(player, group) {
    return [...group].reverse().find(id => ownsBadge(player, id));
}

function getDisplayableBadges(player) {
    const owned = getOwnedBadges(player).filter(b =>
        b.id !== CURRENT_OP_BADGE_ID &&
        b.id !== FORMER_OP_BADGE_ID
    );

    const highestByGroup = new Map();

    for (const group of BADGE_TIERS) {
        const highest = getHighestTierBadge(player, group);

        if (highest) {
            highestByGroup.set(group[0], highest);
        }
    }

    return owned.filter(badge => {
        const group = BADGE_TIERS.find(g => g.includes(badge.id));

        if (!group) return true;

        return highestByGroup.get(group[0]) === badge.id;
    });
}

function normalizeDisplayOrder(player, ids) {
    let result = [...new Set(ids)].filter(id =>
        BADGES.some(b => b.id === id) &&
        ownsBadge(player, id) &&
        id !== CURRENT_OP_BADGE_ID &&
        id !== FORMER_OP_BADGE_ID
    );

    for (const group of BADGE_TIERS) {
        const highest = getHighestTierBadge(player, group);

        if (!highest) continue;

        const selectedIndexes = [];

        for (let i = 0; i < result.length; i++) {
            if (group.includes(result[i])) {
                selectedIndexes.push(i);
            }
        }

        if (selectedIndexes.length === 0) continue;

        const firstIndex = selectedIndexes[0];

        result = result.filter(id => !group.includes(id));

        result.splice(
            Math.min(firstIndex, result.length),
            0,
            highest
        );
    }

    return [...new Set(result)].slice(0, MAX_DISPLAY_BADGES);
}

function getDisplayOrder(player) {
    const stored = getBadgeDisplayOrder(player);
    if (Array.isArray(stored)) return normalizeDisplayOrder(player,stored);
    return getDisplayableBadges(player).map(badge => badge.id).slice(0,MAX_DISPLAY_BADGES);
}

async function saveDisplayOrder(player,ids,force = false) {
    const normalized = normalizeDisplayOrder(player,ids);
    const saved = await setBadgeDisplayOrder(player,normalized);
    if (saved.status !== "ok") {
        console.warn(`[Badge] display order save failed for ${player.name}: ${saved.reason}`);
        return false;
    }
    return true;
}

function getRankText(player) {
    const rankTag = getDisplayedRank(player);
    if (!rankTag) return "";
    return " §b[" + formatRankTag(rankTag) + "]§r";
}
function refreshNameTag(player) {
    try {
        const isOp = ownsBadge(player, CURRENT_OP_BADGE_ID);
        const opIcon = isOp ? `${glyphFor(CURRENT_OP_BADGE_ID)} ` : "";

        const firstLine =
            `${opIcon}${player.name}${getRankText(player)}`;

        const order = getDisplayOrder(player);
        const secondLine = order.map(id => { const badge = BADGES.find(item => item.id === id); return badge ? formatBadgeIcon(badge) : glyphFor(id); }).join(" ");

        const nextNameTag = secondLine
            ? `${firstLine}
§r${secondLine}`
            : firstLine;

        if (player.nameTag !== nextNameTag) {
            player.nameTag = nextNameTag;
        }
    } catch (error) {
        console.warn(`[Badge] nameTag refresh failed: ${error}`);
    }
}

async function awardBadge(player,id,notify = true) {
    if (!isBadgeStateLoaded(player) || !BADGES.some(b => b.id === id)) return false;
    let ownership;
    try {
        ownership = await addBadgeOwnership(player,id);
    } catch (error) {
        console.warn(`[Badge] ownership save threw for ${player.name}: ${error}`);
        return false;
    }
    if (ownership.status !== "ok") {
        console.warn(`[Badge] ownership save failed for ${player.name}: ${ownership.reason}`);
        return false;
    }
    if (!ownership.changed) return false;
    checkCollectionBadges(player);
    if (MANAGED_BADGE_IDS.has(id)) {
        const earnedAt = await setBadgeEarnedAt(player,id,Date.now());
        if (earnedAt.status !== "ok") console.warn(`[Badge] earned-at save failed for ${player.name}: ${earnedAt.reason}`);
    }
    if (notify) {
        const badge = BADGES.find(b => b.id === id);
        try {
            player.sendMessage(`§aバッジを獲得しました! §r${formatBadgeLabel(badge)}`);
            playBadgeSound(player,id);
        } catch (error) {
            console.warn(`[Badge] acquisition notification failed for ${player.name}: ${error}`);
        }
    }
    try {
        const currentOrder = getDisplayOrder(player);
        await saveDisplayOrder(player,currentOrder);
    } catch (error) {
        console.warn(`[Badge] display order update failed for ${player.name}: ${error}`);
    }
    refreshNameTag(player);
    return true;
}
function playBadgeSound(player, badgeId) {
    const badge = BADGES.find(b => b.id === badgeId);

    if (!badge) return;

    const sound = badge.hidden
        ? HIDDEN_BADGE_SOUND
        : NORMAL_BADGE_SOUND;

    try {
        player.playSound(sound);
    } catch (error) {
        console.warn(`[Badge] sound playback failed: ${error}`);
    }
}

async function syncOperatorBadge(player) {
    try {
        const isOperator = player.playerPermissionLevel === PlayerPermissionLevel.Operator;
        const wasOperator = getWasOperator(player);
        if (isOperator) {
            if (ownsBadge(player,FORMER_OP_BADGE_ID)) {
                const removed = await removeBadgeOwnership(player,FORMER_OP_BADGE_ID);
                if (removed.status !== "ok") return;
            }
            await awardBadge(player,CURRENT_OP_BADGE_ID,true);
            const saved = await setWasOperator(player,true);
            if (saved.status !== "ok") console.warn(`[Badge] operator state save failed for ${player.name}: ${saved.reason}`);
        } else if (wasOperator) {
            if (ownsBadge(player,CURRENT_OP_BADGE_ID)) {
                const removed = await removeBadgeOwnership(player,CURRENT_OP_BADGE_ID);
                if (removed.status !== "ok") return;
            }
            await awardBadge(player,FORMER_OP_BADGE_ID,true);
            const saved = await setWasOperator(player,false);
            if (saved.status !== "ok") console.warn(`[Badge] operator state save failed for ${player.name}: ${saved.reason}`);
        }
    } catch (error) {
        console.warn(`[Badge] OP check failed for ${player.name}: ${error}`);
    }
}

function flushPlaytimeState(player,state,force = false) {
    if (!state || state.pendingSeconds === 0) return true;
    if (!force && !isPlaytimeFlushReady(state,Date.now())) return false;
    const totalSeconds = state.savedSeconds + state.pendingSeconds;
    try {
        player.setDynamicProperty(PLAYTIME_PROPERTY,totalSeconds);
        const verified = player.getDynamicProperty(PLAYTIME_PROPERTY);
        if (verified !== totalSeconds) throw new Error("playtime_readback_mismatch");
        const committed = commitPlaytimeState(state,totalSeconds);
        if (committed.status !== "ok") throw new Error(committed.reason);
        clearStatisticWarning(player,PLAYTIME_PROPERTY);
        return true;
    } catch (error) {
        deferPlaytimeFlush(state,Date.now());
        warnStatisticFailure(player,PLAYTIME_PROPERTY,String(error?.message ?? error));
        return false;
    }
}

function updatePlaytime(player) {
    let state = playtimeStates.get(player.id);
    if (!state) {
        const current = readNonnegativeNumberProperty(player,PLAYTIME_PROPERTY);
        if (current.status === "error") {
            warnStatisticFailure(player,PLAYTIME_PROPERTY,current.reason);
            return;
        }
        state = createPlaytimeState(current.value);
        if (!state) {
            warnStatisticFailure(player,PLAYTIME_PROPERTY,"invalid_playtime_state");
            return;
        }
        playtimeStates.set(player.id,state);
    }
    const advanced = advancePlaytimeState(state);
    if (advanced.status !== "ok") {
        warnStatisticFailure(player,PLAYTIME_PROPERTY,advanced.reason);
        return;
    }
    if (isPlaytimeFlushReady(state,Date.now()) && !flushPlaytimeState(player,state)) return;
    const seconds = state.savedSeconds;
    if (seconds >= 5 * 60 * 60) awardBadge(player, "play-1");
    if (seconds >= 10 * 60 * 60) awardBadge(player, "play-2");
    if (seconds >= 30 * 60 * 60) awardBadge(player, "play-3");
    if (seconds >= 50 * 60 * 60) awardBadge(player, "play-4");
    if (seconds >= 100 * 60 * 60) awardBadge(player, "play-5");
    if (seconds >= 300 * 60 * 60) awardBadge(player, "play-6");
    if (seconds >= 500 * 60 * 60) awardBadge(player, "play-7");
}

async function updateLoginStreak(player) {
    const today = getJSTDate();
    const lastDate = getLastLoginDate(player);
    const update = calculateLoginDayUpdate(
        today,
        lastDate,
        getLoginStreak(player),
        getTotalLoginDays(player),
        getPreviousDate(today)
    );
    if (update.status !== "ok") {
        if (!loginDayWarnings.has(player.id)) {
            console.warn(`[Badge] invalid login-day state for ${player.name}: ${update.reason}`);
            loginDayWarnings.add(player.id);
        }
        return update;
    }
    if (!update.changed) {
        pendingLoginDayPlayers.delete(player.id);
        loginDayWarnings.delete(player.id);
        loginDayRetryAt.delete(player.id);
        return update;
    }
    const saved = await setLoginDayState(player,update);
    if (saved.status !== "ok") {
        pendingLoginDayPlayers.set(player.id,player);
        loginDayRetryAt.set(player.id,Date.now()+30000);
        if (!loginDayWarnings.has(player.id)) {
            console.warn(`[Badge] login-day save failed for ${player.name}: ${saved.reason}`);
            loginDayWarnings.add(player.id);
        }
        return saved;
    }
    pendingLoginDayPlayers.delete(player.id);
    loginDayWarnings.delete(player.id);
    loginDayRetryAt.delete(player.id);
    if (update.streak >= 3) await awardBadge(player,"days-1");
    if (update.streak >= 5) await awardBadge(player,"days-2");
    if (update.streak >= 7) await awardBadge(player,"days-3");
    if (update.streak >= 10) await awardBadge(player,"days-4");
    if (update.streak >= 30) await awardBadge(player,"days-5");
    if (update.streak >= 60) await awardBadge(player,"days-6");
    return { status: "ok",changed: true,streak: update.streak,totalDays: update.totalDays };
}

const pendingLoginDayPlayers = new Map();
const loginDayWarnings = new Set();
const loginDayRetryAt = new Map();
const previousLocations = new Map();
const pendingDistances = new Map();
const conditionReadWarnings = new Set();
const rankSyncWarnings = new Set();

function updateMovementDistance() {
    for (const player of world.getAllPlayers()) {
        try {
            const location = player.location;
            const dimensionId = player.dimension.id;

            const current = {
                x: location.x,
                y: location.y,
                z: location.z,
                dimensionId
            };

            const previous = previousLocations.get(player.id);

            if (previous && previous.dimensionId === dimensionId) {
                const dx = current.x - previous.x;
                const dy = current.y - previous.y;
                const dz = current.z - previous.z;

                const distance = Math.sqrt(
                    dx * dx + dy * dy + dz * dz
                );

                if (distance > 0 && distance < 100) {
                    const pending =
                        (pendingDistances.get(player.id) ?? 0) + distance;

                    pendingDistances.set(player.id, pending);
                }
            }

            previousLocations.set(player.id, current);
        } catch (error) {
            console.warn(`[Badge] movement update failed: ${error}`);
        }
    }
}

function saveMovementDistances() {
    for (const player of world.getAllPlayers()) {
        const pending = pendingDistances.get(player.id) ?? 0;
        if (pending > 0) {
            const current = readNonnegativeNumberProperty(player,DISTANCE_PROPERTY);
            if (current.status === "error") {
                warnStatisticFailure(player,DISTANCE_PROPERTY,current.reason);
                continue;
            }
            const total = current.value + pending;
            try {
                player.setDynamicProperty(DISTANCE_PROPERTY,total);
                pendingDistances.set(player.id,0);
                clearStatisticWarning(player,DISTANCE_PROPERTY);
            } catch (error) {
                warnStatisticFailure(player,DISTANCE_PROPERTY,String(error?.message ?? error));
                continue;
            }
            if (total >= 1000) awardBadge(player, "move-1");
            if (total >= 10000) awardBadge(player, "move-2");
            if (total >= 100000) awardBadge(player, "move-4");
            if (total >= 1000000) awardBadge(player, "move-3");
        }
        if (isBadgeStateLoaded(player)) checkMovementAndPlacementBadges(player);
    }
}

async function revokeConditionBadge(player,id,reason) {
    const badge = BADGES.find(item => item.id === id);
    if (!badge || badge.permanent !== false || !ownsBadge(player,id)) return false;
    let ownership;
    try {
        ownership = await removeBadgeOwnership(player,id);
    } catch (error) {
        console.warn(`[Badge] ownership revoke threw for ${player.name}: ${error}`);
        return false;
    }
    if (ownership.status !== "ok") {
        console.warn(`[Badge] ownership revoke failed for ${player.name}: ${ownership.reason}`);
        return false;
    }
    if (!ownership.changed) return false;
    const historySaved = await appendBadgeManagementHistory(player,{type:"badge_revoked",badgeId:id,reason,admin:"system",at:Date.now()});
    if (historySaved.status !== "ok") console.warn(`[Badge] revocation history save failed for ${player.name}: ${historySaved.reason}`);
    try {
        const currentOrder = getDisplayOrder(player).filter(badgeId => badgeId !== id);
        await saveDisplayOrder(player,currentOrder);
    } catch (error) {
        console.warn(`[Badge] display order update failed for ${player.name}: ${error}`);
    }
    refreshNameTag(player);
    return true;
}
function readNonnegativeNumberProperty(player,property) {
    try {
        const value = player.getDynamicProperty(property);
        if (value === undefined) return { status: "missing",value: 0 };
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
            return { status: "error",reason: "invalid_numeric_property" };
        }
        return { status: "ok",value };
    } catch (error) {
        return {
            status: "error",
            reason: "numeric_property_read_failed",
            message: String(error?.message ?? error).slice(0,500)
        };
    }
}

function checkMovementAndPlacementBadges(player) {
    const distanceResult = readNonnegativeNumberProperty(player,DISTANCE_PROPERTY);
    const placedResult = readNonnegativeNumberProperty(player,PLACE_PROPERTY);
    const movementTiers = [{id:"move-1",threshold:1000},{id:"move-2",threshold:10000},{id:"move-4",threshold:100000},{id:"move-3",threshold:1000000}];
    const placementTiers = [{id:"place-1",threshold:1},{id:"place-2",threshold:100},{id:"place-3",threshold:1000},{id:"place-4",threshold:10000},{id:"place-5",threshold:100000},{id:"place-6",threshold:1000000}];
    const hasMovementBadge = movementTiers.some(tier => ownsBadge(player,tier.id));
    const hasPlacementBadge = placementTiers.some(tier => ownsBadge(player,tier.id));
    if (
        distanceResult.status === "error"
        || placedResult.status === "error"
        || (distanceResult.status === "missing" && hasMovementBadge)
        || (placedResult.status === "missing" && hasPlacementBadge)
    ) {
        if (!conditionReadWarnings.has(player.id)) {
            console.warn(`[Badge] condition evaluation skipped for ${player.name}: movement or placement statistic unavailable`);
            conditionReadWarnings.add(player.id);
        }
        return;
    }
    conditionReadWarnings.delete(player.id);
    const distance = distanceResult.value;
    const placed = placedResult.value;
    for (const tier of movementTiers) {
        if (distance >= tier.threshold) awardBadge(player,tier.id,true);
        else revokeConditionBadge(player,tier.id,"移動距離が獲得条件を下回った");
    }
    for (const tier of placementTiers) {
        if (placed >= tier.threshold) awardBadge(player,tier.id,true);
        else revokeConditionBadge(player,tier.id,"設置数が獲得条件を下回った");
    }
}
function updatePlacedBlocks(player,typeId) {
    const current = readNonnegativeNumberProperty(player,PLACE_PROPERTY);
    if (current.status === "error") {
        warnStatisticFailure(player,PLACE_PROPERTY,current.reason);
        return;
    }
    const total = current.value + 1;
    try {
        player.setDynamicProperty(PLACE_PROPERTY,total);
        clearStatisticWarning(player,PLACE_PROPERTY);
    } catch (error) {
        warnStatisticFailure(player,PLACE_PROPERTY,String(error?.message ?? error));
        return;
    }
    updateBlockCategoryCount(player,typeId,"placed");

    if (total >= 1) awardBadge(player, "place-1");
    if (total >= 100) awardBadge(player, "place-2");
    if (total >= 1000) awardBadge(player, "place-3");
    if (total >= 10000) awardBadge(player, "place-4");
    if (total >= 100000) awardBadge(player, "place-5");
    if (total >= 1000000) awardBadge(player, "place-6");
}

function updateBrokenBlocks(player,typeId) {
    const current = readNonnegativeNumberProperty(player,BROKEN_PROPERTY);
    if (current.status === "error") {
        warnStatisticFailure(player,BROKEN_PROPERTY,current.reason);
        return;
    }
    const total = current.value + 1;
    try {
        player.setDynamicProperty(BROKEN_PROPERTY,total);
        clearStatisticWarning(player,BROKEN_PROPERTY);
    } catch (error) {
        warnStatisticFailure(player,BROKEN_PROPERTY,String(error?.message ?? error));
        return;
    }
    updateBlockCategoryCount(player,typeId,"broken");
}

function checkStampBadges(player) {
    let count = 0;

    for (let i = 1; i <= STAMP_COUNT; i++) {
        if (player.hasTag(`stamp_${i}`)) count++;
    }

    if (count >= 3) awardBadge(player, "stamp-1");
    if (count >= 5) awardBadge(player, "stamp-2");
    if (count >= 7) awardBadge(player, "stamp-3");
    if (count >= STAMP_COUNT) awardBadge(player, "stamp-4");
}

function checkSecretCommandBadges(player) {
    let count = 0;

    for (let i = 1; i <= SECRET_COMMAND_COUNT; i++) {
        if (player.hasTag(`secret_cmd_${i}`)) count++;
    }

    for (let i = 1; i <= count; i++) {
        awardBadge(player, `secret-cmd-${i}`);
    }

    if (count >= SECRET_COMMAND_COUNT) {
        awardBadge(player, "secret-cmd-master");
    }
}

function isXmasPeriod(date = getJSTDate()) {
    return date >= XMAS_START && date <= XMAS_END;
}

function checkChristmasLogin(player) {
    const today = getJSTDate();
    if (!isXmasPeriod(today)) return;
    awardBadge(player, "xmas-visitor");
    if (today === XMAS_END) awardBadge(player, "xmas-blessing");
}

function checkChristmasStar(player) {
    if (player.hasTag("cevent_star")) {
        awardBadge(player, "xmas-star");
    }
}

function checkChristmasPresent(player) {
    for (let i = 1; i <= 10; i++) {
        if (!player.hasTag(`cevent_stamp_${i}`)) return;
    }
    if (isXmasPeriod()) awardBadge(player, "xmas-present");
}

async function registerChristmasBread(player,itemStack) {
    if (!itemStack || !/^xmas:xmas_(0[1-9]|10)$/.test(itemStack.typeId)) return;
    if (!isXmasPeriod()) return;
    const saved = await updateProgressArray(player,XMAS_BREAD_PROPERTY,breads => {
        if (!breads.includes(itemStack.typeId)) breads.push(itemStack.typeId);
        return breads;
    });
    if (saved.status !== "ok") {
        console.warn(`[Badge] Christmas bread progress save failed for ${player.name}: ${saved.reason}`);
        return;
    }
    if (saved.value.length >= XMAS_BREAD_COUNT) await awardBadge(player,"xmas-bread");
}


function getEquipment(player, slot) {
    try {
        const equippable = player.getComponent("minecraft:equippable");
        return equippable?.getEquipment(slot);
    } catch (error) {
        return undefined;
    }
}

function isSantaItem(item, expectedType, expectedName) {
    if (!item || item.typeId !== expectedType) return false;

    const itemName = (item.nameTag ?? "")
        .replace(/§[0-9a-fk-or]/gi, "");

    return itemName.includes(expectedName);
}

function checkSantaEquipment(player) {
    if (!isXmasPeriod()) return;
    if (ownsBadge(player, "xmas-santa")) return;

    try {
        const head = getEquipment(player, EquipmentSlot.Head);
        const chest = getEquipment(player, EquipmentSlot.Chest);
        const legs = getEquipment(player, EquipmentSlot.Legs);
        const feet = getEquipment(player, EquipmentSlot.Feet);

        const allMatch =
            isSantaItem(head, "minecraft:leather_helmet", "サンタの帽子") &&
            isSantaItem(chest, "minecraft:leather_chestplate", "サンタの上着") &&
            isSantaItem(legs, "minecraft:leather_leggings", "サンタのズボン") &&
            isSantaItem(feet, "minecraft:netherite_boots", "サンタのブーツ");

        if (allMatch) awardBadge(player, "xmas-santa");
    } catch (error) {
        console.warn(`[Badge] Santa badge check failed for ${player.name}: ${error}`);
    }
}

async function registerSnowGolemSummon(player) {
    if (!isXmasPeriod()) return;
    const saved = await incrementProgressNumber(player,XMAS_SNOWMAN_PROPERTY);
    if (saved.status !== "ok") {
        console.warn(`[Badge] snowman progress save failed for ${player.name}: ${saved.reason}`);
        return;
    }
    if (saved.after >= 5) await awardBadge(player,"xmas-snowman");
}

async function registerBread(player,itemStack) {
    if (!itemStack) return;

    const match = /^neta:pan_(\d{3})$/.exec(itemStack.typeId);
    if (!match) return;

    const number = Number(match[1]);
    if (number < 1 || number > BREAD_MAX_ID) return;

    const saved = await updateProgressArray(player,BREAD_PROPERTY,breads => {
        if (!breads.includes(itemStack.typeId)) breads.push(itemStack.typeId);
        return breads;
    });
    if (saved.status !== "ok") {
        console.warn(`[Badge] bread progress save failed for ${player.name}: ${saved.reason}`);
        return;
    }
    if (saved.value.length >= BREAD_TARGET_COUNT) await awardBadge(player,"bread-master");
}

function checkCountTierBadges(player,kind) {
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    const tiers = kind === "idea" ? IDEA_BADGE_TIERS : GRIEF_BADGE_TIERS;
    const count = getProgressNumber(player,property);
    for (const tier of tiers) if (count >= tier.threshold) awardBadge(player,tier.id,true);
}

function syncCountTierBadges(player,kind) {
    const tiers = kind === "idea" ? IDEA_BADGE_TIERS : GRIEF_BADGE_TIERS;
    const count = getProgressNumber(player,kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY);
    for (const tier of tiers) {
        if (count >= tier.threshold) awardBadge(player,tier.id,true);
    }
}

async function updateIdeaAdoptionCount(player) {
    const saved = await incrementProgressNumber(player,IDEA_ADOPTION_PROPERTY);
    if (saved.status === "ok") checkCountTierBadges(player,"idea");
    return saved;
}

async function updateApprovedGriefReportCount(player) {
    const saved = await incrementProgressNumber(player,APPROVED_GRIEF_REPORT_PROPERTY);
    if (saved.status === "ok") checkCountTierBadges(player,"report");
    return saved;
}

async function registerUnhealthyBread(player,itemStack) {
    if (!itemStack || ownsBadge(player,"unhealthy") || !UNHEALTHY_BREAD_IDS.has(itemStack.typeId)) return;
    const saved = await updateProgressArray(player,UNHEALTHY_BREAD_PROPERTY,breads => {
        if (!breads.includes(itemStack.typeId)) breads.push(itemStack.typeId);
        return breads;
    });
    if (saved.status !== "ok") {
        console.warn(`[Badge] unhealthy bread progress save failed for ${player.name}: ${saved.reason}`);
        return;
    }
    if ([...UNHEALTHY_BREAD_IDS].every(id => saved.value.includes(id))) await awardBadge(player,"unhealthy",true);
}

function checkPlayerHeadBadge(player) {
    try {
        const equipment = player.getComponent("minecraft:equippable");
        const head = equipment?.getEquipment(EquipmentSlot.Head);
        if (head?.typeId === "minecraft:player_head") awardBadge(player,"server-head",true);
    } catch (error) {
        console.warn(`[Badge] player head check failed: ${error}`);
    }
}

async function applyCountAdjustment(admin,target,kind,delta,reason) {
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    const saved = await adjustProgressNumber(target,property,delta);
    if (saved.status !== "ok") return saved;
    syncCountTierBadges(target,kind);
    const historySaved = await appendBadgeManagementHistory(target,{type:"count_adjustment",kind,before:saved.before,delta,after:saved.after,reason,admin:admin.name,at:Date.now()});
    if (historySaved.status !== "ok") console.warn(`[Badge] count adjustment history save failed for ${target.name}: ${historySaved.reason}`);
    return { status: "ok" };
}

async function updateBugReportCount(player) {
    const saved = await incrementProgressNumber(player,BUG_REPORT_PROPERTY);
    if (saved.status !== "ok") return saved;
    const count = saved.after;
    if (count >= 1) await awardBadge(player,"bug-1");
    if (count >= 3) await awardBadge(player,"bug-2");
    if (count >= 5) await awardBadge(player,"bug-3");
    return saved;
}

function checkCollectionBadges(player) {
    const count = getOwnedBadges(player).filter(b =>
        !b.id.startsWith("collect-")
    ).length;

    if (count >= 10) awardBadge(player, "collect-1");
    if (count >= 20) awardBadge(player, "collect-2");
    if (count >= 30) awardBadge(player, "collect-3");
}

function checkPlaytimeBadges(player) {
    const seconds = getNumberProperty(player,PLAYTIME_PROPERTY);
    if (seconds >= 5 * 60 * 60) awardBadge(player,"play-1");
    if (seconds >= 10 * 60 * 60) awardBadge(player,"play-2");
    if (seconds >= 30 * 60 * 60) awardBadge(player,"play-3");
    if (seconds >= 50 * 60 * 60) awardBadge(player,"play-4");
    if (seconds >= 100 * 60 * 60) awardBadge(player,"play-5");
    if (seconds >= 300 * 60 * 60) awardBadge(player,"play-6");
    if (seconds >= 500 * 60 * 60) awardBadge(player,"play-7");
}

function checkBreadCollectionBadge(player) {
    if (getProgressArray(player,BREAD_PROPERTY).length >= BREAD_TARGET_COUNT) awardBadge(player,"bread-master");
}

function checkUnhealthyBreadCollectionBadge(player) {
    const breads = getProgressArray(player,UNHEALTHY_BREAD_PROPERTY);
    if ([...UNHEALTHY_BREAD_IDS].every(id => breads.includes(id))) awardBadge(player,"unhealthy",true);
}

function checkChristmasBreadCollectionBadge(player) {
    if (getProgressArray(player,XMAS_BREAD_PROPERTY).length >= XMAS_BREAD_COUNT) awardBadge(player,"xmas-bread");
}

function checkChristmasSnowmanBadge(player) {
    if (getProgressNumber(player,XMAS_SNOWMAN_PROPERTY) >= 5) awardBadge(player,"xmas-snowman");
}

function checkBugReportBadges(player) {
    const count = getProgressNumber(player,BUG_REPORT_PROPERTY);
    if (count >= 1) awardBadge(player,"bug-1");
    if (count >= 3) awardBadge(player,"bug-2");
    if (count >= 5) awardBadge(player,"bug-3");
}

function checkMigratedProgressBadges(player) {
    checkPlaytimeBadges(player);
    checkMovementAndPlacementBadges(player);
    checkBreadCollectionBadge(player);
    checkUnhealthyBreadCollectionBadge(player);
    checkChristmasBreadCollectionBadge(player);
    checkChristmasSnowmanBadge(player);
    checkBugReportBadges(player);
}

function checkAllBadgeConditions(player) {
    checkCountTierBadges(player,"idea");
    checkCountTierBadges(player,"report");
    checkStampBadges(player);
    checkChristmasPresent(player);
    checkChristmasStar(player);
    checkSecretCommandBadges(player);
    checkCollectionBadges(player);
}

async function initializePlayer(player,isJoining = false) {
    const migration = await runLegacyMigrationV4(player,BADGES.map(badge => badge.id),yieldMigrationTick);
    if (migration.status !== "ok") {
        console.warn(`[Badge] migration blocked for ${player.name}: ${migration.reason}`);
        try {
            player.sendMessage("§cバッジデータの確認に失敗したため、一部機能を停止しました。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const profileLoaded = await loadProfileState(player);
    if (profileLoaded.status !== "ok") {
        console.warn(`[Badge] profile state load failed for ${player.name}: ${profileLoaded.reason}`);
        try {
            player.sendMessage("§cプロフィール設定を読み込めませんでした。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const integrationLoaded = await loadIntegrationState(player);
    if (integrationLoaded.status !== "ok") {
        console.warn(`[Badge] integration state load failed for ${player.name}: ${integrationLoaded.reason}`);
        try {
            player.sendMessage("§c連携設定を読み込めませんでした。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const progressLoaded = await loadProgressState(player);
    if (progressLoaded.status !== "ok") {
        console.warn(`[Badge] progress state load failed for ${player.name}: ${progressLoaded.reason}`);
        try {
            player.sendMessage("§c進捗データを読み込めませんでした。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const statsLoaded = await loadStatsState(player);
    if (statsLoaded.status !== "ok") {
        console.warn(`[Badge] stats state load failed for ${player.name}: ${statsLoaded.reason}`);
        try {
            player.sendMessage("§cログイン統計を読み込めませんでした。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const violationLoaded = await loadViolationState(player);
    if (violationLoaded.status !== "ok") {
        console.warn(`[Badge] violation state load failed for ${player.name}: ${violationLoaded.reason}`);
        try {
            player.sendMessage("§c違反履歴を読み込めませんでした。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const loaded = await loadBadgeState(player);
    if (loaded.status !== "ok") {
        console.warn(`[Badge] badge state load failed for ${player.name}: ${loaded.reason}`);
        try {
            player.sendMessage("§cバッジデータを読み込めませんでした。管理者に連絡してください。");
        } catch {
        }
        return false;
    }
    const rankSync = await syncRankState(player);
    if (rankSync.status === "ok") rankSyncWarnings.delete(player.id);
    else if (!rankSyncWarnings.has(player.id)) {
        console.warn(`[Badge] rank tag sync failed for ${player.name}: ${rankSync.reason}`);
        rankSyncWarnings.add(player.id);
    }
    await checkViolationDecay(player);
    if (BETA_PLAYER_IDS.includes(player.id)) {
        await awardBadge(player,"beta",true);
    }
    await syncOperatorBadge(player);
    await updateLoginStreak(player);
    if (isJoining) {
        checkChristmasLogin(player);
        player.sendMessage("§d[バッジ] §fコンパスをシフトしながら使用すると、バッジメニューを開けます。");
    }
    if (!(await saveDisplayOrder(player,getDisplayOrder(player)))) {
        console.warn(`[Badge] display order initialization failed for ${player.name}`);
    }
    refreshNameTag(player);
    checkAllBadgeConditions(player);
    checkMigratedProgressBadges(player);
    return true;
}
async function showIssuedDiscordVerifyCodeForm(player, discordUsername) {
    const issuedCode = createBundledDiscordAuthCode(player, discordUsername);
    if (!issuedCode) {
        player.sendMessage("§cDiscordユーザー名が未登録のためコードを発行できませんでした。");
        return showMainMenu(player);
    }

    player.sendMessage(`§a[Discord確認用コード] §f${issuedCode}`);

    const modal = new ModalFormData()
        .title("Discord確認用コード")
        .textField(
            "以下のコードをコピーして、Discordの「コードを入力」ボタンから送信してください",
            issuedCode,
            { defaultValue: issuedCode }
        );

    await modal.show(player);
    return showMainMenu(player);
}

async function showDiscordUnlinkConfirmForm(player) {
    const linkedUser = getLinkedDiscordUsername(player);
    const canIssueCode = Boolean(linkedUser && linkedUser !== "連携済み");

    const form = new ActionFormData()
        .title("Discord連携管理")
        .body(
            `現在連携中: ${linkedUser ?? "連携済み"}\n` +
            "Discord側でロールを付与するための確認用コードを発行するか、連携を解除できます。"
        );

    if (canIssueCode) {
        form.button("§0Discord確認用コードを発行");
    }
    form.button("§c連携を解除する");
    form.button("§0キャンセル");

    const res = await form.show(player);
    if (res.canceled) return showMainMenu(player);

    if (canIssueCode) {
        if (res.selection === 0) {
            return showIssuedDiscordVerifyCodeForm(player, linkedUser);
        }
        if (res.selection === 1) {
            await unlinkDiscord(player,{ notifyPlayer: true });
            return showMainMenu(player);
        }
        return showMainMenu(player);
    } else {
        if (res.selection === 0) {
            await unlinkDiscord(player,{ notifyPlayer: true });
            return showMainMenu(player);
        }
        return showMainMenu(player);
    }
}

async function showDiscordAuthForm(player) {
    const linkedUser = getLinkedDiscordUsername(player);
    if (linkedUser || ownsBadge(player, "discord")) {
        return showDiscordUnlinkConfirmForm(player);
    }

    const modal = new ModalFormData()
        .title("Discord連携認証")
        .textField(
            "Discordで発行した認証コード（ユーザー名:コード）を入力してください",
            "例: taro_dev:A1B2C3D4E5"
        );

    const res = await modal.show(player);
    if (res.canceled) return showMainMenu(player);

    const entered = res.formValues?.[0] ?? "";
    const verifiedUsername = verifyBundledDiscordAuthCode(player, entered);
    if (!verifiedUsername) {
        player.sendMessage("§c認証コードが正しくないか、有効期限が切れています。");
        return showMainMenu(player);
    }

    const linked = await setDiscordLinkState(player,true,verifiedUsername);
    if (linked.status !== "ok") {
        player.sendMessage("§cDiscord連携情報を保存できませんでした。もう一度お試しください。");
        return showMainMenu(player);
    }
    await awardBadge(player,"discord",true);
    await showIssuedDiscordVerifyCodeForm(player, verifiedUsername);
}


const LUMINOTE_INSTALLED_TAG = "luminote_installed";
const LUMINOTE_SOUNDS = [
    "luminote.xmassong01",
    "luminote.xmassong02",
    "luminote.xmassong03",
    "luminote.xmassong04",
    "luminote.xmassong05",
    "luminote.xmassong06",
    "luminote.xmassong07",
    "luminote.xmassong08",
    "luminote.xmassong09",
    "luminote.xmassong10"
];

function hasLuminote(player) {
    try {
        return player.hasTag(LUMINOTE_INSTALLED_TAG);
    } catch {
        return false;
    }
}

async function showLuminoteVolumeSettings(player) {
    const form = new ModalFormData()
        .title("Luminote 音量設定")
        .slider("音量（0～100%）\n変更は次の曲から反映されます。", 0, 100, { valueStep: 10, defaultValue: getLuminoteVolume(player) });

    const res = await form.show(player);
    if (res.canceled) return showLuminoteSettings(player);

    try {
        const saved = await setLuminoteVolume(player,res.formValues?.[0] ?? DEFAULT_LUMINOTE_VOLUME);
        if (saved.status !== "ok") throw new Error(saved.reason);
        const volume = saved.value;
        if (volume === 0) {
            for (const soundId of LUMINOTE_SOUNDS) {
                try {
                    player.stopSound(soundId);
                } catch {}
            }
        }
        player.sendMessage(volume === 0
            ? "§a[Luminote] 音量を0%にしました。現在の曲も停止しました。"
            : `§a[Luminote] 音量を${volume}%に設定しました。次の曲から反映されます。`);
    } catch (error) {
        player.sendMessage("§c[Luminote] 音量設定を保存できませんでした。");
        console.warn(`[Badge] Luminote volume setting error: ${error}`);
    }
    return showLuminoteSettings(player);
}

async function showLuminoteSettings(player) {
    const disabled = getLuminoteMusicOff(player);
    const volume = getLuminoteVolume(player);
    const form = new ActionFormData()
        .title("Luminote 音楽設定")
        .body(
            `現在の設定：${disabled ? "§cOFF" : "§aON"}\n§r音量：${volume}%\n\n` +
            "OFFにすると再生中の曲も停止します。\nON/OFFと音量はプレイヤーごとに保存されます。"
        )
        .button(disabled ? "§0音楽をONにする" : "§0音楽をOFFにする")
        .button("§0音量を変更する")
        .button("§0戻る");

    const res = await form.show(player);
    if (res.canceled) return;

    if (res.selection === 1) return showLuminoteVolumeSettings(player);
    if (res.selection === 2) return showMainMenu(player);

    try {
        const saved = await setLuminoteMusicOff(player,!disabled);
        if (saved.status !== "ok") throw new Error(saved.reason);
        if (disabled) {
            player.sendMessage("§a[Luminote] 音楽をONにしました。次の曲から再生されます。");
        } else {
            for (const soundId of LUMINOTE_SOUNDS) {
                try {
                    player.stopSound(soundId);
                } catch {}
            }
            player.sendMessage("§e[Luminote] 音楽をOFFにしました。");
        }
    } catch (error) {
        player.sendMessage("§c[Luminote] 設定を変更できませんでした。");
        console.warn(`[Badge] Luminote setting error: ${error}`);
    }

    return showLuminoteSettings(player);
}


const violationWarnings = new Map();

async function checkViolationDecay(player) {
    const state = getViolationState(player);
    const today = getJSTDate();
    if (state.decayCheckDay === today) return { status: "ok",changed: false };
    if (Date.now() < (violationWarnings.get(player.id) ?? 0)) return { status: "error",reason: "retry_throttled" };
    const saved = await updateViolationDecay(player,today,Date.now(),VIOLATION_DECAY_MS);
    if (saved.status !== "ok") {
        if (!violationWarnings.has(player.id)) console.warn(`[Badge] violation decay save failed for ${player.name}: ${saved.reason}`);
        violationWarnings.set(player.id,Date.now()+30000);
        return saved;
    }
    violationWarnings.delete(player.id);
    return saved;
}

function isServerAdmin(player) {
    try {
        return player.hasTag(SERVER_ADMIN_TAG);
    } catch {
        return false;
    }
}

async function showViolationAdminMenu(admin) {
    if (!isServerAdmin(admin)) return;
    const form = new ActionFormData()
        .title("違反点数管理")
        .body("サーバー管理者専用メニューです。")
        .button("§0違反点数を追加")
        .button("§0違反履歴を確認")
        .button("§0記録を取り消す")
        .button("§0手動で減点")
        .button("§0閉じる");
    const res = await form.show(admin);
    if (res.canceled || res.selection === 4) return;
    if (res.selection === 0) return showViolationPlayerList(admin,"add");
    if (res.selection === 1) return showViolationPlayerList(admin,"history");
    if (res.selection === 2) return showViolationPlayerList(admin,"cancel");
    if (res.selection === 3) return showViolationPlayerList(admin,"reduce");
}

async function showViolationPlayerList(admin,mode) {
    if (!isServerAdmin(admin)) return;
    const players = world.getAllPlayers().filter(isBadgeStateLoaded);
    const form = new ActionFormData()
        .title("対象プレイヤー")
        .body("操作するプレイヤーを選択してください。現在オンラインのプレイヤーが対象です。");
    for (const target of players) {
        form.button(`§0${target.name} §7(${getViolationPoints(target)}点)`);
    }
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === players.length) return showViolationAdminMenu(admin);
    const target = players[res.selection];
    if (!target) return showViolationAdminMenu(admin);
    if (mode === "add") return showViolationAddForm(admin,target);
    if (mode === "history") return showViolationHistory(admin,target,0);
    if (mode === "cancel") return showViolationCancelList(admin,target);
    if (mode === "reduce") return showViolationReduceForm(admin,target);
}

async function showViolationAddForm(admin,target) {
    if (!isServerAdmin(admin)) return;
    const modal = new ModalFormData()
        .title("違反点数の追加")
        .textField("違反行為の説明（必須）","虚偽通報が確認されたため")
        .textField("追加する点数（1以上の整数）","2");
    const res = await modal.show(admin);
    if (res.canceled) return showViolationAdminMenu(admin);
    const description = String(res.formValues?.[0] ?? "").trim();
    const points = Number(String(res.formValues?.[1] ?? "").trim());
    if (!description) {
        admin.sendMessage("§c違反行為の説明は必須です。");
        return showViolationAddForm(admin,target);
    }
    if (!Number.isSafeInteger(points) || points < 1 || points > 1000) {
        admin.sendMessage("§c点数は1～1000の整数で入力してください。");
        return showViolationAddForm(admin,target);
    }
    const saved = await applyViolationAdjustment(target,points,{
        action:"addition",
        description,
        admin:admin.name
    },{ lastAdd: Date.now(),resetDecay: true });
    if (saved.status !== "ok") {
        admin.sendMessage("§c違反点数を保存できませんでした。変更は確定していません。");
        return showViolationAdminMenu(admin);
    }
    admin.sendMessage(`§a${target.name} に${points}点追加しました。`);
    return showViolationAdminMenu(admin);
}

async function showViolationReduceForm(admin,target) {
    if (!isServerAdmin(admin)) return;
    const current = getViolationPoints(target);
    if (current <= 0) {
        admin.sendMessage("§eこのプレイヤーの違反点数は0点です。");
        return showViolationAdminMenu(admin);
    }
    const modal = new ModalFormData()
        .title("違反点数の手動減点")
        .textField("減点理由（必須）","管理者による減点")
        .textField(`減点する点数（1～${current}）`,"1");
    const res = await modal.show(admin);
    if (res.canceled) return showViolationAdminMenu(admin);
    const description = String(res.formValues?.[0] ?? "").trim();
    const points = Number(String(res.formValues?.[1] ?? "").trim());
    if (!description) {
        admin.sendMessage("§c減点理由は必須です。");
        return showViolationReduceForm(admin,target);
    }
    if (!Number.isSafeInteger(points) || points < 1 || points > current) {
        admin.sendMessage(`§c点数は1～${current}の整数で入力してください。`);
        return showViolationReduceForm(admin,target);
    }
    const saved = await applyViolationAdjustment(target,-points,{
        action:"manual_reduction",
        description,
        admin:admin.name
    });
    if (saved.status !== "ok") {
        admin.sendMessage("§c違反点数を保存できませんでした。変更は確定していません。");
        return showViolationAdminMenu(admin);
    }
    admin.sendMessage(`§a${target.name} の点数を${points}点減らしました。`);
    return showViolationAdminMenu(admin);
}

async function showViolationHistory(admin,target,page) {
    if (!isServerAdmin(admin)) return;
    const count = getViolationRecordCount(target);
    const pageSize = 8;
    const totalPages = Math.max(1,Math.ceil(count/pageSize));
    const currentPage = Math.min(Math.max(0,page),totalPages-1);
    const start = Math.max(1,count-currentPage*pageSize-pageSize+1);
    const end = Math.max(0,count-currentPage*pageSize);
    const lines = [];
    for (let index=end;index>=start;index--) {
        const loaded = await getViolationRecord(target,index);
        if (loaded.status === "error") {
            admin.sendMessage("§c違反履歴を読み込めませんでした。管理者に連絡してください。");
            return showViolationAdminMenu(admin);
        }
        const record = loaded.record;
        if (!record) continue;
        const date = new Date(record.timestamp+9*60*60*1000).toISOString().replace("T"," ").slice(0,16);
        const delta = record.delta > 0 ? `+${record.delta}` : String(record.delta);
        lines.push(`§f#${record.id} §e${delta}点 §7${date}\n§f${record.description}\n§8操作: ${record.admin}`);
    }
    const form = new ActionFormData()
        .title(`${target.name} の違反履歴`)
        .body(applyJapaneseCounterSpacing(admin,`現在の点数: §e${getViolationPoints(target)}点§r\n履歴 ${count}件・${currentPage+1}/${totalPages}ページ\n\n${lines.length ? lines.join("\n\n") : "履歴はありません。"}`));
    if (currentPage > 0) form.button("§0新しい履歴");
    if (currentPage < totalPages-1) form.button("§0古い履歴");
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled) return showViolationAdminMenu(admin);
    let selection = res.selection;
    if (currentPage > 0) {
        if (selection === 0) return showViolationHistory(admin,target,currentPage-1);
        selection--;
    }
    if (currentPage < totalPages-1 && selection === 0) return showViolationHistory(admin,target,currentPage+1);
    return showViolationAdminMenu(admin);
}

async function showViolationCancelList(admin,target) {
    if (!isServerAdmin(admin)) return;
    const loaded = await getViolationRecords(target,yieldMigrationTick);
    if (loaded.status !== "ok") {
        admin.sendMessage("§c違反履歴を読み込めませんでした。管理者に連絡してください。");
        return showViolationAdminMenu(admin);
    }
    const cancelled = new Set(loaded.records.filter(record => record.action === "cancel" && record.relatedId).map(record => record.relatedId));
    const candidates = loaded.records
        .filter(record => ["addition","manual_reduction","auto_reduction"].includes(record.action) && !cancelled.has(record.id))
        .sort((a,b) => b.id-a.id);
    const form = new ActionFormData()
        .title("取り消す記録")
        .body(`${target.name} の現在点数: ${getViolationPoints(target)}点\n取り消す記録を選択してください。`);
    for (const record of candidates) {
        const delta = record.delta > 0 ? `+${record.delta}` : String(record.delta);
        form.button(`§0#${record.id} ${delta}点: ${record.description.slice(0,35)}`);
    }
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === candidates.length) return showViolationAdminMenu(admin);
    const record = candidates[res.selection];
    if (!record) return showViolationAdminMenu(admin);
    const nextPoints = getViolationPoints(target)-record.delta;
    if (nextPoints < 0) {
        admin.sendMessage("§cこの記録を取り消すと点数が負数になるため、取り消せません。");
        return showViolationAdminMenu(admin);
    }
    const saved = await applyViolationAdjustment(target,-record.delta,{
        action:"cancel",
        description:`記録 #${record.id} の取り消し: ${record.description}`,
        admin:admin.name,
        relatedId:record.id
    });
    if (saved.status !== "ok") {
        admin.sendMessage("§c違反点数を保存できませんでした。変更は確定していません。");
        return showViolationAdminMenu(admin);
    }
    admin.sendMessage(`§a${target.name} の記録 #${record.id} を取り消しました。履歴自体は残しています。`);
    return showViolationAdminMenu(admin);
}

function formatJSTTimestamp(timestamp) {
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp <= 0) return "未記録";
    return new Date(timestamp + 9 * 60 * 60 * 1000).toISOString().replace("T"," ").slice(0,19);
}

async function showRanking(player) {
    const online = world.getAllPlayers().filter(target=>isBadgeStateLoaded(target) && getProfileVisibility(target,"ranking"));
    const categories = [
        {label:"プレイ時間",property:PLAYTIME_PROPERTY,unit:"秒",format:value=>Math.floor(value / 3600) + "時間"},
        {label:"累計ログイン日数",property:null,unit:"日",format:value=>value + "日",get:target=>getTotalLoginDays(target)},
        {label:"ブロック設置数",property:PLACE_PROPERTY,unit:"個",format:value=>value.toLocaleString("ja-JP") + "個"},
        {label:"ブロック破壊数",property:BROKEN_PROPERTY,unit:"個",format:value=>value.toLocaleString("ja-JP") + "個"},
        {label:"移動距離",property:DISTANCE_PROPERTY,unit:"m",format:value=>Math.floor(value).toLocaleString("ja-JP") + "m"},
        {label:"獲得バッジ数",property:null,unit:"個",format:value=>value + "個",get:target=>getOwnedBadges(target).length}
    ];
    const menu = new ActionFormData().title("ランキング").body("現在オンラインのプレイヤーを対象にした順位です。");
    for (const category of categories) menu.button("§0" + category.label);
    menu.button("§0戻る");
    const result = await menu.show(player);
    if (result.canceled || result.selection === categories.length) return showMainMenu(player);
    const category = categories[result.selection];
    const ranking = buildCompetitionRanking(online.map(target=>({name:target.name,value:category.get ? category.get(target) : getNumberProperty(target,category.property)})),15);
    if (ranking.status !== "ok") {
        player.sendMessage("§cランキングのデータを確認できませんでした。");
        return showRanking(player);
    }
    const rows = ranking.rows;
    const lines = ranking.visibleRows.map(row=>(row.rank + "位 " + row.name + " : " + category.format(row.value)));
    const ownRow = rows.find(row=>row.name === player.name);
    if (ownRow && ownRow.rank > 15) lines.push("", "あなたは15位圏外です。", "基準スコア: " + category.format(ownRow.value));
    const detail = new ActionFormData().title(category.label).body(lines.length ? lines.join("\n") : "対象プレイヤーがいません。").button("§0戻る");
    await detail.show(player);
    return showRanking(player);
}

async function showRankManagementForTarget(admin,target) {
    if (!admin.hasTag(ADMIN_TAG) && !isServerAdmin(admin)) return showAdminPlayerInfo(admin);
    const rankTags = target.getTags().filter(tag => tag.startsWith("rank_"));
    const body = [
        "現在の表示ランク: " + (getRankText(target).trim() || "なし"),
        "",
        "所持ランク:",
        rankTags.length ? rankTags.join("\n") : "なし"
    ].join("\n");
    const form = new ActionFormData().title("ランク情報").body(body).button("§0戻る");
    await form.show(admin);
    return showAdminPlayerInfo(admin);
}
async function showViolationTargetMenu(admin,target) {
    if (!isServerAdmin(admin)) return showAdminPlayerInfo(admin);
    const form = new ActionFormData().title("違反点数管理").body(target.name + " の現在の違反点数: " + getViolationPoints(target) + "点").button("§0違反点数を追加").button("§0違反履歴を確認").button("§0記録を取り消す").button("§0手動で減点").button("§0戻る");
    const result = await form.show(admin);
    if (result.canceled || result.selection === 4) return showAdminPlayerInfo(admin);
    if (result.selection === 0) return showViolationAddForm(admin,target);
    if (result.selection === 1) return showViolationHistory(admin,target,0);
    if (result.selection === 2) return showViolationCancelList(admin,target);
    if (result.selection === 3) return showViolationReduceForm(admin,target);
}
async function showAdminPlayerInfo(admin) {
    if (!admin.hasTag(ADMIN_TAG) && !isServerAdmin(admin)) return showMainMenu(admin);
    const players = world.getAllPlayers().filter(isBadgeStateLoaded);
    const form = new ActionFormData().title("プレイヤー情報").body("現在オンラインのプレイヤーを選択してください。");
    for (const target of players) form.button("§0" + target.name);
    form.button("§0戻る");
    const result = await form.show(admin);
    if (result.canceled || result.selection === players.length) return showAdminMenu(admin);
    const target = players[result.selection];
    if (!target) return showAdminPlayerInfo(admin);
    const badges = getOwnedBadges(target).length;
    const rank = getRankText(target).trim() || "なし";
    const playtime = getNumberProperty(target,PLAYTIME_PROPERTY);
    const loginDays = getTotalLoginDays(target);
    const placed = getNumberProperty(target,PLACE_PROPERTY);
    const broken = getNumberProperty(target,BROKEN_PROPERTY);
    const distance = getNumberProperty(target,DISTANCE_PROPERTY);
    const lastLogin = getLastLoginDate(target) || "未記録";
    const body = ["プレイヤー名: " + target.name,"プレイヤーID: " + target.id,"状態: オンライン","最終ログイン日: " + lastLogin,"ランク: " + rank,"プレイ時間: " + Math.floor(playtime/3600) + "時間","累計ログイン日数: " + loginDays + "日","設置数: " + placed.toLocaleString("ja-JP") + "個","破壊数: " + broken.toLocaleString("ja-JP") + "個","移動距離: " + Math.floor(distance).toLocaleString("ja-JP") + "m","獲得バッジ数: " + badges + "個"].join("\n");
    const detail = new ActionFormData().title("プレイヤー情報").body(body).button("§0ランク情報").button("§0違反点数管理").button("§0戻る");
    const selected = await detail.show(admin);
    if (selected.canceled || selected.selection === 2) return showAdminPlayerInfo(admin);
    if (selected.selection === 0) return showRankManagementForTarget(admin,target);
    if (selected.selection === 1) { if (!isServerAdmin(admin)) { admin.sendMessage("§c違反点数管理の権限がありません。"); return showAdminPlayerInfo(admin); } return showViolationTargetMenu(admin,target); }
}
const PROFILE_VISIBILITY_PROPERTIES = { profile: "badge:public_profile", stats: "badge:public_stats", ranking: "badge:public_ranking", badges: "badge:public_badges" };

function isProfileAdministrator(player) {
    return player.hasTag(ADMIN_TAG) || isServerAdmin(player);
}

async function showProfileMenu(player) {
    const form = new ActionFormData().title("プロフィール").body("プロフィール関連の機能を選択してください。").button("§0プロフィールを見る").button("§0プロフィールを設定").button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === 2) return showMainMenu(player);
    if (result.selection === 0) return showProfilePlayerList(player);
    if (result.selection === 1) return showProfileSettings(player);
}

async function showProfileSettings(player) {
    const form = new ActionFormData()
        .title("プロフィール設定")
        .body("設定する項目を選択してください。")
        .button("§0プロフィール設定")
        .button("§0表示設定")
        .button("§0その他")
        .button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === 3) return showProfileMenu(player);
    if (result.selection === 0) return showProfilePrivacySettings(player);
    if (result.selection === 1) return showDisplaySettingsMenu(player);
    if (result.selection === 2) return showOtherProfileSettings(player);
}

async function showVisibilitySettings(player,settings,title,backFunction,message = "") {
    const form = new ActionFormData()
        .title(title)
        .body((message ? message + "\n" : "") + "公開・非公開を切り替えられます。初期設定はすべて公開です。");
    for (const setting of settings) {
        form.button((getProfileVisibility(player,setting.key) ? "§a[公開] " : "§c[非公開] ") + setting.label);
    }
    form.button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === settings.length) return backFunction(player);
    if (result.selection < 0 || result.selection >= settings.length) return showVisibilitySettings(player,settings,title,backFunction,message);
    const selected = settings[result.selection];
    const nextValue = !getProfileVisibility(player,selected.key);
    const saved = await setProfileVisibility(player,selected.key,nextValue);
    if (saved.status !== "ok") {
        return showVisibilitySettings(player,settings,title,backFunction,"保存に失敗しました。設定は変更されていません。");
    }
    return showVisibilitySettings(player,settings,title,backFunction,"保存しました。");
}

async function showProfilePrivacySettings(player) {
    return showVisibilitySettings(player,[
        {key:"profile",label:"プロフィール全体"},
        {key:"stats",label:"統計情報"}
    ],"プロフィール設定",showProfileSettings);
}

async function showOtherProfileSettings(player) {
    return showVisibilitySettings(player,[
        {key:"ranking",label:"ランキングへの掲載"},
        {key:"badges",label:"所持バッジ"}
    ],"その他の公開設定",showProfileSettings);
}

async function showDisplaySettingsMenu(player) {
    const form = new ActionFormData()
        .title("表示設定")
        .body("ネームタグとプロフィールに表示する内容を設定できます。")
        .button("§0ランク表示")
        .button("§0バッジ表示")
        .button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === 2) return showProfileSettings(player);
    if (result.selection === 0) return showRankSettings(player);
    if (result.selection === 1) return showBadgeDisplaySettings(player);
}

async function showRankSettings(player,message = "") {
    const state = getRankState(player);
    if (!state) return showDisplaySettingsMenu(player);
    const displayed = getDisplayedRank(player);
    const selected = getSelectedRank(player);
    const currentRankText = state.displayEnabled
        ? (displayed ? formatRankTag(displayed) : "なし")
        : (selected ? "非表示（選択中: " + formatRankTag(selected) + "）" : "非表示");
    const body = [
        "ランク表示: " + (state.displayEnabled ? "ON" : "OFF"),
        "現在の表示ランク: " + currentRankText,
        "",
        message
    ].filter(Boolean).join("\n");
    const form = new ActionFormData()
        .title("ランク表示設定")
        .body(body)
        .button(state.displayEnabled ? "§0ランク表示をOFFにする" : "§0ランク表示をONにする")
        .button("§0表示ランクを選択")
        .button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === 2) return showDisplaySettingsMenu(player);
    if (result.selection === 0) {
        const saved = await setRankDisplayEnabled(player,!state.displayEnabled);
        if (saved.status !== "ok") return showRankSettings(player,"保存に失敗しました。設定は変更されていません。");
        refreshNameTag(player);
        return showRankSettings(player,"保存しました。");
    }
    if (result.selection === 1) return showRankSelection(player);
}

async function showRankSelection(player) {
    const synced = await syncRankState(player);
    if (synced.status !== "ok") {
        const errorForm = new ActionFormData()
            .title("表示ランク選択")
            .body("ランク情報を読み取れませんでした。現在の設定は変更していません。")
            .button("§0戻る");
        await errorForm.show(player);
        return showRankSettings(player);
    }
    const state = getRankState(player);
    if (!state) return showRankSettings(player);
    let canSelectLocked = false;
    try {
        canSelectLocked = player.hasTag(ADMIN_TAG);
    } catch {
    }
    const entries = [];
    const body = ["通常ランク"];
    for (const tag of state.normalOrder) {
        entries.push({tag,locked:false});
    }
    if (canSelectLocked && state.lockedOrder.length > 0) {
        body.push("","強制表示ランク");
        for (const tag of state.lockedOrder) entries.push({tag,locked:true});
    }
    if (entries.length === 0) {
        body.push("","所持しているランクはありません。");
    }
    const form = new ActionFormData().title("表示ランク選択").body(body.join("\n"));
    for (const entry of entries) {
        const selected = entry.locked
            ? state.selectedLocked === entry.tag
            : state.selectedNormal === entry.tag;
        form.button((selected ? "§a[選択中] " : "§0") + formatRankTag(entry.tag));
    }
    form.button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === entries.length) return showRankSettings(player);
    const entry = entries[result.selection];
    if (!entry) return showRankSettings(player);
    const saved = await selectRank(player,entry.tag);
    if (saved.status !== "ok") return showRankSettings(player,"保存に失敗しました。ランクの所持状態を確認してください。");
    refreshNameTag(player);
    return showRankSettings(player,"保存しました。");
}
async function showProfilePlayerList(player) {
    const administrator = isProfileAdministrator(player);
    const targets = world.getAllPlayers().filter(isBadgeStateLoaded);
    const form = new ActionFormData().title("プロフィール").body("閲覧するプレイヤーを選択してください。");
    for (const target of targets) form.button("§0" + target.name);
    form.button("§0戻る");
    const result = await form.show(player);
    if (result.canceled || result.selection === targets.length) return showProfileMenu(player);
    const target = targets[result.selection];
    if (!target) return showProfilePlayerList(player);
    return showPlayerProfile(player,target);
}

async function showPlayerProfile(viewer,target) {
    const administrator = isProfileAdministrator(viewer);
    const isSelf = viewer.id === target.id;
    if (!isSelf && !administrator && !getProfileVisibility(target,"profile")) {
        viewer.sendMessage("§cこのプレイヤーはプロフィールを非公開にしています。");
        return showProfilePlayerList(viewer);
    }
    const lines = ["プレイヤー名: " + target.name,"状態: オンライン"];
    if (administrator || getProfileVisibility(target,"stats")) {
        lines.push("", "統計情報", "ランク: " + (getRankText(target).trim() || "なし"), "プレイ時間: " + Math.floor(getNumberProperty(target,PLAYTIME_PROPERTY)/3600) + "時間", "累計ログイン日数: " + getTotalLoginDays(target) + "日", "連続ログイン: " + getLoginStreak(target) + "日", "移動距離: " + Math.floor(getNumberProperty(target,DISTANCE_PROPERTY)) + "m", "ブロック設置数: " + getNumberProperty(target,PLACE_PROPERTY) + "個", "ブロック破壊数: " + getNumberProperty(target,BROKEN_PROPERTY) + "個");
    } else lines.push("", "統計情報: 非公開");
    if (administrator || getProfileVisibility(target,"ranking")) lines.push("ランキング: 掲載対象");
    else lines.push("ランキング: 非公開");
    if (administrator || getProfileVisibility(target,"badges")) {
        const displayedIds = getDisplayOrder(target);
        const badges = displayedIds.map(id=>BADGES.find(badge=>badge.id === id)).filter(Boolean);
        lines.push("", "ネームタグ表示中のバッジ (" + badges.length + "個)");
        if (badges.length) for (const badge of badges) lines.push(formatBadgeLabel(badge));
        else lines.push("なし");
    } else lines.push("", "所持バッジ: 非公開");
    const form = new ActionFormData().title("プロフィール: " + target.name).body(lines.join("\n")).button("§0戻る");
    await form.show(viewer);
    return showProfilePlayerList(viewer);
}
async function showStatistics(player) {
    const rank = getRankText(player).trim() || "なし";
    const playHours = Math.floor(getNumberProperty(player,PLAYTIME_PROPERTY)/3600);
    const loginDays = getTotalLoginDays(player);
    const streak = getLoginStreak(player);
    const distance = Math.floor(getNumberProperty(player,DISTANCE_PROPERTY));
    const placed = getNumberProperty(player,PLACE_PROPERTY);
    const badges = getOwnedBadges(player).length;
    const bugs = getProgressNumber(player,BUG_REPORT_PROPERTY);
    const ideas = getProgressNumber(player,IDEA_ADOPTION_PROPERTY);
    const reports = getProgressNumber(player,APPROVED_GRIEF_REPORT_PROPERTY);
    const form = new ActionFormData()
        .title("統計")
        .body(applyJapaneseCounterSpacing(player,`現在のランク: ${rank}\n総プレイ時間: ${playHours}時間\n累計ログイン日数: ${loginDays}日\n連続ログイン: ${streak}日\n総移動距離: ${distance}m\n総ブロック設置数: ${placed}個\n総ブロック破壊数: ${getNumberProperty(player,BROKEN_PROPERTY)}個\n獲得バッジ数: ${badges}個\n\nその他\n不具合認証数: ${bugs}件\nバッジ考案採用数: ${ideas}件\n荒らし通報認証数: ${reports}件\n\n§7※計測開始日より前にログインしているプレイヤーの記録を調べることはできません。`))
        .button("§0戻る");
    await form.show(player);
    return showMainMenu(player);
}

async function showMainMenu(player) {
    const isAdmin = player.hasTag(ADMIN_TAG);
    const hasLuminote = player.hasTag("luminote_installed");

    const form = new ActionFormData()
        .title("§dバッジメニュー")
        .body(`所持バッジ: ${getOwnedBadges(player).length}個`)
        .button("§0バッジ")
        .button("§0統計")
        .button("§0ランキング")
        .button("§0プロフィール")
        .button("§0Discord連携");

    let luminoteIndex = -1;
    let adminIndex = -1;

    if (hasLuminote) {
        luminoteIndex = 5;
        form.button("§0Luminote 音楽設定");
    }

    if (isAdmin) {
        adminIndex = hasLuminote ? 6 : 5;
        form.button("§0管理者メニュー");
    }

    const res = await form.show(player);
    if (res.canceled) return;

    if (res.selection === 0) return showBadgeMenu(player);
    if (res.selection === 1) return showStatistics(player);
    if (res.selection === 2) return showRanking(player);
    if (res.selection === 3) return showProfileMenu(player);
    if (res.selection === 4) return showDiscordAuthForm(player);
    if (luminoteIndex >= 0 && res.selection === luminoteIndex) return showLuminoteSettings(player);
    if (adminIndex >= 0 && res.selection === adminIndex) return showAdminMenu(player);
}

async function showBadgeMenu(player) {
    const form = new ActionFormData()
        .title("バッジ")
        .body("バッジ関連の機能を選択してください。")
        .button("§0バッジ一覧")
        .button("§0バッジ図鑑")
        .button("§0戻る");

    const res = await form.show(player);
    if (res.canceled || res.selection === 2) return showMainMenu(player);
    if (res.selection === 0) return showOwnedBadges(player);
    if (res.selection === 1) return showEncyclopedia(player);
}

async function showOwnedBadges(player) {
    const owned = getOwnedBadges(player);

    const form = new ActionFormData()
        .title("所持バッジ一覧")
        .body(`所持数: ${owned.length}個`);

    for (const badge of owned) {
        form.button(formatBadgeLabel(badge));
    }

    form.button("§0戻る");

    const res = await form.show(player);

    if (res.canceled || res.selection === owned.length) {
        return showBadgeMenu(player);
    }
}

async function showBadgeDisplaySettings(player,message = "") {
    const owned = getDisplayableBadges(player);
    const selected = getDisplayOrder(player);

    const form = new ActionFormData()
        .title("バッジ表示設定")
        .body(`${message ? message + "\n" : ""}表示中: ${selected.length}/${MAX_DISPLAY_BADGES}個
選ぶと表示・非表示が切り替わります。`);

    for (const badge of owned) {
        form.button(
            `${selected.includes(badge.id) ? "§a[表示] " : "§7[非表示] "}§r${formatBadgeLabel(badge)}`
        );
    }

    form.button("§0表示順を変更");
    form.button("§0戻る");

    const res = await form.show(player);
    if (res.canceled) return showDisplaySettingsMenu(player);

    if (res.selection < owned.length) {
        const id = owned[res.selection].id;
        let next = [...selected];

        if (next.includes(id)) {
            next = next.filter(x => x !== id);
        } else if (next.length < MAX_DISPLAY_BADGES) {
            next.push(id);
        } else {
            player.sendMessage(
                `§c表示できるバッジは最大${MAX_DISPLAY_BADGES}個です。`
            );
            return showBadgeDisplaySettings(player);
        }

        if (!(await saveDisplayOrder(player,next,true))) {
            return showBadgeDisplaySettings(player,"保存に失敗しました。設定は変更されていません。");
        }
        refreshNameTag(player);
        return showBadgeDisplaySettings(player,"保存しました。");
    }

    if (res.selection === owned.length) {
        return showReorderMenu(player);
    }

    return showDisplaySettingsMenu(player);
}

async function showReorderMenu(player) {
    const order = getDisplayOrder(player);

    const form = new ActionFormData()
        .title("バッジ表示順")
        .body("移動するバッジを選択してください。");

    for (let i = 0; i < order.length; i++) {
        const badge = BADGES.find(b => b.id === order[i]);
        form.button(`§0${i + 1}. ${badge ? formatBadgeLabel(badge) : glyphFor(order[i])}`);
    }

    form.button("§0戻る");

    const res = await form.show(player);

    if (res.canceled || res.selection === order.length) {
        return showBadgeDisplaySettings(player);
    }

    const index = res.selection;
    const badge = BADGES.find(b => b.id === order[index]);

    const move = new ActionFormData()
        .title("表示位置の変更")
        .body(badge?.name ?? order[index])
        .button("§0上へ")
        .button("§0下へ")
        .button("§0戻る");

    const moveRes = await move.show(player);

    if (moveRes.canceled || moveRes.selection === 2) {
        return showReorderMenu(player);
    }

    const target = moveRes.selection === 0 ? index - 1 : index + 1;

    if (target >= 0 && target < order.length) {
        const next = [...order];
        [next[index], next[target]] = [next[target], next[index]];

        if (!(await saveDisplayOrder(player,next,true))) {
            return showBadgeDisplaySettings(player,"保存に失敗しました。表示順は変更されていません。");
        }
        refreshNameTag(player);
        return showBadgeDisplaySettings(player,"保存しました。");
    }

    return showReorderMenu(player);
}

async function showEncyclopedia(player) {
    const ownedIds = new Set(
        getOwnedBadges(player).map(b => b.id)
    );

    const visible = BADGES.filter(
        b => ownedIds.has(b.id) || !b.hidden
    );

    const form = new ActionFormData()
        .title("バッジ図鑑")
        .body("未所持の通常バッジの条件を確認できます。隠しバッジは獲得後に表示されます。");

    for (const badge of visible) {
        form.button(
            `§0${ownedIds.has(badge.id) ? "[獲得済み] " : "[未獲得] "}§r${formatBadgeName(badge)}`
        );
    }

    form.button("§0戻る");

    const res = await form.show(player);

    if (res.canceled || res.selection === visible.length) {
        return showBadgeMenu(player);
    }

    const badge = visible[res.selection];
    const earnedAt = getBadgeEarnedAt(player,badge.id);
    const earnedAtText = typeof earnedAt === "number"
        ? `\n§7獲得日時: ${new Date(earnedAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})}`
        : "";

    const detail = new ActionFormData()
        .title(badge.name)
        .body(
            applyJapaneseCounterSpacing(player,`${ownedIds.has(badge.id) ? "§a獲得済み" : "§7未獲得"}
§7レア度: ${getBadgeRarity(badge).name ?? badge.rarity}
§7条件: ${badge.condition}${earnedAtText}`)
        )
        .button("§0戻る");

    await detail.show(player);
    return showEncyclopedia(player);
}

async function showAdminMenu(player) {
    const form = new ActionFormData()
        .title("管理者メニュー")
        .body("管理者向け機能を選択してください。")
        .button("§0プレイヤー情報")
        .button("§0バグ報告承認数を追加")
        .button("§0バッジ考案採用数を管理")
        .button("§0荒らし通報認証数を管理")
        .button("§0Discord連携を解除")
        .button("§0戻る");

    const res = await form.show(player);
    if (res.canceled) return;
    if (res.selection === 0) return showAdminPlayerInfo(player);
    if (res.selection === 1) return showBugReportPlayerList(player);
    if (res.selection === 2) return showManualCountPlayerList(player,"idea");
    if (res.selection === 3) return showManualCountPlayerList(player,"report");
    if (res.selection === 4) return showDiscordUnlinkPlayerList(player);
    return showMainMenu(player);
}

async function showDiscordUnlinkPlayerList(admin) {
    const players = world.getAllPlayers().filter(isBadgeStateLoaded);

    const form = new ActionFormData()
        .title("Discord連携解除対象")
        .body("連携を解除するプレイヤーを選択してください。");

    for (const target of players) {
        const linkedUser = getLinkedDiscordUsername(target);
        const statusText = linkedUser ? ` (§a${linkedUser}§0)` : " (§7未連携§0)";
        form.button(`§0${target.name}${statusText}`);
    }

    form.button("§0戻る");

    const res = await form.show(admin);

    if (res.canceled || res.selection === players.length) {
        return showAdminMenu(admin);
    }

    const target = players[res.selection];
    if (!target) return showAdminMenu(admin);

    const removed = await unlinkDiscord(target,{ notifyPlayer: true });
    if (removed) {
        admin.sendMessage(`§a${target.name} のDiscord連携を解除しました。`);
    } else {
        admin.sendMessage(`§7${target.name} は現在Discord連携されていません。`);
    }

    return showAdminMenu(admin);
}

async function showManualCountPlayerList(admin,kind) {
    const players = world.getAllPlayers().filter(isBadgeStateLoaded);
    const title = kind === "idea" ? "バッジ考案採用数" : "荒らし通報認証数";
    const form = new ActionFormData().title(title).body("管理するプレイヤーを選択してください。");
    for (const target of players) form.button(`§0${target.name} (${getProgressNumber(target,kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY)})`);
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === players.length) return showAdminMenu(admin);
    const target = players[res.selection];
    if (!target) return showAdminMenu(admin);
    return showCountManagementMenu(admin,target,kind);
}

async function showCountManagementMenu(admin,target,kind) {
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    const title = kind === "idea" ? "バッジ考案採用数" : "荒らし通報認証数";
    const count = getProgressNumber(target,property);
    const form = new ActionFormData().title(title).body(`${target.name}\n現在の数値: ${count}`).button("§0数値を増減する").button("§0修正履歴を見る").button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === 2) return showAdminMenu(admin);
    if (res.selection === 0) return showCountAdjustmentForm(admin,target,kind);
    return showCountAdjustmentHistory(admin,target,kind);
}

async function showCountAdjustmentForm(admin,target,kind) {
    const title = kind === "idea" ? "バッジ考案採用数の修正" : "荒らし通報認証数の修正";
    const form = new ModalFormData().title(title).textField("増減値（例: 5 / -3）","1").textField("修正理由","理由を入力");
    const res = await form.show(admin);
    if (res.canceled) return showCountManagementMenu(admin,target,kind);
    const rawDelta = String(res.formValues?.[0] ?? "").trim();
    const reason = String(res.formValues?.[1] ?? "").trim();
    if (!/^[+-]?\d+$/.test(rawDelta) || Number(rawDelta) === 0 || !reason) {
        admin.sendMessage("§c増減値は0以外の整数、修正理由は必須です。");
        return showCountManagementMenu(admin,target,kind);
    }
    const delta = Number(rawDelta);
    const adjustment = await applyCountAdjustment(admin,target,kind,delta,reason);
    if (adjustment.status !== "ok") {
        admin.sendMessage(adjustment.reason === "progress_number_out_of_range"
            ? "§c数値が0未満になるため修正できません。"
            : "§c数値を保存できませんでした。設定は変更されていません。");
        return showCountManagementMenu(admin,target,kind);
    }
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    admin.sendMessage(`§a${target.name} の数値を ${getProgressNumber(target,property)} に変更しました。`);
    target.sendMessage(`§e実績数が管理者によって修正されました。現在の数値: ${getProgressNumber(target,property)}`);
    return showCountManagementMenu(admin,target,kind);
}

async function showCountAdjustmentHistory(admin,target,kind) {
    const history = getBadgeManagementHistory(target).filter(entry => entry && (entry.kind === kind || (entry.type === "badge_revoked" && ((kind === "idea" && String(entry.badgeId).startsWith("idea-")) || (kind === "report" && String(entry.badgeId).startsWith("grief-"))))));
    const lines = history.slice(-10).reverse().map(entry => {
        const date = new Date(Number(entry.at) || 0).toISOString().replace("T"," ").slice(0,19);
        if (entry.type === "count_adjustment") return `${date}\n${entry.before} ${entry.delta >= 0 ? "+" : ""}${entry.delta} = ${entry.after}\n理由: ${entry.reason}\n管理者: ${entry.admin}`;
        return `${date}\n${entry.badgeId} を解除\n理由: ${entry.reason}\n管理者: ${entry.admin}`;
    });
    const body = lines.length ? lines.join("\n\n") : "修正履歴はありません。";
    const form = new ActionFormData().title("実績修正履歴").body(body).button("§0戻る");
    await form.show(admin);
    return showCountManagementMenu(admin,target,kind);
}

async function showBugReportPlayerList(admin) {
    const players = world.getAllPlayers().filter(isBadgeStateLoaded);

    const form = new ActionFormData()
        .title("承認対象プレイヤー")
        .body("承認数を追加するプレイヤーを選択してください。");

    for (const target of players) {
        form.button(`§0${target.name}`);
    }

    form.button("§0戻る");

    const res = await form.show(admin);

    if (res.canceled || res.selection === players.length) {
        return showAdminMenu(admin);
    }

    const target = players[res.selection];
    if (!target) return showAdminMenu(admin);

    const updated = await updateBugReportCount(target);
    if (updated.status !== "ok") {
        admin.sendMessage("§c承認数を保存できませんでした。");
        return showAdminMenu(admin);
    }

    admin.sendMessage(
        applyJapaneseCounterSpacing(admin,`§a${target.name} のバグ報告承認数を1件追加しました。`)
    );

    target.sendMessage("§aバグ報告が承認されました！");

    return showAdminMenu(admin);
}

system.run(() => {
    for (const player of world.getAllPlayers()) {
        initializePlayer(player,false).catch(error => {
            console.warn(`[Badge] player initialization failed for ${player.name}: ${error}`);
        });
    }
});

world.afterEvents.playerSpawn.subscribe(event => {
    if (!event.initialSpawn) return;
    system.run(() => {
        initializePlayer(event.player,true).catch(error => {
            console.warn(`[Badge] player initialization failed for ${event.player.name}: ${error}`);
        });
    });
});

world.beforeEvents.playerLeave.subscribe(event => {
    const player = event.player;
    const state = playtimeStates.get(player.id);
    if (state && state.pendingSeconds > 0) flushPlaytimeState(player,state,true);
});

world.afterEvents.playerLeave.subscribe(event => {
    const playtimeState = playtimeStates.get(event.playerId);
    if (playtimeState && playtimeState.pendingSeconds === 0) playtimeStates.delete(event.playerId);
    previousLocations.delete(event.playerId);
    conditionReadWarnings.delete(event.playerId);
    for (const key of [PLAYTIME_PROPERTY,DISTANCE_PROPERTY,PLACE_PROPERTY,BROKEN_PROPERTY,BLOCK_CATEGORY_PROPERTY]) statisticWarnings.delete(event.playerId + ":" + key);
    rankSyncWarnings.delete(event.playerId);
    unloadBadgeState(event.playerId);
    unloadProfileState(event.playerId);
    unloadIntegrationState(event.playerId);
    unloadProgressState(event.playerId);
    unloadStatsState(event.playerId);
    unloadViolationState(event.playerId);
    violationWarnings.delete(event.playerId);
    pendingLoginDayPlayers.delete(event.playerId);
    loginDayWarnings.delete(event.playerId);
    loginDayRetryAt.delete(event.playerId);
});

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        if (!isBadgeStateLoaded(player)) continue;
        syncRankState(player).then(result => {
            if (result.status === "ok") rankSyncWarnings.delete(player.id);
            else if (!rankSyncWarnings.has(player.id)) {
                console.warn(`[Badge] rank tag sync failed for ${player.name}: ${result.reason}`);
                rankSyncWarnings.add(player.id);
            }
        }).catch(error => {
            if (!rankSyncWarnings.has(player.id)) {
                console.warn(`[Badge] rank tag sync failed for ${player.name}: ${error}`);
                rankSyncWarnings.add(player.id);
            }
        });
    }
},100);

world.afterEvents.itemUse.subscribe(event => {
    const player = event.source;

    if (!player || player.typeId !== "minecraft:player") return;
    if (!isBadgeStateLoaded(player)) return;
    if (!player.isSneaking) return;

    if (event.itemStack.typeId === SERVER_ADMIN_MENU_ITEM_ID) {
        if (!isServerAdmin(player)) return;
        system.run(() => {
            showViolationAdminMenu(player).catch(error => {
                console.warn(`[Badge] violation menu error: ${error}`);
                player.sendMessage("§c違反点数メニューを開けませんでした。");
            });
        });
        return;
    }

    if (event.itemStack.typeId !== MENU_ITEM_ID) return;
    system.run(() => {
        showMainMenu(player).catch(error => {
            console.warn(`[Badge] menu error: ${error}`);
            player.sendMessage("§cバッジメニューを開けませんでした。");
        });
    });
});

world.afterEvents.playerPlaceBlock.subscribe(event => {
    updatePlacedBlocks(event.player,event.block?.typeId);
    const typeId = event.block?.typeId;
    if (typeId === "minecraft:carved_pumpkin" || typeId === "minecraft:pumpkin") {
        const player = event.player;
        system.runTimeout(() => {
            try {
                const nearby = player.dimension.getEntities({
                    type: "minecraft:snow_golem",
                    location: event.block.location,
                    maxDistance: 4
                });
                if (nearby.length > 0) registerSnowGolemSummon(player).catch(error => console.warn(`[Badge] snowman progress error: ${error}`));
            } catch (error) {
                console.warn(`[Badge] snow golem check failed: ${error}`);
            }
        }, 1);
    }
});

world.afterEvents.playerBreakBlock.subscribe(event => {
    const player = event.player;
    const brokenType = event.brokenBlockPermutation?.type?.id ?? event.block?.typeId ?? "minecraft:unknown";
    updateBrokenBlocks(player,brokenType);
});

world.afterEvents.itemCompleteUse.subscribe(event => {
    const player = event.source;

    if (!player || player.typeId !== "minecraft:player") return;

    registerBread(player,event.itemStack).catch(error => console.warn(`[Badge] bread progress error: ${error}`));
    registerChristmasBread(player,event.itemStack).catch(error => console.warn(`[Badge] Christmas bread progress error: ${error}`));
    registerUnhealthyBread(player,event.itemStack).catch(error => console.warn(`[Badge] unhealthy bread progress error: ${error}`));
});

let lastObservedJstDate = getJSTDate();
let jstDayProcessing = false;

system.runInterval(async() => {
    const today = getJSTDate();
    const dayChanged = today !== lastObservedJstDate;
    if ((!dayChanged && pendingLoginDayPlayers.size === 0) || jstDayProcessing) return;
    jstDayProcessing = true;
    let allSucceeded = true;
    try {
        for (const player of world.getAllPlayers()) {
            if (!isBadgeStateLoaded(player)) continue;
            if (!dayChanged && !pendingLoginDayPlayers.has(player.id)) continue;
            if (Date.now() < (loginDayRetryAt.get(player.id) ?? 0)) {
                allSucceeded = false;
                continue;
            }
            try {
                const updated = await updateLoginStreak(player);
                if (updated.status !== "ok" && updated.reason !== "invalid_login_state") allSucceeded = false;
                if (dayChanged) checkAllBadgeConditions(player);
            } catch (error) {
                allSucceeded = false;
                pendingLoginDayPlayers.set(player.id,player);
                console.warn(`[Badge] JST day-change check failed for ${player.name}: ${error}`);
            }
        }
        if (dayChanged && allSucceeded) lastObservedJstDate = today;
    } finally {
        jstDayProcessing = false;
    }
},20);

system.runInterval(() => {
    updateMovementDistance();
}, 1);

system.runInterval(() => {
    saveMovementDistances();
}, 20);

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        try {
            updatePlaytime(player);
            if (!isBadgeStateLoaded(player)) continue;
            checkViolationDecay(player).catch(error => console.warn(`[Badge] violation decay error for ${player.name}: ${error}`));
            checkChristmasLogin(player);
            checkAllBadgeConditions(player);
            checkSantaEquipment(player);
            checkPlayerHeadBadge(player);
            syncOperatorBadge(player).catch(error => {
                console.warn(`[Badge] operator badge sync failed for ${player.name}: ${error}`);
            });
            refreshNameTag(player);
        } catch (error) {
            console.warn(`[Badge] periodic update failed: ${error}`);
        }
    }
}, 20);

console.warn(`[Badge] ${VERSION} loaded`);