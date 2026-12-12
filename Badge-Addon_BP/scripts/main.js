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
    SERVER_ADMIN_TAG,
    MENU_ITEM_ID,
    SERVER_ADMIN_MENU_ITEM_ID,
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

const VERSION = "v4.0.0-beta.3";


const MIGRATION_PROPERTY = "badge:migration_v2_internal";
const MIGRATION_BACKUP_PROPERTY = "badge:migration_backup_v2";
const OWNED_BADGES_PROPERTY = "badge:owned_badges_v2";
const DISPLAY_PROPERTY = "badge:display_order_v1";
const PROFILE_PUBLIC_PROPERTY = "badge:profile_public_v1";
const STATS_PUBLIC_PROPERTY = "badge:stats_public_v1";
const FIRST_JOIN_PROPERTY = "badge:first_join_v1";
const PLAYER_SNAPSHOT_META_PREFIX = "badge:player_snapshot_meta:";
const PLAYER_SNAPSHOT_CHUNK_PREFIX = "badge:player_snapshot_chunk:";
const PLAYER_REGISTRY_PREFIX = "badge:player_registry:";
const MANUAL_BACKUP_INDEX_PROPERTY = "badge:manual_backup_index_v1";
const MANUAL_BACKUP_PREFIX = "badge:manual_backup_v1:";
const PENDING_RESTORE_PREFIX = "badge:pending_restore_v1:";
const SYSTEM_LOG_PREFIX = "badge:system_log_entry_";
const SYSTEM_LOG_NEXT_PROPERTY = "badge:system_log_next_v1";
const SYSTEM_LOG_COUNT_PROPERTY = "badge:system_log_count_v1";
const SYSTEM_LOG_LIMIT = 500;
const MAINTENANCE_PROPERTY = "badge:maintenance_mode_v1";
const SNAPSHOT_CHUNK_BYTES = 30000;
const MAX_MANUAL_BACKUPS = 5;
const WAS_OPERATOR_PROPERTY = "badge:was_operator_v1";

const PLAYTIME_PROPERTY = "badge:playtime_seconds";
const LOGIN_STREAK_PROPERTY = "badge:login_streak";
const LAST_LOGIN_PROPERTY = "badge:last_login_date";
const DISTANCE_PROPERTY = "badge:move_distance";
const PLACE_PROPERTY = "badge:placed_blocks";
const BREAD_PROPERTY = "badge:bread_collection";
const BUG_REPORT_PROPERTY = "badge:approved_bug_reports";
const LOGIN_DAYS_PROPERTY = "badge:total_login_days";
const BROKEN_PROPERTY = "badge:broken_blocks";
const BLOCK_CATEGORY_PROPERTY = "badge:block_category_counts";
const IDEA_ADOPTION_PROPERTY = "badge:idea_adoptions";
const APPROVED_GRIEF_REPORT_PROPERTY = "badge:approved_grief_reports";
const UNHEALTHY_BREAD_PROPERTY = "badge:unhealthy_bread_collection_v1";
const BADGE_EARNED_AT_PROPERTY = "badge:earned_at_v1";
const BADGE_MANAGEMENT_HISTORY_PROPERTY = "badge:management_history_v1";
const VIOLATION_POINTS_PROPERTY = "server:violation_points";
const VIOLATION_LAST_ADD_PROPERTY = "server:violation_last_add";
const VIOLATION_DECAY_PERIODS_PROPERTY = "server:violation_decay_periods";
const VIOLATION_DECAY_CHECK_PROPERTY = "server:violation_decay_check_day";
const VIOLATION_RECORD_COUNT_PROPERTY = "server:violation_record_count";
const VIOLATION_RECORD_PREFIX = "server:violation_record_";
const VIOLATION_DECAY_MS = 180 * 24 * 60 * 60 * 1000;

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

const tagFor = id => `${BADGE_PREFIX}${id}`;
const ownedBadgeCache = new Map();

function getOwnedBadgeIds(player) {
    const cached = ownedBadgeCache.get(player.id);
    if (cached) return [...cached];
    const ids = [...new Set(getStringArrayProperty(player, OWNED_BADGES_PROPERTY).filter(id => typeof id === "string" && BADGES.some(badge => badge.id === id)))];
    ownedBadgeCache.set(player.id, new Set(ids));
    return ids;
}

function saveOwnedBadgeIds(player, ids) {
    const validIds = [...new Set(ids.filter(id => typeof id === "string" && BADGES.some(badge => badge.id === id)))];
    const serialized = JSON.stringify(validIds);
    player.setDynamicProperty(OWNED_BADGES_PROPERTY, serialized);
    const verified = player.getDynamicProperty(OWNED_BADGES_PROPERTY) === serialized;
    if (verified) ownedBadgeCache.set(player.id, new Set(validIds));
    return verified;
}

const ownsBadge = (player, id) => getOwnedBadgeIds(player).includes(id);
const getOwnedBadges = player => {
    const ownedIds = new Set(getOwnedBadgeIds(player));
    return BADGES.filter(badge => ownedIds.has(badge.id));
};

const glyphFor = id =>
    BADGE_ICONS[id] === undefined
        ? ""
        : String.fromCodePoint(BADGE_ICONS[id]);

let snapshotSequence = 0;

function bytesToHex(bytes) {
    return Array.from(bytes,byte => byte.toString(16).padStart(2,"0")).join("");
}

function splitUtf8String(value,maxBytes) {
    const chunks = [];
    let current = "";
    let currentBytes = 0;
    for (const character of value) {
        const size = toUtf8Bytes(character).length;
        if (currentBytes + size > maxBytes && current.length > 0) {
            chunks.push(current);
            current = "";
            currentBytes = 0;
        }
        current += character;
        currentBytes += size;
    }
    if (current.length > 0 || chunks.length === 0) chunks.push(current);
    return chunks;
}

function isManagedPlayerTag(tag) {
    return tag.startsWith("rank_")
        || /^stamp_\d+$/.test(tag)
        || /^secret_cmd_\d+$/.test(tag)
        || tag.startsWith("cevent_")
        || tag.startsWith(LUMINOTE_VOLUME_TAG_PREFIX)
        || tag === LUMINOTE_DISABLED_TAG;
}

function registerPlayerRecord(player) {
    const firstJoin = player.getDynamicProperty(FIRST_JOIN_PROPERTY);
    const record = {
        playerId:player.id,
        playerName:player.name,
        firstJoin:typeof firstJoin === "number" ? firstJoin : Date.now(),
        lastSeen:Date.now()
    };
    world.setDynamicProperty(`${PLAYER_REGISTRY_PREFIX}${player.id}`,JSON.stringify(record));
}

function getPlayerRegistry() {
    const records = [];
    for (const id of world.getDynamicPropertyIds()) {
        if (!id.startsWith(PLAYER_REGISTRY_PREFIX)) continue;
        const raw = world.getDynamicProperty(id);
        if (typeof raw !== "string") continue;
        try {
            const record = JSON.parse(raw);
            if (typeof record.playerId === "string" && typeof record.playerName === "string") records.push(record);
        } catch {}
    }
    return records;
}

function capturePlayerSnapshot(player) {
    const properties = {};
    for (const propertyId of player.getDynamicPropertyIds()) {
        const value = player.getDynamicProperty(propertyId);
        if (value !== undefined) properties[propertyId] = value;
    }
    return {
        version:1,
        playerId:player.id,
        playerName:player.name,
        capturedAt:Date.now(),
        rankTags:player.getTags().filter(tag => tag.startsWith("rank_")),
        managedTags:player.getTags().filter(tag => isManagedPlayerTag(tag)),
        properties
    };
}

function savePlayerSnapshot(snapshot) {
    const serialized = JSON.stringify(snapshot);
    const chunks = splitUtf8String(serialized,SNAPSHOT_CHUNK_BYTES);
    if (chunks.length > 1000) {
        console.warn(`[Badge] player snapshot exceeds the supported chunk count: ${snapshot.playerName}`);
        return false;
    }
    const metaId = `${PLAYER_SNAPSHOT_META_PREFIX}${snapshot.playerId}`;
    const previousRaw = world.getDynamicProperty(metaId);
    let previousMeta = null;
    if (typeof previousRaw === "string") {
        try {
            previousMeta = JSON.parse(previousRaw);
        } catch {}
    }
    const generation = `${Date.now().toString(36)}_${(++snapshotSequence).toString(36)}`;
    const chunkIds = chunks.map((chunk,index) => `${PLAYER_SNAPSHOT_CHUNK_PREFIX}${snapshot.playerId}:${generation}:${index}`);
    const checksum = bytesToHex(sha256Bytes(toUtf8Bytes(serialized)));
    const writtenIds = [];
    let metadataText;

    try {
        for (let index = 0; index < chunks.length; index++) {
            world.setDynamicProperty(chunkIds[index],chunks[index]);
            if (world.getDynamicProperty(chunkIds[index]) !== chunks[index]) throw new Error("スナップショット断片の保存検証に失敗しました。");
            writtenIds.push(chunkIds[index]);
        }

        const metadata = {
            version:1,
            playerId:snapshot.playerId,
            playerName:snapshot.playerName,
            generation,
            chunkCount:chunks.length,
            checksum,
            capturedAt:snapshot.capturedAt,
            firstJoin:typeof snapshot.properties[FIRST_JOIN_PROPERTY] === "number" ? snapshot.properties[FIRST_JOIN_PROPERTY] : snapshot.capturedAt
        };
        metadataText = JSON.stringify(metadata);
        world.setDynamicProperty(metaId,metadataText);
        if (world.getDynamicProperty(metaId) !== metadataText) throw new Error("スナップショット管理情報の保存検証に失敗しました。");
    } catch (error) {
        try {
            if (world.getDynamicProperty(metaId) === metadataText) {
                world.setDynamicProperty(metaId,typeof previousRaw === "string" ? previousRaw : undefined);
            }
        } catch {}
        for (const id of writtenIds) {
            try {
                world.setDynamicProperty(id,undefined);
            } catch {}
        }
        console.warn(`[Badge] player snapshot save failed for ${snapshot.playerName}: ${error}`);
        return false;
    }

    if (previousMeta?.generation && Number.isInteger(previousMeta.chunkCount)) {
        for (let index = 0; index < previousMeta.chunkCount; index++) {
            try {
                world.setDynamicProperty(`${PLAYER_SNAPSHOT_CHUNK_PREFIX}${snapshot.playerId}:${previousMeta.generation}:${index}`,undefined);
            } catch (error) {
                console.warn(`[Badge] old snapshot cleanup failed: ${error}`);
            }
        }
    }
    return true;
}

function readPlayerSnapshot(playerId) {
    const rawMeta = world.getDynamicProperty(`${PLAYER_SNAPSHOT_META_PREFIX}${playerId}`);
    if (typeof rawMeta !== "string") return undefined;
    let metadata;
    try {
        metadata = JSON.parse(rawMeta);
    } catch {
        return undefined;
    }
    if (metadata.version !== 1 || metadata.playerId !== playerId || typeof metadata.generation !== "string" || typeof metadata.checksum !== "string" || !/^[0-9a-f]{64}$/.test(metadata.checksum) || !Number.isInteger(metadata.chunkCount) || metadata.chunkCount < 1 || metadata.chunkCount > 1000) return undefined;

    let serialized = "";
    for (let index = 0; index < metadata.chunkCount; index++) {
        const chunk = world.getDynamicProperty(`${PLAYER_SNAPSHOT_CHUNK_PREFIX}${playerId}:${metadata.generation}:${index}`);
        if (typeof chunk !== "string") return undefined;
        serialized += chunk;
    }
    if (bytesToHex(sha256Bytes(toUtf8Bytes(serialized))) !== metadata.checksum) return undefined;
    try {
        const snapshot = JSON.parse(serialized);
        if (snapshot.version !== 1 || snapshot.playerId !== playerId || !snapshot.properties || typeof snapshot.properties !== "object") return undefined;
        return snapshot;
    } catch {
        return undefined;
    }
}

function getPlayerSnapshotMetadata() {
    const results = [];
    for (const id of world.getDynamicPropertyIds()) {
        if (!id.startsWith(PLAYER_SNAPSHOT_META_PREFIX)) continue;
        const raw = world.getDynamicProperty(id);
        if (typeof raw !== "string") continue;
        try {
            const metadata = JSON.parse(raw);
            if (metadata.version === 1 && typeof metadata.playerId === "string" && typeof metadata.playerName === "string") results.push(metadata);
        } catch {}
    }
    return results;
}

function getManualBackupIndex() {
    const raw = world.getDynamicProperty(MANUAL_BACKUP_INDEX_PROPERTY);
    if (typeof raw !== "string") return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter(entry => entry && typeof entry.id === "string" && typeof entry.createdAt === "number") : [];
    } catch {
        return [];
    }
}

function deleteManualBackup(backupId) {
    for (const id of world.getDynamicPropertyIds()) {
        if (id.startsWith(PENDING_RESTORE_PREFIX) && world.getDynamicProperty(id) === backupId) return false;
    }
    const prefix = `${MANUAL_BACKUP_PREFIX}${backupId}:`;
    for (const id of world.getDynamicPropertyIds()) {
        if (id.startsWith(prefix)) world.setDynamicProperty(id,undefined);
    }
    return true;
}

function saveManualBackupPlayer(backupId,snapshot,writtenIds) {
    const serialized = JSON.stringify(snapshot);
    const chunks = splitUtf8String(serialized,SNAPSHOT_CHUNK_BYTES);
    if (chunks.length > 1000) return false;
    const prefix = `${MANUAL_BACKUP_PREFIX}${backupId}:player:${snapshot.playerId}:`;
    const checksum = bytesToHex(sha256Bytes(toUtf8Bytes(serialized)));
    const localIds = [];
    try {
        for (let index = 0; index < chunks.length; index++) {
            const id = `${prefix}${index}`;
            world.setDynamicProperty(id,chunks[index]);
            localIds.push(id);
            if (world.getDynamicProperty(id) !== chunks[index]) throw new Error("バックアップ断片の検証に失敗しました。");
        }
        const metaId = `${prefix}meta`;
        const metadata = JSON.stringify({version:1,playerId:snapshot.playerId,chunkCount:chunks.length,checksum});
        world.setDynamicProperty(metaId,metadata);
        localIds.push(metaId);
        if (world.getDynamicProperty(metaId) !== metadata) throw new Error("バックアップ管理情報の検証に失敗しました。");
        writtenIds.push(...localIds);
        return true;
    } catch (error) {
        for (const id of localIds) {
            try {
                world.setDynamicProperty(id,undefined);
            } catch {}
        }
        console.warn(`[Badge] player backup write failed for ${snapshot.playerName}: ${error}`);
        return false;
    }
}

function readManualBackupPlayer(backupId,playerId) {
    const prefix = `${MANUAL_BACKUP_PREFIX}${backupId}:player:${playerId}:`;
    const rawMeta = world.getDynamicProperty(`${prefix}meta`);
    if (typeof rawMeta !== "string") return undefined;
    let metadata;
    try {
        metadata = JSON.parse(rawMeta);
    } catch {
        return undefined;
    }
    if (metadata.version !== 1 || metadata.playerId !== playerId || typeof metadata.checksum !== "string" || !/^[0-9a-f]{64}$/.test(metadata.checksum) || !Number.isInteger(metadata.chunkCount) || metadata.chunkCount < 1 || metadata.chunkCount > 1000) return undefined;
    let serialized = "";
    for (let index = 0; index < metadata.chunkCount; index++) {
        const chunk = world.getDynamicProperty(`${prefix}${index}`);
        if (typeof chunk !== "string") return undefined;
        serialized += chunk;
    }
    if (bytesToHex(sha256Bytes(toUtf8Bytes(serialized))) !== metadata.checksum) return undefined;
    try {
        const snapshot = JSON.parse(serialized);
        if (snapshot.version !== 1 || snapshot.playerId !== playerId || !snapshot.properties || typeof snapshot.properties !== "object") return undefined;
        return snapshot;
    } catch {
        return undefined;
    }
}

function createManualBackup(admin) {
    if (!admin.hasTag(ADMIN_TAG) && !isServerAdmin(admin)) return {success:false,reason:"permission"};
    const backupId = `${Date.now().toString(36)}_${(++snapshotSequence).toString(36)}`;
    const writtenIds = [];
    const onlinePlayers = new Map(world.getAllPlayers().map(player => [player.id,player]));
    const registry = getPlayerRegistry();
    const previousIndexRaw = world.getDynamicProperty(MANUAL_BACKUP_INDEX_PROPERTY);
    let indexText;
    let included = 0;
    let skipped = 0;
    const playerIds = [];

    try {
        for (const record of registry) {
            const onlinePlayer = onlinePlayers.get(record.playerId);
            let snapshot;
            if (onlinePlayer) {
                snapshot = capturePlayerSnapshot(onlinePlayer);
                if (!savePlayerSnapshot(snapshot)) {
                    skipped++;
                    continue;
                }
            } else {
                snapshot = readPlayerSnapshot(record.playerId);
            }
            if (!snapshot || !saveManualBackupPlayer(backupId,snapshot,writtenIds)) {
                skipped++;
                continue;
            }
            included++;
            playerIds.push(record.playerId);
        }

        const playersText = JSON.stringify(playerIds);
        if (toUtf8Bytes(playersText).length > SNAPSHOT_CHUNK_BYTES) throw new Error("バックアップ対象一覧が上限を超えました。");
        const playersId = `${MANUAL_BACKUP_PREFIX}${backupId}:players`;
        world.setDynamicProperty(playersId,playersText);
        writtenIds.push(playersId);
        if (world.getDynamicProperty(playersId) !== playersText) throw new Error("対象プレイヤー一覧の保存検証に失敗しました。");

        const metadata = {
            version:1,
            id:backupId,
            createdAt:Date.now(),
            createdBy:admin.name,
            playerCount:included,
            skippedCount:skipped
        };
        const metaId = `${MANUAL_BACKUP_PREFIX}${backupId}:meta`;
        const metadataText = JSON.stringify(metadata);
        world.setDynamicProperty(metaId,metadataText);
        writtenIds.push(metaId);
        if (world.getDynamicProperty(metaId) !== metadataText) throw new Error("バックアップ管理情報の保存検証に失敗しました。");

        const index = [...getManualBackupIndex(),metadata];
        const retained = index.slice(-MAX_MANUAL_BACKUPS);
        indexText = JSON.stringify(retained);
        world.setDynamicProperty(MANUAL_BACKUP_INDEX_PROPERTY,indexText);
        if (world.getDynamicProperty(MANUAL_BACKUP_INDEX_PROPERTY) !== indexText) throw new Error("バックアップ一覧の保存検証に失敗しました。");

        for (const old of index.slice(0,Math.max(0,index.length - MAX_MANUAL_BACKUPS))) {
            if (old.id !== backupId) {
                try {
                    deleteManualBackup(old.id);
                } catch (cleanupError) {
                    console.warn(`[Badge] old backup cleanup failed: ${cleanupError}`);
                }
            }
        }
        appendSystemLog("backup_created",`バックアップ ${backupId} を作成。対象 ${included}人 / スキップ ${skipped}人`,admin.name);
        return {success:true,backupId,playerCount:included,skippedCount:skipped};
    } catch (error) {
        try {
            if (typeof indexText === "string" && world.getDynamicProperty(MANUAL_BACKUP_INDEX_PROPERTY) === indexText) {
                world.setDynamicProperty(MANUAL_BACKUP_INDEX_PROPERTY,typeof previousIndexRaw === "string" ? previousIndexRaw : undefined);
            }
        } catch {}
        for (const id of writtenIds) {
            try {
                world.setDynamicProperty(id,undefined);
            } catch {}
        }
        console.warn(`[Badge] manual backup failed: ${error}`);
        return {success:false,reason:String(error)};
    }
}

function applyPlayerSnapshotData(player,snapshot) {
    const properties = snapshot.properties ?? {};
    for (const id of player.getDynamicPropertyIds()) {
        if (!Object.prototype.hasOwnProperty.call(properties,id)) player.setDynamicProperty(id,undefined);
    }
    for (const [id,value] of Object.entries(properties)) {
        player.setDynamicProperty(id,value);
    }

    const desiredTags = new Set(Array.isArray(snapshot.managedTags) ? snapshot.managedTags.filter(isManagedPlayerTag) : []);
    for (const tag of player.getTags()) {
        if (isManagedPlayerTag(tag) && !desiredTags.has(tag)) player.removeTag(tag);
    }
    for (const tag of desiredTags) {
        if (!player.hasTag(tag)) player.addTag(tag);
    }

    for (const [id,value] of Object.entries(properties)) {
        if (JSON.stringify(player.getDynamicProperty(id)) !== JSON.stringify(value)) return false;
    }
    for (const id of player.getDynamicPropertyIds()) {
        if (!Object.prototype.hasOwnProperty.call(properties,id)) return false;
    }
    const currentTags = player.getTags().filter(isManagedPlayerTag).sort();
    const expectedTags = [...desiredTags].sort();
    return JSON.stringify(currentTags) === JSON.stringify(expectedTags);
}

function restorePlayerSnapshot(player,snapshot) {
    const rollback = capturePlayerSnapshot(player);
    if (!savePlayerSnapshot(rollback)) return false;
    try {
        if (!applyPlayerSnapshotData(player,snapshot)) throw new Error("復元後の検証に失敗しました。");
        ownedBadgeCache.delete(player.id);
        syncRankTags(player);
        refreshNameTag(player);
        if (!savePlayerSnapshot(capturePlayerSnapshot(player))) throw new Error("復元後スナップショットの保存に失敗しました。");
        return true;
    } catch (error) {
        try {
            if (!applyPlayerSnapshotData(player,rollback)) throw new Error("ロールバック検証に失敗しました。");
            ownedBadgeCache.delete(player.id);
            syncRankTags(player);
            refreshNameTag(player);
            savePlayerSnapshot(rollback);
        } catch (rollbackError) {
            console.warn(`[Badge] restore rollback failed for ${player.name}: ${rollbackError}`);
        }
        console.warn(`[Badge] player restore failed for ${player.name}: ${error}`);
        return false;
    }
}

function restoreManualBackup(admin,backupId) {
    if (!admin.hasTag(ADMIN_TAG)) return {success:false,reason:"permission",restored:0,queued:0,failed:0};
    const rawMeta = world.getDynamicProperty(`${MANUAL_BACKUP_PREFIX}${backupId}:meta`);
    if (typeof rawMeta !== "string") return {success:false,reason:"missing",restored:0,queued:0,failed:0};
    let backupMetadata;
    try {
        backupMetadata = JSON.parse(rawMeta);
        if (backupMetadata.version !== 1 || backupMetadata.id !== backupId) return {success:false,reason:"invalid",restored:0,queued:0,failed:0};
    } catch {
        return {success:false,reason:"invalid",restored:0,queued:0,failed:0};
    }

    const rawPlayers = world.getDynamicProperty(`${MANUAL_BACKUP_PREFIX}${backupId}:players`);
    if (typeof rawPlayers !== "string") return {success:false,reason:"missing",restored:0,queued:0,failed:0};
    let playerIds;
    try {
        playerIds = JSON.parse(rawPlayers);
    } catch {
        return {success:false,reason:"invalid",restored:0,queued:0,failed:0};
    }
    if (!Array.isArray(playerIds) || playerIds.some(id => typeof id !== "string") || new Set(playerIds).size !== playerIds.length || backupMetadata.playerCount !== playerIds.length) {
        return {success:false,reason:"invalid",restored:0,queued:0,failed:0};
    }

    const snapshots = [];
    for (const playerId of playerIds) {
        const snapshot = readManualBackupPlayer(backupId,playerId);
        if (!snapshot) return {success:false,reason:"corrupt",restored:0,queued:0,failed:playerIds.length};
        snapshots.push({playerId,snapshot});
    }

    const onlinePlayers = new Map(world.getAllPlayers().map(player => [player.id,player]));
    const onlinePlans = snapshots.filter(entry => onlinePlayers.has(entry.playerId));
    const offlinePlans = snapshots.filter(entry => !onlinePlayers.has(entry.playerId));
    const rollbackSnapshots = new Map();

    for (const plan of onlinePlans) {
        const player = onlinePlayers.get(plan.playerId);
        let rollback;
        try {
            rollback = capturePlayerSnapshot(player);
        } catch (error) {
            return {success:false,reason:"preprotect",restored:0,queued:0,failed:1};
        }
        if (!savePlayerSnapshot(rollback)) {
            return {success:false,reason:"preprotect",restored:0,queued:0,failed:1};
        }
        rollbackSnapshots.set(plan.playerId,rollback);
    }

    const restoredIds = [];
    const queuedIds = [];
    const rollbackRestoredPlayers = () => {
        let rollbackFailed = 0;
        for (const playerId of restoredIds) {
            const player = onlinePlayers.get(playerId);
            const rollback = rollbackSnapshots.get(playerId);
            if (!player || !rollback) {
                rollbackFailed++;
                continue;
            }
            try {
                if (!applyPlayerSnapshotData(player,rollback)) throw new Error("ロールバック検証に失敗しました。");
                ownedBadgeCache.delete(player.id);
                syncRankTags(player);
                refreshNameTag(player);
                if (!savePlayerSnapshot(capturePlayerSnapshot(player))) throw new Error("ロールバック後スナップショットの保存に失敗しました。");
            } catch (error) {
                rollbackFailed++;
                console.warn(`[Badge] global restore rollback failed for ${player.name}: ${error}`);
            }
        }
        for (const playerId of queuedIds) {
            try {
                world.setDynamicProperty(`${PENDING_RESTORE_PREFIX}${playerId}`,undefined);
            } catch {}
        }
        return rollbackFailed;
    };

    for (const plan of onlinePlans) {
        const player = onlinePlayers.get(plan.playerId);
        let restoredSuccessfully = false;
        try {
            restoredSuccessfully = restorePlayerSnapshot(player,plan.snapshot);
        } catch (error) {
            console.warn(`[Badge] online restore failed for ${plan.playerId}: ${error}`);
        }
        if (!restoredSuccessfully) {
            const rollbackFailed = rollbackRestoredPlayers();
            appendSystemLog("backup_restore_failed",`バックアップ ${backupId} の復元に失敗。ロールバック失敗 ${rollbackFailed}人`,admin.name);
            return {success:false,reason:"restore",restored:0,queued:0,failed:1 + rollbackFailed};
        }
        restoredIds.push(plan.playerId);
    }

    for (const plan of offlinePlans) {
        const key = `${PENDING_RESTORE_PREFIX}${plan.playerId}`;
        try {
            world.setDynamicProperty(key,backupId);
            queuedIds.push(plan.playerId);
            if (world.getDynamicProperty(key) !== backupId) throw new Error("復元予約の検証に失敗しました。");
        } catch {
            const rollbackFailed = rollbackRestoredPlayers();
            appendSystemLog("backup_restore_failed",`バックアップ ${backupId} の復元予約に失敗。ロールバック失敗 ${rollbackFailed}人`,admin.name);
            return {success:false,reason:"queue",restored:0,queued:0,failed:1 + rollbackFailed};
        }
    }

    appendSystemLog("backup_restored",`バックアップ ${backupId} を復元。オンライン ${restoredIds.length}人 / 次回参加時 ${queuedIds.length}人 / 失敗 0人`,admin.name);
    return {success:true,restored:restoredIds.length,queued:queuedIds.length,failed:0};
}

function applyPendingRestore(player) {
    const key = `${PENDING_RESTORE_PREFIX}${player.id}`;
    const backupId = world.getDynamicProperty(key);
    if (typeof backupId !== "string") return false;
    const snapshot = readManualBackupPlayer(backupId,player.id);
    if (!snapshot) {
        player.sendMessage("§c予約されたデータ復元を読み取れませんでした。管理者に連絡してください。");
        return false;
    }
    if (!restorePlayerSnapshot(player,snapshot)) {
        player.sendMessage("§cデータ復元に失敗しました。元データへの復旧を試みました。");
        return false;
    }
    world.setDynamicProperty(key,undefined);
    player.sendMessage("§a管理者によるデータ復元が完了しました。");
    if (!getManualBackupIndex().some(entry => entry.id === backupId)) deleteManualBackup(backupId);
    return true;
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
        saveOwnedBadgeIds(player, getOwnedBadgeIds(player).filter(id => id !== "discord"));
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

function isMaintenanceMode() {
    return world.getDynamicProperty(MAINTENANCE_PROPERTY) === true;
}

function setMaintenanceMode(enabled,admin) {
    world.setDynamicProperty(MAINTENANCE_PROPERTY,enabled === true);
    const verified = world.getDynamicProperty(MAINTENANCE_PROPERTY) === (enabled === true);
    if (verified) appendSystemLog("maintenance",enabled ? "メンテナンスモードを有効化" : "メンテナンスモードを解除",admin?.name ?? "システム");
    return verified;
}

function appendSystemLog(type,message,actor = "システム") {
    const previousNext = world.getDynamicProperty(SYSTEM_LOG_NEXT_PROPERTY);
    const previousCount = world.getDynamicProperty(SYSTEM_LOG_COUNT_PROPERTY);
    try {
        const nextIndex = Math.max(0,Math.min(SYSTEM_LOG_LIMIT - 1,Math.floor(Number(previousNext) || 0)));
        const count = Math.max(0,Math.min(SYSTEM_LOG_LIMIT,Math.floor(Number(previousCount) || 0)));
        const now = Date.now();
        const timestamp = new Date(now + 9 * 60 * 60 * 1000).toISOString().replace("T"," ").slice(0,19);
        const entry = {at:now,timestamp,type:String(type).slice(0,64),actor:String(actor).slice(0,100),message:String(message).slice(0,500)};
        const key = `${SYSTEM_LOG_PREFIX}${nextIndex}`;
        const serialized = JSON.stringify(entry);
        world.setDynamicProperty(key,serialized);
        if (world.getDynamicProperty(key) !== serialized) throw new Error("ログ本文の保存検証に失敗しました。");
        world.setDynamicProperty(SYSTEM_LOG_NEXT_PROPERTY,(nextIndex + 1) % SYSTEM_LOG_LIMIT);
        world.setDynamicProperty(SYSTEM_LOG_COUNT_PROPERTY,Math.min(count + 1,SYSTEM_LOG_LIMIT));
        if (world.getDynamicProperty(SYSTEM_LOG_NEXT_PROPERTY) !== (nextIndex + 1) % SYSTEM_LOG_LIMIT) throw new Error("ログ位置の保存検証に失敗しました。");
        if (world.getDynamicProperty(SYSTEM_LOG_COUNT_PROPERTY) !== Math.min(count + 1,SYSTEM_LOG_LIMIT)) throw new Error("ログ件数の保存検証に失敗しました。");
        return true;
    } catch (error) {
        try {
            world.setDynamicProperty(SYSTEM_LOG_NEXT_PROPERTY,previousNext);
            world.setDynamicProperty(SYSTEM_LOG_COUNT_PROPERTY,previousCount);
        } catch {}
        console.warn(`[Badge] system log write failed: ${error}`);
        return false;
    }
}

function getSystemLogs() {
    const count = Math.max(0,Math.min(SYSTEM_LOG_LIMIT,Math.floor(Number(world.getDynamicProperty(SYSTEM_LOG_COUNT_PROPERTY)) || 0)));
    const nextIndex = Math.max(0,Math.min(SYSTEM_LOG_LIMIT - 1,Math.floor(Number(world.getDynamicProperty(SYSTEM_LOG_NEXT_PROPERTY)) || 0)));
    const start = count >= SYSTEM_LOG_LIMIT ? nextIndex : 0;
    const entries = [];
    for (let offset = 0; offset < count; offset++) {
        const index = (start + offset) % SYSTEM_LOG_LIMIT;
        const raw = world.getDynamicProperty(`${SYSTEM_LOG_PREFIX}${index}`);
        if (typeof raw !== "string") continue;
        try {
            const entry = JSON.parse(raw);
            if (typeof entry.timestamp === "string" && typeof entry.message === "string") entries.push(entry);
        } catch {}
    }
    return entries;
}

async function showSystemLogs(admin) {
    if (!admin.hasTag(ADMIN_TAG)) return;
    const entries = getSystemLogs().slice(-20).reverse();
    const body = entries.length > 0
        ? entries.map(entry => `§7[${entry.timestamp}] §f[${entry.type}] ${entry.actor}: ${entry.message}`).join("\n\n")
        : "システムログはありません。";
    const form = new ActionFormData()
        .title("システムログ")
        .body(`${body}\n\n§7保存上限: ${SYSTEM_LOG_LIMIT}件 / 古い記録から自動的に上書き`)
        .button("§0戻る");
    await form.show(admin);
    return showAdminMenu(admin);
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

function getJsonObjectProperty(player,property) {
    const raw = player.getDynamicProperty(property);
    if (typeof raw !== "string") return {};
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function setBadgeEarnedAt(player,badgeId,timestamp) {
    if (!MANAGED_BADGE_IDS.has(badgeId)) return;
    const data = getJsonObjectProperty(player,BADGE_EARNED_AT_PROPERTY);
    data[badgeId] = timestamp;
    player.setDynamicProperty(BADGE_EARNED_AT_PROPERTY,JSON.stringify(data));
}

function appendBadgeManagementHistory(player,entry) {
    const history = getStringArrayProperty(player,BADGE_MANAGEMENT_HISTORY_PROPERTY);
    history.push(entry);
    if (history.length > 100) history.splice(0,history.length - 100);
    player.setDynamicProperty(BADGE_MANAGEMENT_HISTORY_PROPERTY,JSON.stringify(history));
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

function updateBlockCategoryCount(player,typeId,kind) {
    const raw = player.getDynamicProperty(BLOCK_CATEGORY_PROPERTY);
    let data = {};
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed;
        } catch {}
    }
    const category = getBlockCategory(typeId);
    if (!data[kind] || typeof data[kind] !== "object") data[kind] = {};
    const current = Number(data[kind][category]) || 0;
    data[kind][category] = current + 1;
    player.setDynamicProperty(BLOCK_CATEGORY_PROPERTY,JSON.stringify(data));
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

const RANK_ORDER_PROPERTY = "badge:rank_acquisition_order_v1";
const NORMAL_RANK_SELECTION_PROPERTY = "badge:rank_selected_normal_v1";
const LOCKED_RANK_SELECTION_PROPERTY = "badge:rank_selected_locked_v1";

function getRankOrder(player) {
    const raw = player.getDynamicProperty(RANK_ORDER_PROPERTY);
    if (typeof raw !== "string") return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter(tag => typeof tag === "string" && tag.startsWith("rank_")) : [];
    } catch {
        return [];
    }
}

function syncRankTags(player) {
    const currentTags = player.getTags().filter(tag => tag.startsWith("rank_"));
    const previousOrder = getRankOrder(player);
    const nextOrder = previousOrder.filter(tag => currentTags.includes(tag));
    for (const tag of currentTags) {
        if (!nextOrder.includes(tag)) nextOrder.push(tag);
    }
    if (JSON.stringify(previousOrder) !== JSON.stringify(nextOrder)) {
        player.setDynamicProperty(RANK_ORDER_PROPERTY, JSON.stringify(nextOrder));
    }
    return nextOrder;
}

function formatRankTag(tag) {
    if (!tag) return "";
    let value = tag.slice(5);
    if (value.endsWith("_locked")) value = value.slice(0, -7);
    const colorMatch = value.match(/^§([0-9a-fk-or])_(.+)$/i);
    if (colorMatch) return ` §${colorMatch[1]}[${colorMatch[2]}]§r`;
    return ` §b[${value}]§r`;
}

function getRankText(player) {
    const order = syncRankTags(player);
    const lockedRanks = order.filter(tag => tag.endsWith("_locked"));
    if (lockedRanks.length > 0) {
        const selected = player.getDynamicProperty(LOCKED_RANK_SELECTION_PROPERTY);
        const selectedTag = typeof selected === "string" && lockedRanks.includes(selected) ? selected : lockedRanks[0];
        if (selected !== selectedTag) player.setDynamicProperty(LOCKED_RANK_SELECTION_PROPERTY, selectedTag);
        return formatRankTag(selectedTag);
    }

    if (player.getDynamicProperty(LOCKED_RANK_SELECTION_PROPERTY) !== undefined) {
        player.setDynamicProperty(LOCKED_RANK_SELECTION_PROPERTY, "");
    }

    const normalRanks = order.filter(tag => !tag.endsWith("_locked"));
    if (normalRanks.length > 0) {
        const selected = player.getDynamicProperty(NORMAL_RANK_SELECTION_PROPERTY);
        const selectedTag = typeof selected === "string" && normalRanks.includes(selected) ? selected : normalRanks[0];
        if (selected !== selectedTag) player.setDynamicProperty(NORMAL_RANK_SELECTION_PROPERTY, selectedTag);
        return formatRankTag(selectedTag);
    }

    const rank = player.getDynamicProperty("badge:rank_display");
    return typeof rank === "string" && rank.length ? ` §b[${rank}]§r` : "";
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

    try {
        if (!saveOwnedBadgeIds(player, [...getOwnedBadgeIds(player), id])) return false;
    } catch (error) {
        console.warn(`[Badge] ownership save failed for ${player.name}/${id}: ${error}`);
        return false;
    }
    setBadgeEarnedAt(player,id,Date.now());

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

    const knownIds = new Set(BADGES.map(badge => badge.id));
    const legacyTags = player.getTags().filter(tag => {
        if (tag === ADMIN_TAG) return false;
        if (!tag.startsWith(OLD_BADGE_PREFIX) && !tag.startsWith(BADGE_PREFIX)) return false;
        const id = tag.startsWith(BADGE_PREFIX) ? tag.slice(BADGE_PREFIX.length) : tag.slice(OLD_BADGE_PREFIX.length);
        return knownIds.has(id);
    });
    const legacyIds = legacyTags.map(tag => tag.startsWith(BADGE_PREFIX) ? tag.slice(BADGE_PREFIX.length) : tag.slice(OLD_BADGE_PREFIX.length));
    const currentIds = getOwnedBadgeIds(player);
    const mergedIds = [...new Set([...currentIds, ...legacyIds])];
    const backup = JSON.stringify({version:2,playerId:player.id,createdAt:Date.now(),previousOwned:currentIds,legacyTags,legacyIds});

    try {
        player.setDynamicProperty(MIGRATION_BACKUP_PROPERTY, backup);
        if (player.getDynamicProperty(MIGRATION_BACKUP_PROPERTY) !== backup) throw new Error("移行前バックアップの検証に失敗しました。");
        if (!saveOwnedBadgeIds(player, mergedIds)) throw new Error("所持バッジ保存の検証に失敗しました。");
        const savedIds = getOwnedBadgeIds(player);
        if (JSON.stringify(savedIds) !== JSON.stringify(mergedIds)) throw new Error("所持バッジの読み戻し検証に失敗しました。");
        for (const tag of legacyTags) player.removeTag(tag);
        player.setDynamicProperty(MIGRATION_PROPERTY, true);
        if (player.getDynamicProperty(MIGRATION_PROPERTY) !== true) throw new Error("移行完了フラグの保存に失敗しました。");
        if (legacyTags.length > 0) appendSystemLog("migration_completed",`旧バッジタグ ${legacyTags.length}件を内部保存へ移行`,player.name);
    } catch (error) {
        console.warn(`[Badge] badge migration stopped for ${player.name}: ${error}`);
        appendSystemLog("migration_failed",`旧バッジタグ移行に失敗: ${error}`,player.name);
        player.sendMessage("§cバッジデータの移行を完了できませんでした。旧データは可能な限り保持しています。管理者に連絡してください。");
    }
}

function syncOperatorBadge(player) {
    try {
        const isOperator =
            player.playerPermissionLevel === PlayerPermissionLevel.Operator;

        const wasOperator =
            player.getDynamicProperty(WAS_OPERATOR_PROPERTY) === true;

        if (isOperator) {
            if (ownsBadge(player, FORMER_OP_BADGE_ID)) {
                saveOwnedBadgeIds(player, getOwnedBadgeIds(player).filter(id => id !== FORMER_OP_BADGE_ID));
            }

            awardBadge(player, CURRENT_OP_BADGE_ID, true);
            player.setDynamicProperty(WAS_OPERATOR_PROPERTY, true);

        } else if (wasOperator) {
            if (ownsBadge(player, CURRENT_OP_BADGE_ID)) {
                saveOwnedBadgeIds(player, getOwnedBadgeIds(player).filter(id => id !== CURRENT_OP_BADGE_ID));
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

    player.setDynamicProperty(LOGIN_DAYS_PROPERTY,getNumberProperty(player,LOGIN_DAYS_PROPERTY)+1);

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
        if (pending > 0) {
            const total = getNumberProperty(player, DISTANCE_PROPERTY) + pending;
            player.setDynamicProperty(DISTANCE_PROPERTY, total);
            pendingDistances.set(player.id, 0);
            if (total >= 1000) awardBadge(player, "move-1");
            if (total >= 10000) awardBadge(player, "move-2");
            if (total >= 100000) awardBadge(player, "move-4");
            if (total >= 1000000) awardBadge(player, "move-3");
        }
        checkMovementAndPlacementBadges(player);
    }
}

function revokeConditionBadge(player,id,reason) {
    const badgeDefinition = BADGES.find(badge => badge.id === id);
    if (!badgeDefinition || badgeDefinition.permanent !== false) return false;
    if (!ownsBadge(player,id)) return false;
    if (!saveOwnedBadgeIds(player, getOwnedBadgeIds(player).filter(badgeId => badgeId !== id))) return false;
    appendBadgeManagementHistory(player,{type:"badge_revoked",badgeId:id,reason,admin:"system",at:Date.now()});
    const currentOrder = getDisplayOrder(player).filter(badgeId => badgeId !== id);
    saveDisplayOrder(player,currentOrder);
    refreshNameTag(player);
    player.sendMessage(`§e条件を満たさなくなったため「${BADGES.find(b => b.id === id)?.name ?? id}」バッジが解除されました。`);
    return true;
}

function checkMovementAndPlacementBadges(player) {
    const distance = getNumberProperty(player,DISTANCE_PROPERTY);
    const placed = getNumberProperty(player,PLACE_PROPERTY);
    const movementTiers = [{id:"move-1",threshold:1000},{id:"move-2",threshold:10000},{id:"move-4",threshold:100000},{id:"move-3",threshold:1000000}];
    const placementTiers = [{id:"place-1",threshold:1},{id:"place-2",threshold:100},{id:"place-3",threshold:1000},{id:"place-4",threshold:10000},{id:"place-5",threshold:100000},{id:"place-6",threshold:1000000}];
    for (const tier of movementTiers) {
        if (distance >= tier.threshold) awardBadge(player,tier.id,false);
        else revokeConditionBadge(player,tier.id,"移動距離が獲得条件を下回った");
    }
    for (const tier of placementTiers) {
        if (placed >= tier.threshold) awardBadge(player,tier.id,false);
        else revokeConditionBadge(player,tier.id,"設置数が獲得条件を下回った");
    }
}

function updatePlacedBlocks(player,typeId) {
    const total =
        getNumberProperty(player, PLACE_PROPERTY) + 1;

    player.setDynamicProperty(PLACE_PROPERTY, total);
    updateBlockCategoryCount(player,typeId,"placed");

    if (total >= 1) awardBadge(player, "place-1");
    if (total >= 100) awardBadge(player, "place-2");
    if (total >= 1000) awardBadge(player, "place-3");
    if (total >= 10000) awardBadge(player, "place-4");
    if (total >= 100000) awardBadge(player, "place-5");
    if (total >= 1000000) awardBadge(player, "place-6");
}

function updateBrokenBlocks(player,typeId) {
    const total = getNumberProperty(player,BROKEN_PROPERTY)+1;
    player.setDynamicProperty(BROKEN_PROPERTY,total);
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

function registerChristmasBread(player, itemStack) {
    if (!itemStack || !/^xmas:xmas_(0[1-9]|10)$/.test(itemStack.typeId)) return;
    if (!isXmasPeriod()) return;
    const breads = getStringArrayProperty(player, XMAS_BREAD_PROPERTY);
    if (!breads.includes(itemStack.typeId)) breads.push(itemStack.typeId);
    setStringArrayProperty(player, XMAS_BREAD_PROPERTY, breads);
    if (breads.length >= XMAS_BREAD_COUNT) awardBadge(player, "xmas-bread");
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

function checkCountTierBadges(player,kind) {
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    const tiers = kind === "idea" ? IDEA_BADGE_TIERS : GRIEF_BADGE_TIERS;
    const count = getNumberProperty(player,property);
    for (const tier of tiers) if (count >= tier.threshold) awardBadge(player,tier.id,true);
}

function syncCountTierBadges(player,kind) {
    const tiers = kind === "idea" ? IDEA_BADGE_TIERS : GRIEF_BADGE_TIERS;
    const count = getNumberProperty(player,kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY);
    for (const tier of tiers) {
        if (count >= tier.threshold) awardBadge(player,tier.id,true);
    }
}

function updateIdeaAdoptionCount(player) {
    const count = getNumberProperty(player,IDEA_ADOPTION_PROPERTY)+1;
    player.setDynamicProperty(IDEA_ADOPTION_PROPERTY,count);
    checkCountTierBadges(player,"idea");
}

function updateApprovedGriefReportCount(player) {
    const count = getNumberProperty(player,APPROVED_GRIEF_REPORT_PROPERTY)+1;
    player.setDynamicProperty(APPROVED_GRIEF_REPORT_PROPERTY,count);
    checkCountTierBadges(player,"report");
}

function registerUnhealthyBread(player,itemStack) {
    if (!itemStack || ownsBadge(player,"unhealthy") || !UNHEALTHY_BREAD_IDS.has(itemStack.typeId)) return;
    const breads = getStringArrayProperty(player,UNHEALTHY_BREAD_PROPERTY);
    if (!breads.includes(itemStack.typeId)) {
        breads.push(itemStack.typeId);
        setStringArrayProperty(player,UNHEALTHY_BREAD_PROPERTY,breads);
    }
    if ([...UNHEALTHY_BREAD_IDS].every(id => breads.includes(id))) awardBadge(player,"unhealthy",true);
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

function applyCountAdjustment(admin,target,kind,delta,reason) {
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    const before = getNumberProperty(target,property);
    const after = before + delta;
    if (after < 0) return false;
    target.setDynamicProperty(property,after);
    syncCountTierBadges(target,kind);
    appendBadgeManagementHistory(target,{type:"count_adjustment",kind,before,delta,after,reason,admin:admin.name,at:Date.now()});
    appendSystemLog("count_adjustment",`${target.name} の${kind}数を ${before} から ${after} に変更。理由: ${reason}`,admin.name);
    return true;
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
    checkCountTierBadges(player,"idea");
    checkCountTierBadges(player,"report");
    checkStampBadges(player);
    checkChristmasPresent(player);
    checkChristmasStar(player);
    checkSecretCommandBadges(player);
    checkCollectionBadges(player);
}

function initializePlayer(player, isJoining = false) {
    applyPendingRestore(player);
    migrateOldBadgeTags(player);
    syncRankTags(player);
    if (typeof player.getDynamicProperty(FIRST_JOIN_PROPERTY) !== "number") {
        player.setDynamicProperty(FIRST_JOIN_PROPERTY, Date.now());
    }
    if (typeof player.getDynamicProperty(PROFILE_PUBLIC_PROPERTY) !== "boolean") {
        player.setDynamicProperty(PROFILE_PUBLIC_PROPERTY, true);
    }
    if (typeof player.getDynamicProperty(STATS_PUBLIC_PROPERTY) !== "boolean") {
        player.setDynamicProperty(STATS_PUBLIC_PROPERTY, true);
    }
    registerPlayerRecord(player);
    checkViolationDecay(player);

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


function getViolationPoints(player) {
    return Math.max(0,Math.floor(getNumberProperty(player,VIOLATION_POINTS_PROPERTY)));
}

function getViolationRecordCount(player) {
    return Math.max(0,Math.floor(getNumberProperty(player,VIOLATION_RECORD_COUNT_PROPERTY)));
}

function getViolationRecord(player,index) {
    const raw = player.getDynamicProperty(`${VIOLATION_RECORD_PREFIX}${index}`);
    if (typeof raw !== "string") return null;
    try {
        const record = JSON.parse(raw);
        return record && typeof record === "object" ? record : null;
    } catch {
        return null;
    }
}

function appendViolationRecord(player,record) {
    const count = getViolationRecordCount(player)+1;
    const safeRecord = {
        id: count,
        timestamp: Date.now(),
        action: String(record.action ?? "unknown"),
        delta: Number(record.delta) || 0,
        description: String(record.description ?? "").slice(0,200),
        admin: String(record.admin ?? "").slice(0,40),
        relatedId: Number(record.relatedId) || 0
    };
    player.setDynamicProperty(`${VIOLATION_RECORD_PREFIX}${count}`,JSON.stringify(safeRecord));
    player.setDynamicProperty(VIOLATION_RECORD_COUNT_PROPERTY,count);
    return safeRecord;
}

function checkViolationDecay(player) {
    const today = getJSTDate();
    if (player.getDynamicProperty(VIOLATION_DECAY_CHECK_PROPERTY) === today) return;
    player.setDynamicProperty(VIOLATION_DECAY_CHECK_PROPERTY,today);
    const lastAdd = Number(player.getDynamicProperty(VIOLATION_LAST_ADD_PROPERTY)) || 0;
    if (!lastAdd) return;
    const elapsedPeriods = Math.floor((Date.now()-lastAdd)/VIOLATION_DECAY_MS);
    const processedPeriods = Math.max(0,Math.floor(getNumberProperty(player,VIOLATION_DECAY_PERIODS_PROPERTY)));
    const due = elapsedPeriods-processedPeriods;
    if (due <= 0) return;
    const reduction = Math.min(getViolationPoints(player),due);
    player.setDynamicProperty(VIOLATION_DECAY_PERIODS_PROPERTY,elapsedPeriods);
    if (reduction <= 0) return;
    player.setDynamicProperty(VIOLATION_POINTS_PROPERTY,getViolationPoints(player)-reduction);
    appendViolationRecord(player,{
        action:"auto_reduction",
        delta:-reduction,
        description:"180日間違反点数の追加がなかったため自動減点",
        admin:"システム"
    });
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
        .button("§0手動バックアップを作成")
        .button("§0閉じる");
    const res = await form.show(admin);
    if (res.canceled || res.selection === 5) return;
    if (res.selection === 0) return showViolationPlayerList(admin,"add");
    if (res.selection === 1) return showViolationPlayerList(admin,"history");
    if (res.selection === 2) return showViolationPlayerList(admin,"cancel");
    if (res.selection === 3) return showViolationPlayerList(admin,"reduce");
    if (res.selection === 4) return showManualBackupCreate(admin);
}

async function showViolationPlayerList(admin,mode) {
    if (!isServerAdmin(admin)) return;
    const players = world.getAllPlayers();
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
    target.setDynamicProperty(VIOLATION_POINTS_PROPERTY,getViolationPoints(target)+points);
    target.setDynamicProperty(VIOLATION_LAST_ADD_PROPERTY,Date.now());
    target.setDynamicProperty(VIOLATION_DECAY_PERIODS_PROPERTY,0);
    appendViolationRecord(target,{
        action:"addition",
        delta:points,
        description,
        admin:admin.name
    });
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
    target.setDynamicProperty(VIOLATION_POINTS_PROPERTY,current-points);
    appendViolationRecord(target,{
        action:"manual_reduction",
        delta:-points,
        description,
        admin:admin.name
    });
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
        const record = getViolationRecord(target,index);
        if (!record) continue;
        const date = new Date(record.timestamp+9*60*60*1000).toISOString().replace("T"," ").slice(0,16);
        const delta = record.delta > 0 ? `+${record.delta}` : String(record.delta);
        lines.push(`§f#${record.id} §e${delta}点 §7${date}\n§f${record.description}\n§8操作: ${record.admin}`);
    }
    const form = new ActionFormData()
        .title(`${target.name} の違反履歴`)
        .body(`現在の点数: §e${getViolationPoints(target)}点§r\n履歴 ${count}件・${currentPage+1}/${totalPages}ページ\n\n${lines.length ? lines.join("\n\n") : "履歴はありません。"}`);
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
    const count = getViolationRecordCount(target);
    const cancelled = new Set();
    for (let i=1;i<=count;i++) {
        const record = getViolationRecord(target,i);
        if (record?.action === "cancel" && record.relatedId) cancelled.add(record.relatedId);
    }
    const candidates = [];
    for (let i=count;i>=1;i--) {
        const record = getViolationRecord(target,i);
        if (!record || !["addition","manual_reduction","auto_reduction"].includes(record.action) || cancelled.has(i)) continue;
        candidates.push(record);
    }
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
    target.setDynamicProperty(VIOLATION_POINTS_PROPERTY,nextPoints);
    appendViolationRecord(target,{
        action:"cancel",
        delta:-record.delta,
        description:`記録 #${record.id} の取り消し: ${record.description}`,
        admin:admin.name,
        relatedId:record.id
    });
    admin.sendMessage(`§a${target.name} の記録 #${record.id} を取り消しました。履歴自体は残しています。`);
    return showViolationAdminMenu(admin);
}

async function showStatistics(player) {
    const rank = getRankText(player).trim() || "なし";
    const playHours = Math.floor(getNumberProperty(player,PLAYTIME_PROPERTY)/3600);
    const loginDays = getNumberProperty(player,LOGIN_DAYS_PROPERTY);
    const streak = getNumberProperty(player,LOGIN_STREAK_PROPERTY);
    const distance = Math.floor(getNumberProperty(player,DISTANCE_PROPERTY));
    const placed = getNumberProperty(player,PLACE_PROPERTY);
    const broken = getNumberProperty(player,BROKEN_PROPERTY);
    const badges = getOwnedBadges(player).length;
    const bugs = getNumberProperty(player,BUG_REPORT_PROPERTY);
    const ideas = getNumberProperty(player,IDEA_ADOPTION_PROPERTY);
    const reports = getNumberProperty(player,APPROVED_GRIEF_REPORT_PROPERTY);
    const form = new ActionFormData()
        .title("統計")
        .body(`現在のランク: ${rank}\n総プレイ時間: ${playHours}時間\n累計ログイン日数: ${loginDays}日\n連続ログイン: ${streak}日\n総移動距離: ${distance}m\n総ブロック設置数: ${placed}個\n総ブロック破壊数: ${broken}個\n獲得バッジ数: ${badges}個\n\nその他\n不具合認証数: ${bugs}件\nバッジ考案採用数: ${ideas}件\n荒らし通報認証数: ${reports}件\n\n§7※計測開始日より前にログインしているプレイヤーの記録を調べることはできません。`)
        .button("§0戻る");
    await form.show(player);
    return showMainMenu(player);
}

async function showMainMenu(player) {
    if (isMaintenanceMode() && !player.hasTag(ADMIN_TAG)) {
        player.sendMessage("§e[Badge] 現在メンテナンス中のため、プレイヤーメニューを利用できません。");
        return;
    }
    const actions = [
        { label: "§0バッジ一覧", run: () => showOwnedBadges(player) },
        { label: "§0表示設定", run: () => showDisplaySettings(player) },
        { label: "§0バッジ図鑑", run: () => showEncyclopedia(player) },
        { label: "§0統計", run: () => showStatistics(player) },
        { label: "§0プロフィールを見る", run: () => showProfileList(player) },
        { label: "§0プロフィールを設定", run: () => showProfileSettings(player) },
        { label: "§0ランキング", run: () => showRankingMenu(player) },
        { label: "§0Discord連携", run: () => showDiscordAuthForm(player) }
    ];

    if (hasLuminote(player)) {
        actions.push({ label: "§0Luminote 音楽設定", run: () => showLuminoteSettings(player) });
    }
    if (player.hasTag(ADMIN_TAG)) {
        actions.push({ label: "§0管理者メニュー", run: () => showAdminMenu(player) });
    }

    const form = new ActionFormData()
        .title("§dバッジメニュー")
        .body(`所持バッジ: ${getOwnedBadges(player).length}個`);
    for (const action of actions) form.button(action.label);

    const res = await form.show(player);
    if (res.canceled) return;
    const selected = actions[res.selection];
    if (selected) return selected.run();
}


const RANKING_DEFINITIONS = [
    { id: "playtime", label: "プレイ時間", value: player => getNumberProperty(player,PLAYTIME_PROPERTY), format: value => `${Math.floor(value / 3600)}時間` },
    { id: "login", label: "ログイン日数", value: player => getNumberProperty(player,LOGIN_DAYS_PROPERTY), format: value => `${value}日` },
    { id: "placed", label: "設置ブロック数", value: player => getNumberProperty(player,PLACE_PROPERTY), format: value => `${value.toLocaleString("ja-JP")}個` },
    { id: "broken", label: "破壊ブロック数", value: player => getNumberProperty(player,BROKEN_PROPERTY), format: value => `${value.toLocaleString("ja-JP")}個` },
    { id: "distance", label: "移動距離", value: player => getNumberProperty(player,DISTANCE_PROPERTY), format: value => `${Math.floor(value).toLocaleString("ja-JP")}m` },
    { id: "badges", label: "獲得バッジ数", value: player => getOwnedBadges(player).length, format: value => `${value}個` }
];

async function showRankingMenu(player) {
    const form = new ActionFormData()
        .title("ランキング")
        .body("現在オンラインのプレイヤーを対象に、表示を開いた時点の記録で集計します。")
        .button("§0プレイ時間")
        .button("§0ログイン日数")
        .button("§0設置ブロック数")
        .button("§0破壊ブロック数")
        .button("§0移動距離")
        .button("§0獲得バッジ数")
        .button("§0戻る");
    const res = await form.show(player);
    if (res.canceled || res.selection === 6) return showMainMenu(player);
    const definition = RANKING_DEFINITIONS[res.selection];
    if (!definition) return showRankingMenu(player);
    return showRankingPage(player,definition);
}

async function showRankingPage(viewer,definition) {
    const snapshot = world.getAllPlayers().map(target => ({
        id: target.id,
        name: target.name,
        score: definition.value(target)
    })).sort((a,b) => b.score - a.score || a.name.localeCompare(b.name));
    const cutoff = snapshot.length >= 15 ? snapshot[14].score : null;
    const visible = cutoff === null ? snapshot : snapshot.filter(entry => entry.score >= cutoff);
    let previousScore = null;
    let previousRank = 0;
    const lines = visible.map((entry,index) => {
        const rank = previousScore === entry.score ? previousRank : index + 1;
        previousScore = entry.score;
        previousRank = rank;
        return `${rank}位  ${entry.name}  -  ${definition.format(entry.score)}`;
    });
    const form = new ActionFormData()
        .title(`${definition.label}ランキング`)
        .body(lines.length > 0 ? lines.join("\n") : "対象プレイヤーがいません。")
        .button("§0戻る");
    await form.show(viewer);
    return showRankingMenu(viewer);
}

async function showProfileList(viewer) {
    const onlinePlayers = world.getAllPlayers();
    const onlineIds = new Set(onlinePlayers.map(player => player.id));
    const entries = onlinePlayers.map(player => ({
        id:player.id,
        name:player.name,
        online:true,
        firstJoin:typeof player.getDynamicProperty(FIRST_JOIN_PROPERTY) === "number" ? player.getDynamicProperty(FIRST_JOIN_PROPERTY) : Number.MAX_SAFE_INTEGER,
        player
    }));

    const offlineRecords = new Map();
    for (const record of getPlayerRegistry()) {
        if (onlineIds.has(record.playerId)) continue;
        offlineRecords.set(record.playerId,{
            id:record.playerId,
            name:record.playerName,
            online:false,
            firstJoin:typeof record.firstJoin === "number" ? record.firstJoin : Number.MAX_SAFE_INTEGER
        });
    }
    for (const metadata of getPlayerSnapshotMetadata()) {
        if (onlineIds.has(metadata.playerId)) continue;
        const existing = offlineRecords.get(metadata.playerId);
        offlineRecords.set(metadata.playerId,{
            id:metadata.playerId,
            name:metadata.playerName,
            online:false,
            firstJoin:typeof metadata.firstJoin === "number" ? metadata.firstJoin : existing?.firstJoin ?? Number.MAX_SAFE_INTEGER
        });
    }
    entries.push(...offlineRecords.values());

    entries.sort((a,b) => a.firstJoin - b.firstJoin || a.name.localeCompare(b.name));
    const form = new ActionFormData()
        .title("プロフィール")
        .body("プロフィールを確認するプレイヤーを選択してください。");
    for (const entry of entries) {
        form.button(`§0${entry.name} §7(${entry.online ? "オンライン" : "オフライン"})`);
    }
    form.button("§0戻る");
    const res = await form.show(viewer);
    if (res.canceled || res.selection === entries.length) return showMainMenu(viewer);
    const target = entries[res.selection];
    if (!target) return showProfileList(viewer);
    if (target.online) return showProfilePage(viewer,target.player);
    const snapshot = readPlayerSnapshot(target.id);
    if (!snapshot) {
        viewer.sendMessage("§cこのプレイヤーの保存データを読み取れませんでした。");
        return showProfileList(viewer);
    }
    return showProfilePage(viewer,{id:target.id,name:target.name,snapshot});
}

function getSnapshotRankText(snapshot) {
    const properties = snapshot.properties ?? {};
    const order = Array.isArray(snapshot.rankTags) ? snapshot.rankTags : [];
    const lockedRanks = order.filter(tag => tag.endsWith("_locked"));
    if (lockedRanks.length > 0) {
        const selected = properties[LOCKED_RANK_SELECTION_PROPERTY];
        const tag = typeof selected === "string" && lockedRanks.includes(selected) ? selected : lockedRanks[0];
        return formatRankTag(tag);
    }
    const normalRanks = order.filter(tag => !tag.endsWith("_locked"));
    if (normalRanks.length > 0) {
        const selected = properties[NORMAL_RANK_SELECTION_PROPERTY];
        const tag = typeof selected === "string" && normalRanks.includes(selected) ? selected : normalRanks[0];
        return formatRankTag(tag);
    }
    const rank = properties["badge:rank_display"];
    return typeof rank === "string" && rank.length ? ` §b[${rank}]§r` : "";
}

async function showProfilePage(viewer,target) {
    const isSnapshot = Boolean(target.snapshot);
    const snapshot = isSnapshot ? target.snapshot : undefined;
    const getTargetProperty = property => isSnapshot
        ? snapshot.properties?.[property]
        : target.getDynamicProperty(property);
    const isSelf = viewer.id === target.id;
    if (!isSelf && getTargetProperty(PROFILE_PUBLIC_PROPERTY) !== true) {
        const privateForm = new ActionFormData()
            .title("プロフィール")
            .body("このプレイヤーのプロフィールは非公開です。")
            .button("§0戻る");
        await privateForm.show(viewer);
        return showProfileList(viewer);
    }

    let ownedIds;
    let displayIds;
    if (isSnapshot) {
        const rawOwned = getTargetProperty(OWNED_BADGES_PROPERTY);
        try {
            const parsed = JSON.parse(typeof rawOwned === "string" ? rawOwned : "[]");
            ownedIds = new Set(Array.isArray(parsed) ? parsed.filter(id => typeof id === "string" && BADGES.some(badge => badge.id === id)) : []);
        } catch {
            ownedIds = new Set();
        }
        const rawDisplay = getTargetProperty(DISPLAY_PROPERTY);
        try {
            const parsed = JSON.parse(typeof rawDisplay === "string" ? rawDisplay : "[]");
            displayIds = Array.isArray(parsed) ? parsed.filter(id => ownedIds.has(id)).slice(0,MAX_DISPLAY_BADGES) : [];
        } catch {
            displayIds = [];
        }
    } else {
        ownedIds = new Set(getOwnedBadgeIds(target));
        displayIds = getDisplayOrder(target);
    }

    const shownBadges = displayIds
        .map(id => BADGES.find(badge => badge.id === id))
        .filter(Boolean);
    const rankText = (isSnapshot ? getSnapshotRankText(snapshot) : getRankText(target)).replace(/§./g,"").trim() || "なし";
    const lines = [
        `プレイヤー: ${target.name}`,
        `状態: ${isSnapshot ? "オフライン" : "オンライン"}`,
        `ランク: ${rankText}`,
        `表示中のバッジ: ${shownBadges.length}個`,
        shownBadges.length > 0 ? shownBadges.map(badge => badge.name).join("、") : "なし"
    ];

    if (isSelf || getTargetProperty(STATS_PUBLIC_PROPERTY) === true) {
        const number = property => {
            const value = getTargetProperty(property);
            return typeof value === "number" ? value : 0;
        };
        lines.push(
            "",
            "統計",
            `総プレイ時間: ${Math.floor(number(PLAYTIME_PROPERTY)/3600)}時間`,
            `累計ログイン日数: ${number(LOGIN_DAYS_PROPERTY)}日`,
            `連続ログイン日数: ${number(LOGIN_STREAK_PROPERTY)}日`,
            `設置ブロック数: ${number(PLACE_PROPERTY)}個`,
            `破壊ブロック数: ${number(BROKEN_PROPERTY)}個`,
            `移動距離: ${Math.floor(number(DISTANCE_PROPERTY))}m`,
            `獲得バッジ数: ${ownedIds.size}個`
        );
    } else {
        lines.push("", "統計: 非公開");
    }

    const form = new ActionFormData()
        .title("プロフィール")
        .body(lines.join("\n"))
        .button("§0戻る");
    await form.show(viewer);
    return showProfileList(viewer);
}

async function showProfileSettings(player) {
    const profilePublic = player.getDynamicProperty(PROFILE_PUBLIC_PROPERTY) === true;
    const statsPublic = player.getDynamicProperty(STATS_PUBLIC_PROPERTY) === true;
    const form = new ActionFormData()
        .title("プロフィール設定")
        .body("公開設定を変更できます。")
        .button(`§0プロフィール公開: ${profilePublic ? "ON" : "OFF"}`)
        .button(`§0統計公開: ${statsPublic ? "ON" : "OFF"}`)
        .button("§0戻る");
    const res = await form.show(player);
    if (res.canceled || res.selection === 2) return showMainMenu(player);
    if (res.selection === 0) {
        player.setDynamicProperty(PROFILE_PUBLIC_PROPERTY,!profilePublic);
    } else if (res.selection === 1) {
        player.setDynamicProperty(STATS_PUBLIC_PROPERTY,!statsPublic);
    }
    return showProfileSettings(player);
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
    form.button("§0ランク表示設定");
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

    if (res.selection === owned.length + 1) {
        return showRankSettings(player);
    }

    return showMainMenu(player);
}

async function showRankSettings(player) {
    const order = syncRankTags(player);
    const lockedRanks = order.filter(tag => tag.endsWith("_locked"));
    const isBadgeAdmin = player.hasTag(ADMIN_TAG);
    const availableRanks = lockedRanks.length > 0
        ? (isBadgeAdmin ? lockedRanks : [])
        : order.filter(tag => !tag.endsWith("_locked"));
    const selectedProperty = lockedRanks.length > 0
        ? LOCKED_RANK_SELECTION_PROPERTY
        : NORMAL_RANK_SELECTION_PROPERTY;
    const currentSelection = player.getDynamicProperty(selectedProperty);
    const currentTag = typeof currentSelection === "string" && availableRanks.includes(currentSelection)
        ? currentSelection
        : availableRanks[0];

    const form = new ActionFormData()
        .title("ランク表示設定")
        .body(lockedRanks.length > 0 && !isBadgeAdmin
            ? "固定ランクが表示されています。通常ランクは固定ランクがなくなるまで表示されません。"
            : availableRanks.length > 0
                ? "表示するランクを選択してください。"
                : "表示できるランクがありません。");

    for (const tag of availableRanks) {
        form.button(`${tag === currentTag ? "§a[表示中] " : "§7"}§0${formatRankTag(tag).replace(/§./g, "")}`);
    }
    form.button("§0戻る");

    const res = await form.show(player);
    if (res.canceled || res.selection === availableRanks.length) return showDisplaySettings(player);

    const selectedTag = availableRanks[res.selection];
    if (!selectedTag) return showRankSettings(player);
    player.setDynamicProperty(selectedProperty, selectedTag);
    refreshNameTag(player);
    return showRankSettings(player);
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
    const earnedAt = getJsonObjectProperty(player,BADGE_EARNED_AT_PROPERTY)[badge.id];
    const earnedAtText = typeof earnedAt === "number"
        ? `\n§7獲得日時: ${new Date(earnedAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"})}`
        : "";
    const rarity = badge.rarity ?? "common";
    const rarityColor = badge.rarityColor ?? "§f";
    const permanenceText = badge.permanent === false ? "条件を失うと解除" : "永久保持";

    const detail = new ActionFormData()
        .title(badge.name)
        .body(
            `${ownedIds.has(badge.id) ? "§a獲得済み" : "§7未獲得"}
§7レアリティ: ${rarityColor}${rarity}
§7保持方式: ${permanenceText}
§7条件: ${badge.condition}${earnedAtText}`
        )
        .button("§0戻る");

    await detail.show(player);
    return showEncyclopedia(player);
}

async function showManualBackupCreate(admin) {
    if (!admin.hasTag(ADMIN_TAG) && !isServerAdmin(admin)) return;
    admin.sendMessage("§e[Badge] プレイヤーデータのバックアップを作成しています。");
    const result = createManualBackup(admin);
    if (result.success) {
        admin.sendMessage(`§a[Badge] バックアップを作成しました。対象: ${result.playerCount}人 / スキップ: ${result.skippedCount}人`);
    } else {
        admin.sendMessage(`§c[Badge] バックアップに失敗しました: ${result.reason}`);
    }
    if (admin.hasTag(ADMIN_TAG)) return showAdminMenu(admin);
    return showViolationAdminMenu(admin);
}

async function showManualBackupList(admin) {
    if (!admin.hasTag(ADMIN_TAG)) return;
    const backups = getManualBackupIndex().slice().reverse();
    const form = new ActionFormData()
        .title("バックアップから復元")
        .body("復元するバックアップを選択してください。");
    for (const backup of backups) {
        const date = new Date(backup.createdAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
        form.button(`§0${date} / ${backup.playerCount}人 / ${backup.createdBy}`);
    }
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === backups.length) return showAdminMenu(admin);
    const backup = backups[res.selection];
    if (!backup) return showManualBackupList(admin);
    return showManualBackupConfirm(admin,backup);
}

async function showManualBackupConfirm(admin,backup) {
    if (!admin.hasTag(ADMIN_TAG)) return;
    const date = new Date(backup.createdAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
    const form = new ActionFormData()
        .title("バックアップ復元の確認")
        .body(`作成日時: ${date}\n作成者: ${backup.createdBy}\n対象: ${backup.playerCount}人\n作成時に保存できなかった人数: ${backup.skippedCount}\n\n復元すると対象プレイヤーのBadge Add-onデータをバックアップ時点の状態に置き換えます。オフラインプレイヤーは次回参加時に復元されます。`)
        .button("§c復元を実行")
        .button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === 1) return showManualBackupList(admin);
    const result = restoreManualBackup(admin,backup.id);
    admin.sendMessage(`§e[Badge] 復元結果: オンライン ${result.restored}人 / 次回参加時に復元 ${result.queued}人 / 失敗 ${result.failed}人`);
    return showAdminMenu(admin);
}

async function showAdminMenu(player) {
    if (!player.hasTag(ADMIN_TAG)) return;
    const form = new ActionFormData()
        .title("管理者メニュー")
        .body("管理者向け機能を選択してください。")
        .button("§0バグ報告承認数を追加")
        .button("§0バッジ考案採用数を管理")
        .button("§0荒らし通報認証数を管理")
        .button("§0バッジを手動付与")
        .button("§0Discord連携を解除")
        .button("§0手動バックアップを作成")
        .button("§0バックアップから復元")
        .button(`§0メンテナンスモード: ${isMaintenanceMode() ? "ON" : "OFF"}`)
        .button("§0システムログ")
        .button("§0戻る");

    const res = await form.show(player);
    if (res.canceled) return;
    if (res.selection === 0) return showBugReportPlayerList(player);
    if (res.selection === 1) return showManualCountPlayerList(player,"idea");
    if (res.selection === 2) return showManualCountPlayerList(player,"report");
    if (res.selection === 3) return showManualBadgeGrantPlayerList(player);
    if (res.selection === 4) return showDiscordUnlinkPlayerList(player);
    if (res.selection === 5) return showManualBackupCreate(player);
    if (res.selection === 6) return showManualBackupList(player);
    if (res.selection === 7) {
        const nextMode = !isMaintenanceMode();
        if (setMaintenanceMode(nextMode,player)) player.sendMessage(nextMode ? "§eメンテナンスモードを有効にしました。" : "§aメンテナンスモードを解除しました。");
        return showAdminMenu(player);
    }
    if (res.selection === 8) return showSystemLogs(player);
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

async function showManualCountPlayerList(admin,kind) {
    const players = world.getAllPlayers();
    const title = kind === "idea" ? "バッジ考案採用数" : "荒らし通報認証数";
    const form = new ActionFormData().title(title).body("管理するプレイヤーを選択してください。");
    for (const target of players) form.button(`§0${target.name} (${getNumberProperty(target,kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY)})`);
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
    const count = getNumberProperty(target,property);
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
    if (!applyCountAdjustment(admin,target,kind,delta,reason)) {
        admin.sendMessage("§c数値が0未満になるため修正できません。");
        return showCountManagementMenu(admin,target,kind);
    }
    const property = kind === "idea" ? IDEA_ADOPTION_PROPERTY : APPROVED_GRIEF_REPORT_PROPERTY;
    admin.sendMessage(`§a${target.name} の数値を ${getNumberProperty(target,property)} に変更しました。`);
    target.sendMessage(`§e実績数が管理者によって修正されました。現在の数値: ${getNumberProperty(target,property)}`);
    return showCountManagementMenu(admin,target,kind);
}

async function showCountAdjustmentHistory(admin,target,kind) {
    const history = getStringArrayProperty(target,BADGE_MANAGEMENT_HISTORY_PROPERTY).filter(entry => entry && (entry.kind === kind || (entry.type === "badge_revoked" && ((kind === "idea" && String(entry.badgeId).startsWith("idea-")) || (kind === "report" && String(entry.badgeId).startsWith("grief-"))))));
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

async function showManualBadgeGrantPlayerList(admin) {
    const players = world.getAllPlayers();
    const form = new ActionFormData().title("バッジ手動付与").body("付与対象のプレイヤーを選択してください。");
    for (const target of players) form.button(`§0${target.name}`);
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === players.length) return showAdminMenu(admin);
    const target = players[res.selection];
    if (!target) return showAdminMenu(admin);
    return showManualBadgeGrantList(admin,target);
}

async function showManualBadgeGrantList(admin,target) {
    const available = BADGES.filter(badge => !ownsBadge(target,badge.id));
    const form = new ActionFormData().title("付与するバッジ").body(`${target.name} に付与するバッジを選択してください。`);
    for (const badge of available) form.button(`§0${glyphFor(badge.id)} ${badge.name}`);
    form.button("§0戻る");
    const res = await form.show(admin);
    if (res.canceled || res.selection === available.length) return showAdminMenu(admin);
    const badge = available[res.selection];
    if (!badge) return showAdminMenu(admin);
    const reasonForm = new ModalFormData().title("手動付与理由").textField("付与理由（必須）","理由を入力");
    const reasonRes = await reasonForm.show(admin);
    if (reasonRes.canceled) return showManualBadgeGrantList(admin,target);
    const reason = String(reasonRes.formValues?.[0] ?? "").trim();
    if (!reason) {
        admin.sendMessage("§c付与理由を入力してください。");
        return showManualBadgeGrantList(admin,target);
    }
    if (awardBadge(target,badge.id,true)) {
        appendBadgeManagementHistory(target,{type:"manual_grant",badgeId:badge.id,reason,admin:admin.name,at:Date.now()});
        appendSystemLog("manual_badge_grant",`${target.name} に「${badge.name}」を手動付与。理由: ${reason}`,admin.name);
        admin.sendMessage(`§a${target.name} に「${badge.name}」を付与しました。`);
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
        try {
            initializePlayer(player,false);
            savePlayerSnapshot(capturePlayerSnapshot(player));
        } catch (error) {
            console.warn(`[Badge] startup initialization failed for ${player.name}: ${error}`);
        }
    }
});

world.afterEvents.playerSpawn.subscribe(event => {
    if (!event.initialSpawn) return;

    system.run(() => {
        try {
            initializePlayer(event.player,true);
            savePlayerSnapshot(capturePlayerSnapshot(event.player));
        } catch (error) {
            console.warn(`[Badge] join initialization failed for ${event.player.name}: ${error}`);
        }
    });
});

world.afterEvents.playerLeave.subscribe(event => {
    ownedBadgeCache.delete(event.playerId);
    previousLocations.delete(event.playerId);
    pendingDistances.delete(event.playerId);
});

if (world.beforeEvents?.playerLeave?.subscribe) {
    world.beforeEvents.playerLeave.subscribe(event => {
        let snapshot;
        try {
            snapshot = capturePlayerSnapshot(event.player);
        } catch (error) {
            console.warn(`[Badge] player snapshot capture failed: ${error}`);
            return;
        }
        system.run(() => {
            if (!savePlayerSnapshot(snapshot)) {
                world.sendMessage(`§c[Badge] ${snapshot.playerName} のデータスナップショット保存に失敗しました。`);
            }
        });
    });
}

world.afterEvents.itemUse.subscribe(event => {
    const player = event.source;

    if (!player || player.typeId !== "minecraft:player") return;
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
    if (isMaintenanceMode() && !player.hasTag(ADMIN_TAG)) {
        player.sendMessage("§e[Badge] 現在メンテナンス中のため、プレイヤーメニューを利用できません。");
        return;
    }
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
                if (nearby.length > 0) registerSnowGolemSummon(player);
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

    registerBread(player, event.itemStack);
    registerChristmasBread(player, event.itemStack);
    registerUnhealthyBread(player,event.itemStack);
});

system.runInterval(() => {
    updateMovementDistance();
}, 1);

system.runInterval(() => {
    saveMovementDistances();
}, 20);

let lastJstDate = getJSTDate();

system.runInterval(() => {
    const today = getJSTDate();
    const crossedJstMidnight = today !== lastJstDate;
    if (crossedJstMidnight) lastJstDate = today;

    for (const player of world.getAllPlayers()) {
        try {
            updatePlaytime(player);
            checkViolationDecay(player);
            checkChristmasLogin(player);
            if (crossedJstMidnight) updateLoginStreak(player);
            checkAllBadgeConditions(player);
            checkSantaEquipment(player);
            checkPlayerHeadBadge(player);
            syncOperatorBadge(player);
            refreshNameTag(player);
        } catch (error) {
            console.warn(`[Badge] periodic update failed: ${error}`);
        }
    }
}, 20);

console.warn(`[Badge] ${VERSION} loaded`);