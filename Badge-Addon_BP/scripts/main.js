import {
    world,
    system,
    PlayerPermissionLevel,
    EquipmentSlot
} from "@minecraft/server";

import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

import {
    BETA_PLAYER_IDS,
    OLD_BADGE_PREFIX,
    BADGE_PREFIX,
    ADMIN_TAG,
    MENU_ITEM_ID,
    MAX_DISPLAY_BADGES,
    CURRENT_OP_BADGE_ID,
    FORMER_OP_BADGE_ID,
    DISCORD_AUTH_SECRET,
    DISCORD_AUTH_STEP_MINUTES,
    DISCORD_AUTH_CODE_LENGTH,
    DISCORD_LINKED_PROPERTY,
    DISCORD_USERNAME_PROPERTY,
    BADGE_ICONS,
    NORMAL_BADGE_SOUND,
    HIDDEN_BADGE_SOUND
} from "./config.js";

import { BADGES } from "./badges.js";

const VERSION = "v1.4.15";


const MIGRATION_PROPERTY = "badge:migration_v1";
const DISPLAY_PROPERTY = "badge:display_order_v1";
const WAS_OPERATOR_PROPERTY = "badge:was_operator_v1";

const PLAYTIME_PROPERTY = "badge:playtime_seconds";
const LOGIN_STREAK_PROPERTY = "badge:login_streak";
const LAST_LOGIN_PROPERTY = "badge:last_login_date";
const DISTANCE_PROPERTY = "badge:move_distance";
const PLACE_PROPERTY = "badge:placed_blocks";
const BREAD_PROPERTY = "badge:bread_collection";
const BUG_REPORT_PROPERTY = "badge:approved_bug_reports";

const STAMP_COUNT = 10;
const SECRET_COMMAND_COUNT = 5;
const BREAD_TARGET_COUNT = 100;
const BREAD_MAX_ID = 250;
const XMAS_BREAD_COUNT = 10;
const XMAS_BREAD_PROPERTY = "badge:xmas_bread_collection";
const XMAS_SNOWMAN_PROPERTY = "badge:xmas_snowman_count";
const XMAS_START = "2026-12-01";
const XMAS_END = "2026-12-25";

const BADGE_TIERS = [
    ["play-1", "play-2", "play-3", "play-4", "play-5", "play-6", "play-7"],
    ["days-1", "days-2", "days-3", "days-4", "days-5", "days-6"],
    ["place-1", "place-2", "place-3", "place-4", "place-5", "place-6"],
    ["move-1", "move-2", "move-4", "move-3"],
    ["xmas-visitor", "xmas-blessing"],
    ["stamp-1", "stamp-2", "stamp-3", "stamp-4"],
    ["secret-cmd-1", "secret-cmd-2", "secret-cmd-3", "secret-cmd-4", "secret-cmd-5", "secret-cmd-master"],
    ["bug-1", "bug-2", "bug-3"],
    ["collect-1", "collect-2", "collect-3"]
];

const tagFor = id => `${BADGE_PREFIX}${id}`;
const ownsBadge = (player, id) => player.hasTag(tagFor(id));
const getOwnedBadges = player => BADGES.filter(b => ownsBadge(player, b.id));

const glyphFor = id =>
    BADGE_ICONS[id] === undefined
        ? ""
        : String.fromCodePoint(BADGE_ICONS[id]);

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
    const linked = player.getDynamicProperty(DISCORD_LINKED_PROPERTY) === true;
    const savedUser = player.getDynamicProperty(DISCORD_USERNAME_PROPERTY);
    if (linked && typeof savedUser === "string" && savedUser.length > 0) {
        return savedUser;
    }
    if (ownsBadge(player, "discord")) {
        return typeof savedUser === "string" && savedUser.length > 0 ? savedUser : "連携済み";
    }
    return null;
}

function unlinkDiscord(player, { notifyPlayer = true } = {}) {
    const hadBadge = ownsBadge(player, "discord");
    const hadLinked = player.getDynamicProperty(DISCORD_LINKED_PROPERTY) === true;
    const hadUsername = typeof player.getDynamicProperty(DISCORD_USERNAME_PROPERTY) === "string"
        && player.getDynamicProperty(DISCORD_USERNAME_PROPERTY).length > 0;

    if (!hadBadge && !hadLinked && !hadUsername) {
        return false;
    }

    if (hadBadge) {
        player.removeTag(tagFor("discord"));
    }

    player.setDynamicProperty(DISCORD_LINKED_PROPERTY, false);
    player.setDynamicProperty(DISCORD_USERNAME_PROPERTY, "");

    const currentOrder = getDisplayOrder(player).filter(id => id !== "discord");
    saveDisplayOrder(player, currentOrder);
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

function getStringArrayProperty(player, property) {
    const raw = player.getDynamicProperty(property);
    if (typeof raw !== "string") return [];

    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function setStringArrayProperty(player, property, array) {
    player.setDynamicProperty(
        property,
        JSON.stringify([...new Set(array)])
    );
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
    const raw = player.getDynamicProperty(DISPLAY_PROPERTY);

    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);

            if (Array.isArray(parsed)) {
                const normalized = normalizeDisplayOrder(player, parsed);

                if (JSON.stringify(parsed) !== JSON.stringify(normalized)) {
                    player.setDynamicProperty(
                        DISPLAY_PROPERTY,
                        JSON.stringify(normalized)
                    );
                }

                return normalized;
            }
        } catch {}
    }

    return getDisplayableBadges(player)
        .map(b => b.id)
        .slice(0, MAX_DISPLAY_BADGES);
}

function saveDisplayOrder(player, ids) {
    const normalized = normalizeDisplayOrder(player, ids);

    player.setDynamicProperty(
        DISPLAY_PROPERTY,
        JSON.stringify(normalized)
    );
}

function getRankText(player) {
    const rankTag = player.getTags().find(tag =>
        tag.startsWith("rank_")
    );

    if (rankTag) {
        const value = rankTag.substring(5);

        const colorMatch = value.match(/^§([0-9a-fk-or])_(.+)$/i);

        if (colorMatch) {
            return ` §${colorMatch[1]}[${colorMatch[2]}]§r`;
        }

        return ` §b[${value}]§r`;
    }

    const rank = player.getDynamicProperty("badge:rank_display");

    const normalRank = typeof rank === "string" && rank.length
        ? ` §b[${rank}]§r`
        : "";
    return normalRank;
}

function refreshNameTag(player) {
    try {
        const isOp = ownsBadge(player, CURRENT_OP_BADGE_ID);
        const opIcon = isOp ? `${glyphFor(CURRENT_OP_BADGE_ID)} ` : "";

        const firstLine =
            `${opIcon}${player.name}${getRankText(player)}`;

        const order = getDisplayOrder(player);
        const secondLine = order.map(glyphFor).join(" ");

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

function awardBadge(player, id, notify = true) {
    if (!BADGES.some(b => b.id === id)) return false;
    if (ownsBadge(player, id)) return false;

    player.addTag(tagFor(id));

    if (notify) {
        const badge = BADGES.find(b => b.id === id);

        player.sendMessage(
            `§aバッジを獲得しました! §r${glyphFor(id)} §f${badge.name}`
        );

        playBadgeSound(player, id);
    }

    const currentOrder = getDisplayOrder(player);
    const normalized = normalizeDisplayOrder(player, currentOrder);

    player.setDynamicProperty(
        DISPLAY_PROPERTY,
        JSON.stringify(normalized)
    );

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

function migrateOldBadgeTags(player) {
    if (player.getDynamicProperty(MIGRATION_PROPERTY) === true) return;

    const oldTags = player.getTags().filter(tag =>
        tag.startsWith(OLD_BADGE_PREFIX) && tag !== ADMIN_TAG
    );

    if (oldTags.length > 0) {
        awardBadge(player, "beta", true);
    }

    for (const tag of oldTags) {
        player.removeTag(tag);
    }

    player.setDynamicProperty(MIGRATION_PROPERTY, true);
}

function syncOperatorBadge(player) {
    try {
        const isOperator =
            player.playerPermissionLevel === PlayerPermissionLevel.Operator;

        const wasOperator =
            player.getDynamicProperty(WAS_OPERATOR_PROPERTY) === true;

        if (isOperator) {
            if (ownsBadge(player, FORMER_OP_BADGE_ID)) {
                player.removeTag(tagFor(FORMER_OP_BADGE_ID));
            }

            awardBadge(player, CURRENT_OP_BADGE_ID, true);
            player.setDynamicProperty(WAS_OPERATOR_PROPERTY, true);

        } else if (wasOperator) {
            if (ownsBadge(player, CURRENT_OP_BADGE_ID)) {
                player.removeTag(tagFor(CURRENT_OP_BADGE_ID));
            }

            awardBadge(player, FORMER_OP_BADGE_ID, true);
            player.setDynamicProperty(WAS_OPERATOR_PROPERTY, false);
        }
    } catch (error) {
        console.warn(`[Badge] OP check failed for ${player.name}: ${error}`);
    }
}

function updatePlaytime(player) {
    const seconds =
        getNumberProperty(player, PLAYTIME_PROPERTY) + 1;

    player.setDynamicProperty(PLAYTIME_PROPERTY, seconds);

    if (seconds >= 5 * 60 * 60) awardBadge(player, "play-1");
    if (seconds >= 10 * 60 * 60) awardBadge(player, "play-2");
    if (seconds >= 30 * 60 * 60) awardBadge(player, "play-3");
    if (seconds >= 50 * 60 * 60) awardBadge(player, "play-4");
    if (seconds >= 100 * 60 * 60) awardBadge(player, "play-5");
    if (seconds >= 300 * 60 * 60) awardBadge(player, "play-6");
    if (seconds >= 500 * 60 * 60) awardBadge(player, "play-7");
}

function updateLoginStreak(player) {
    const today = getJSTDate();
    const lastDate = player.getDynamicProperty(LAST_LOGIN_PROPERTY);

    let streak = getNumberProperty(player, LOGIN_STREAK_PROPERTY);

    if (lastDate === today) return;

    if (lastDate === getPreviousDate(today)) {
        streak++;
    } else {
        streak = 1;
    }

    player.setDynamicProperty(LOGIN_STREAK_PROPERTY, streak);
    player.setDynamicProperty(LAST_LOGIN_PROPERTY, today);

    if (streak >= 3) awardBadge(player, "days-1");
    if (streak >= 5) awardBadge(player, "days-2");
    if (streak >= 7) awardBadge(player, "days-3");
    if (streak >= 10) awardBadge(player, "days-4");
    if (streak >= 30) awardBadge(player, "days-5");
    if (streak >= 60) awardBadge(player, "days-6");
}

const previousLocations = new Map();
const pendingDistances = new Map();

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
        if (pending <= 0) continue;

        const total =
            getNumberProperty(player, DISTANCE_PROPERTY) + pending;

        player.setDynamicProperty(DISTANCE_PROPERTY, total);
        pendingDistances.set(player.id, 0);

        if (total >= 1000) awardBadge(player, "move-1");
        if (total >= 10000) awardBadge(player, "move-2");
        if (total >= 1000000) awardBadge(player, "move-3");
        if (total >= 100000) awardBadge(player, "move-4");
    }
}

function updatePlacedBlocks(player) {
    const total =
        getNumberProperty(player, PLACE_PROPERTY) + 1;

    player.setDynamicProperty(PLACE_PROPERTY, total);

    if (total >= 1) awardBadge(player, "place-1");
    if (total >= 100) awardBadge(player, "place-2");
    if (total >= 1000) awardBadge(player, "place-3");
    if (total >= 10000) awardBadge(player, "place-4");
    if (total >= 100000) awardBadge(player, "place-5");
    if (total >= 1000000) awardBadge(player, "place-6");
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

function registerChristmasBread(player, itemStack) {
    if (!itemStack || !/^xmas:xmas_(0[1-9]|10)$/.test(itemStack.typeId)) return;
    if (!isXmasPeriod()) return;
    const breads = getStringArrayProperty(player, XMAS_BREAD_PROPERTY);
    if (!breads.includes(itemStack.typeId)) breads.push(itemStack.typeId);
    setStringArrayProperty(player, XMAS_BREAD_PROPERTY, breads);
    if (breads.length >= XMAS_BREAD_COUNT) awardBadge(player, "xmas-bread");
}

const santaDebugLastState = new Map();

function getEquipment(player, slot) {
    try {
        const equippable = player.getComponent("minecraft:equippable");
        return equippable?.getEquipment(slot);
    } catch (error) {
        return undefined;
    }
}

function inspectSantaLeather(item, expectedType) {
    if (!item) {
        return { typeId: null, dyeable: false, rgb: null, ok: false, reason: "装備なし" };
    }
    if (item.typeId !== expectedType) {
        return { typeId: item.typeId, dyeable: false, rgb: null, ok: false, reason: "アイテムID不一致" };
    }
    try {
        const dyeable = item.getComponent("minecraft:dyeable");
        const color = dyeable?.color;
        const rgb = color
            ? { red: color.red, green: color.green, blue: color.blue }
            : null;
        const ok = !!color &&
            color.red === 176 &&
            color.green === 46 &&
            color.blue === 38;
        return {
            typeId: item.typeId,
            dyeable: !!dyeable,
            rgb,
            ok,
            reason: !dyeable ? "dyeableコンポーネントなし"
                : !color ? "染色カラーを取得できない"
                : !ok ? "RGB不一致（期待値 176,46,38）"
                : "OK"
        };
    } catch (error) {
        return {
            typeId: item.typeId,
            dyeable: "取得エラー",
            rgb: null,
            ok: false,
            reason: String(error)
        };
    }
}

function inspectSantaBoots(item) {
    const typeId = item?.typeId ?? null;
    return {
        typeId,
        ok: typeId === "minecraft:netherite_boots",
        reason: !item ? "装備なし"
            : typeId !== "minecraft:netherite_boots" ? "アイテムID不一致"
            : "OK"
    };
}

function checkSantaEquipment(player) {
    const date = getJSTDate();
    const inPeriod = isXmasPeriod(date);
    const head = getEquipment(player, EquipmentSlot.Head);
    const chest = getEquipment(player, EquipmentSlot.Chest);
    const legs = getEquipment(player, EquipmentSlot.Legs);
    const feet = getEquipment(player, EquipmentSlot.Feet);

    const result = {
        date,
        period: inPeriod,
        head: inspectSantaLeather(head, "minecraft:leather_helmet"),
        chest: inspectSantaLeather(chest, "minecraft:leather_chestplate"),
        legs: inspectSantaLeather(legs, "minecraft:leather_leggings"),
        feet: inspectSantaBoots(feet)
    };
    result.allMatch = result.period &&
        result.head.ok &&
        result.chest.ok &&
        result.legs.ok &&
        result.feet.ok;

    const signature = JSON.stringify(result);
    const playerKey = player.id ?? player.name;
    if (santaDebugLastState.get(playerKey) !== signature) {
        santaDebugLastState.set(playerKey, signature);
        console.warn(
            `[Badge][Santa Debug] player=${player.name} result=${JSON.stringify(result)}`
        );
    }

    if (!result.allMatch) return;

    try {
        const alreadyOwned = ownsBadge(player, "xmas-santa");
        const awarded = awardBadge(player, "xmas-santa");
        console.warn(
            `[Badge][Santa Debug] player=${player.name} awardBadge=${awarded} alreadyOwned=${alreadyOwned}`
        );
    } catch (error) {
        console.warn(
            `[Badge][Santa Debug] player=${player.name} awardBadge ERROR: ${error}`
        );
    }
}

function registerSnowGolemSummon(player) {
    if (!isXmasPeriod()) return;
    const count = getNumberProperty(player, XMAS_SNOWMAN_PROPERTY) + 1;
    player.setDynamicProperty(XMAS_SNOWMAN_PROPERTY, count);
    if (count >= 5) awardBadge(player, "xmas-snowman");
}

function registerBread(player, itemStack) {
    if (!itemStack) return;

    const match = /^neta:pan_(\d{3})$/.exec(itemStack.typeId);
    if (!match) return;

    const number = Number(match[1]);
    if (number < 1 || number > BREAD_MAX_ID) return;

    const breads = getStringArrayProperty(player, BREAD_PROPERTY);

    if (breads.includes(itemStack.typeId)) return;

    breads.push(itemStack.typeId);

    setStringArrayProperty(player, BREAD_PROPERTY, breads);

    if (breads.length >= BREAD_TARGET_COUNT) {
        awardBadge(player, "bread-master");
    }
}

function updateBugReportCount(player) {
    const count =
        getNumberProperty(player, BUG_REPORT_PROPERTY) + 1;

    player.setDynamicProperty(BUG_REPORT_PROPERTY, count);

    if (count >= 1) awardBadge(player, "bug-1");
    if (count >= 3) awardBadge(player, "bug-2");
    if (count >= 5) awardBadge(player, "bug-3");
}

function checkCollectionBadges(player) {
    const count = getOwnedBadges(player).filter(b =>
        !b.id.startsWith("collect-")
    ).length;

    if (count >= 10) awardBadge(player, "collect-1");
    if (count >= 20) awardBadge(player, "collect-2");
    if (count >= 30) awardBadge(player, "collect-3");
}

function checkAllBadgeConditions(player) {
    checkStampBadges(player);
    checkChristmasPresent(player);
    checkChristmasStar(player);
    checkSecretCommandBadges(player);
    checkCollectionBadges(player);
}

function initializePlayer(player, isJoining = false) {
    migrateOldBadgeTags(player);

    if (BETA_PLAYER_IDS.includes(player.id)) {
        awardBadge(player, "beta", true);
    }

    syncOperatorBadge(player);

    if (isJoining) {
        updateLoginStreak(player);
        checkChristmasLogin(player);

        player.sendMessage(
            "§d[バッジ] §fコンパスをシフトしながら使用すると、バッジメニューを開けます。"
        );
    }

    if (typeof player.getDynamicProperty(DISPLAY_PROPERTY) !== "string") {
        const defaults = getDisplayableBadges(player)
            .map(b => b.id)
            .slice(0, MAX_DISPLAY_BADGES);

        saveDisplayOrder(player, defaults);
    } else {
        const current = getStringArrayProperty(player, DISPLAY_PROPERTY);
        saveDisplayOrder(player, current);
    }

    refreshNameTag(player);
    checkAllBadgeConditions(player);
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
            unlinkDiscord(player, { notifyPlayer: true });
            return showMainMenu(player);
        }
        return showMainMenu(player);
    } else {
        if (res.selection === 0) {
            unlinkDiscord(player, { notifyPlayer: true });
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

    player.setDynamicProperty(DISCORD_LINKED_PROPERTY, true);
    player.setDynamicProperty(DISCORD_USERNAME_PROPERTY, verifiedUsername);
    awardBadge(player, "discord", true);
    await showIssuedDiscordVerifyCodeForm(player, verifiedUsername);
}


const LUMINOTE_INSTALLED_TAG = "luminote_installed";
const LUMINOTE_DISABLED_TAG = "luminote_music_off";
const LUMINOTE_VOLUME_TAG_PREFIX = "luminote_volume_";
const DEFAULT_LUMINOTE_VOLUME = 50;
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

function getLuminoteVolume(player) {
    try {
        const tag = player.getTags().find(value =>
            value.startsWith(LUMINOTE_VOLUME_TAG_PREFIX)
        );
        if (!tag) return DEFAULT_LUMINOTE_VOLUME;
        const value = Number(tag.slice(LUMINOTE_VOLUME_TAG_PREFIX.length));
        if (!Number.isFinite(value)) return DEFAULT_LUMINOTE_VOLUME;
        return Math.max(0, Math.min(100, Math.round(value / 10) * 10));
    } catch {
        return DEFAULT_LUMINOTE_VOLUME;
    }
}

function setLuminoteVolume(player, value) {
    const volume = Math.max(0, Math.min(100, Math.round(Number(value) / 10) * 10));
    for (const tag of player.getTags()) {
        if (tag.startsWith(LUMINOTE_VOLUME_TAG_PREFIX)) {
            player.removeTag(tag);
        }
    }
    player.addTag(`${LUMINOTE_VOLUME_TAG_PREFIX}${volume}`);
    return volume;
}

async function showLuminoteVolumeSettings(player) {
    const form = new ModalFormData()
        .title("Luminote 音量設定")
        .slider("音量（0～100%）\n変更は次の曲から反映されます。", 0, 100, { valueStep: 10, defaultValue: getLuminoteVolume(player) });

    const res = await form.show(player);
    if (res.canceled) return showLuminoteSettings(player);

    try {
        const volume = setLuminoteVolume(player, res.formValues?.[0] ?? DEFAULT_LUMINOTE_VOLUME);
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
    const disabled = player.hasTag(LUMINOTE_DISABLED_TAG);
    const volume = getLuminoteVolume(player);
    const form = new ActionFormData()
        .title("Luminote 音楽設定")
        .body(
            `現在の設定：${disabled ? "§cOFF" : "§aON"}\n音量：${volume}%\n\n` +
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
        if (disabled) {
            player.removeTag(LUMINOTE_DISABLED_TAG);
            player.sendMessage("§a[Luminote] 音楽をONにしました。次の曲から再生されます。");
        } else {
            player.addTag(LUMINOTE_DISABLED_TAG);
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

async function showMainMenu(player) {
    const isAdmin = player.hasTag(ADMIN_TAG);
    const isDiscordLinked = Boolean(getLinkedDiscordUsername(player) || ownsBadge(player, "discord"));

    const form = new ActionFormData()
        .title("§dバッジメニュー")
        .body(`所持バッジ: ${getOwnedBadges(player).length}個`)
        .button("§0バッジ一覧")
        .button("§0表示設定")
        .button("§0バッジ図鑑")
        .button(isDiscordLinked ? "§0Discord連携" : "§0Discord連携");

    const hasLuminoteInstalled = hasLuminote(player);
    if (hasLuminoteInstalled) form.button("§0Luminote 音楽設定");

    if (isAdmin) form.button("§0管理者メニュー");

    const res = await form.show(player);
    if (res.canceled) return;

    if (res.selection === 0) return showOwnedBadges(player);
    if (res.selection === 1) return showDisplaySettings(player);
    if (res.selection === 2) return showEncyclopedia(player);
    if (res.selection === 3) return showDiscordAuthForm(player);
    if (hasLuminoteInstalled && res.selection === 4) return showLuminoteSettings(player);
    if (isAdmin && res.selection === (hasLuminoteInstalled ? 5 : 4)) return showAdminMenu(player);
}


async function showOwnedBadges(player) {
    const owned = getOwnedBadges(player);

    const form = new ActionFormData()
        .title("所持バッジ一覧")
        .body(`所持数: ${owned.length}個`);

    for (const badge of owned) {
        form.button(`§0${glyphFor(badge.id)} ${badge.name}`);
    }

    form.button("§0戻る");

    const res = await form.show(player);

    if (res.canceled || res.selection === owned.length) {
        return showMainMenu(player);
    }
}

async function showDisplaySettings(player) {
    const owned = getDisplayableBadges(player);
    const selected = getDisplayOrder(player);

    const form = new ActionFormData()
        .title("バッジ表示設定")
        .body(`表示中: ${selected.length}/${MAX_DISPLAY_BADGES}個
選ぶと表示・非表示が切り替わります。`);

    for (const badge of owned) {
        form.button(
            `${selected.includes(badge.id) ? "§a[表示] " : "§7[非表示] "}${glyphFor(badge.id)} §0${badge.name}`
        );
    }

    form.button("§0表示順を変更");
    form.button("§0戻る");

    const res = await form.show(player);
    if (res.canceled) return;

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
            return showDisplaySettings(player);
        }

        saveDisplayOrder(player, next);
        refreshNameTag(player);

        return showDisplaySettings(player);
    }

    if (res.selection === owned.length) {
        return showReorderMenu(player);
    }

    return showMainMenu(player);
}

async function showReorderMenu(player) {
    const order = getDisplayOrder(player);

    const form = new ActionFormData()
        .title("バッジ表示順")
        .body("移動するバッジを選択してください。");

    for (let i = 0; i < order.length; i++) {
        const badge = BADGES.find(b => b.id === order[i]);
        form.button(`§0${i + 1}. ${glyphFor(order[i])} ${badge?.name ?? order[i]}`);
    }

    form.button("§0戻る");

    const res = await form.show(player);

    if (res.canceled || res.selection === order.length) {
        return showDisplaySettings(player);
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

        saveDisplayOrder(player, next);
        refreshNameTag(player);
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
            `§0${ownedIds.has(badge.id) ? "[獲得済み] " : "[未獲得] "}${badge.name}`
        );
    }

    form.button("§0戻る");

    const res = await form.show(player);

    if (res.canceled || res.selection === visible.length) {
        return showMainMenu(player);
    }

    const badge = visible[res.selection];

    const detail = new ActionFormData()
        .title(badge.name)
        .body(
            `${ownedIds.has(badge.id) ? "§a獲得済み" : "§7未獲得"}
§7条件: ${badge.condition}`
        )
        .button("§0戻る");

    await detail.show(player);
    return showEncyclopedia(player);
}

async function showAdminMenu(player) {
    const form = new ActionFormData()
        .title("管理者メニュー")
        .body("管理者向け機能を選択してください。")
        .button("§0バグ報告承認数を追加")
        .button("§0Discord連携を解除")
        .button("§0戻る");

    const res = await form.show(player);
    if (res.canceled) return;

    if (res.selection === 0) {
        return showBugReportPlayerList(player);
    }
    if (res.selection === 1) {
        return showDiscordUnlinkPlayerList(player);
    }
    return showMainMenu(player);
}

async function showDiscordUnlinkPlayerList(admin) {
    const players = world.getAllPlayers();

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

    const removed = unlinkDiscord(target, { notifyPlayer: true });
    if (removed) {
        admin.sendMessage(`§a${target.name} のDiscord連携を解除しました。`);
    } else {
        admin.sendMessage(`§7${target.name} は現在Discord連携されていません。`);
    }

    return showAdminMenu(admin);
}

async function showBugReportPlayerList(admin) {
    const players = world.getAllPlayers();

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

    updateBugReportCount(target);

    admin.sendMessage(
        `§a${target.name} のバグ報告承認数を1件追加しました。`
    );

    target.sendMessage("§aバグ報告が承認されました！");

    return showAdminMenu(admin);
}

system.run(() => {
    for (const player of world.getAllPlayers()) {
        initializePlayer(player, false);
    }
});

world.afterEvents.playerSpawn.subscribe(event => {
    if (!event.initialSpawn) return;

    system.run(() => {
        initializePlayer(event.player, true);
    });
});

world.afterEvents.itemUse.subscribe(event => {
    const player = event.source;

    if (!player || player.typeId !== "minecraft:player") return;
    if (event.itemStack.typeId !== MENU_ITEM_ID) return;
    if (!player.isSneaking) return;

    system.run(() => {
        showMainMenu(player).catch(error => {
            console.warn(`[Badge] menu error: ${error}`);
            player.sendMessage("§cバッジメニューを開けませんでした。");
        });
    });
});

world.afterEvents.playerPlaceBlock.subscribe(event => {
    updatePlacedBlocks(event.player);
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
                if (nearby.length > 0) registerSnowGolemSummon(player);
            } catch (error) {
                console.warn(`[Badge] snow golem check failed: ${error}`);
            }
        }, 1);
    }
});

world.afterEvents.itemCompleteUse.subscribe(event => {
    const player = event.source;

    if (!player || player.typeId !== "minecraft:player") return;

    registerBread(player, event.itemStack);
    registerChristmasBread(player, event.itemStack);
});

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
            checkAllBadgeConditions(player);
            checkSantaEquipment(player);
            syncOperatorBadge(player);
            refreshNameTag(player);
        } catch (error) {
            console.warn(`[Badge] periodic update failed: ${error}`);
        }
    }
}, 20);

console.warn(`[Badge] ${VERSION} loaded`);