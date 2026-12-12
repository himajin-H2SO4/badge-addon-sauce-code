import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const LOGIN_STREAK_PROPERTY = "badge:login_streak";
const LAST_LOGIN_PROPERTY = "badge:last_login_date";
const LOGIN_DAYS_PROPERTY = "badge:total_login_days";
const LOGIN_ADAPTER_VERSION = 1;
const PLAYTIME_PROPERTY = "badge:playtime_seconds";
const DISTANCE_PROPERTY = "badge:move_distance";
const PLACED_PROPERTY = "badge:placed_blocks";
const BROKEN_PROPERTY = "badge:broken_blocks";
const BLOCK_CATEGORY_PROPERTY = "badge:block_category_counts";
const STAT_NUMBER_PROPERTIES = [PLAYTIME_PROPERTY,DISTANCE_PROPERTY,PLACED_PROPERTY,BROKEN_PROPERTY];
const BLOCK_CATEGORIES = new Set(["wood","ore","plant","ground","stone","decor","other"]);

const statsStates = new Map();
const statsQueues = new Map();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function isDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function validateBlockCategoryCounts(raw) {
    if (typeof raw !== "string") return false;
    let value;
    try {
        value = JSON.parse(raw);
    } catch {
        return false;
    }
    if (!isObject(value)) return false;
    for (const [kind,categories] of Object.entries(value)) {
        if (kind !== "placed" && kind !== "broken") return false;
        if (!isObject(categories)) return false;
        for (const [category,count] of Object.entries(categories)) {
            if (!BLOCK_CATEGORIES.has(category) || typeof count !== "number" || !Number.isFinite(count) || count < 0) return false;
        }
    }
    return true;
}

function validateStatsRecord(record) {
    if (!isObject(record)) return false;
    if (record._v4LoginAdapter !== undefined && record._v4LoginAdapter !== LOGIN_ADAPTER_VERSION) return false;
    if (record[LOGIN_STREAK_PROPERTY] !== undefined && (!Number.isSafeInteger(record[LOGIN_STREAK_PROPERTY]) || record[LOGIN_STREAK_PROPERTY] < 0)) return false;
    if (record[LOGIN_DAYS_PROPERTY] !== undefined && (!Number.isSafeInteger(record[LOGIN_DAYS_PROPERTY]) || record[LOGIN_DAYS_PROPERTY] < 0)) return false;
    if (record[LAST_LOGIN_PROPERTY] !== undefined && !isDateKey(record[LAST_LOGIN_PROPERTY])) return false;
    for (const property of STAT_NUMBER_PROPERTIES) {
        const value = record[property];
        if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value < 0)) return false;
    }
    if (record[BLOCK_CATEGORY_PROPERTY] !== undefined && !validateBlockCategoryCounts(record[BLOCK_CATEGORY_PROPERTY])) return false;
    return true;
}

function enqueueStatsUpdate(player,task) {
    const playerId = player.id;
    const previous = statsQueues.get(playerId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    statsQueues.set(playerId,current);
    return current.finally(() => {
        if (statsQueues.get(playerId) === current) statsQueues.delete(playerId);
    });
}

function readLegacyValue(player,property) {
    try {
        return { status: "ok",value: player.getDynamicProperty(property) };
    } catch (error) {
        return { status: "error",reason: "legacy_stats_read_failed",message: String(error?.message ?? error).slice(0,500) };
    }
}

function mergeLegacyLoginState(record,player) {
    const merged = { ...record };
    let changed = false;
    const legacyStreak = readLegacyValue(player,LOGIN_STREAK_PROPERTY);
    if (legacyStreak.status === "ok" && Number.isSafeInteger(legacyStreak.value) && legacyStreak.value >= 0) {
        const current = merged[LOGIN_STREAK_PROPERTY] ?? 0;
        if (legacyStreak.value > current || merged[LOGIN_STREAK_PROPERTY] === undefined) {
            merged[LOGIN_STREAK_PROPERTY] = legacyStreak.value;
            changed = true;
        }
    }
    const legacyDays = readLegacyValue(player,LOGIN_DAYS_PROPERTY);
    if (legacyDays.status === "ok" && Number.isSafeInteger(legacyDays.value) && legacyDays.value >= 0) {
        const current = merged[LOGIN_DAYS_PROPERTY] ?? 0;
        if (legacyDays.value > current || merged[LOGIN_DAYS_PROPERTY] === undefined) {
            merged[LOGIN_DAYS_PROPERTY] = legacyDays.value;
            changed = true;
        }
    }
    const legacyDate = readLegacyValue(player,LAST_LOGIN_PROPERTY);
    if (legacyDate.status === "ok" && isDateKey(legacyDate.value)) {
        const current = merged[LAST_LOGIN_PROPERTY];
        if (!isDateKey(current) || legacyDate.value > current) {
            merged[LAST_LOGIN_PROPERTY] = legacyDate.value;
            changed = true;
        }
    }
    return { value: merged,changed };
}

function loadStatsState(player) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) return Promise.resolve({ status: "error",reason: "invalid_player" });
    const existing = statsStates.get(player.id);
    if (existing) return Promise.resolve({ status: "ok",upgraded: false });
    return enqueueStatsUpdate(player,async() => {
        const result = readPlayerRecord(player,"stats",validateStatsRecord);
        if (result.status !== "ok") {
            statsStates.delete(player.id);
            return { status: "error",reason: "stats_record_unavailable",detail: result };
        }
        const needsUpgrade = result.value._v4LoginAdapter !== LOGIN_ADAPTER_VERSION;
        const merged = needsUpgrade ? mergeLegacyLoginState(result.value,player) : { value: { ...result.value },changed: false };
        let value = { ...merged.value,_v4LoginAdapter: LOGIN_ADAPTER_VERSION };
        if (needsUpgrade) {
            const written = await writePlayerRecord(player,"stats",value,validateStatsRecord);
            if (written.status !== "ok") {
                statsStates.delete(player.id);
                return { status: "error",reason: "stats_record_upgrade_failed",detail: written };
            }
            const verified = readPlayerRecord(player,"stats",validateStatsRecord);
            if (verified.status !== "ok") {
                statsStates.delete(player.id);
                return { status: "error",reason: "stats_record_upgrade_verification_failed",detail: verified };
            }
            value = verified.value;
        }
        statsStates.set(player.id,{ ...value });
        return { status: "ok",upgraded: needsUpgrade,mergedLegacyChanges: merged.changed };
    }).catch(error => {
        statsStates.delete(player.id);
        return { status: "error",reason: "stats_state_load_failed",message: String(error?.message ?? error).slice(0,500) };
    });
}

function isStatsStateLoaded(player) {
    return Boolean(player && typeof player.id === "string" && statsStates.has(player.id));
}

function getLoginStreak(player) {
    return isStatsStateLoaded(player) ? statsStates.get(player.id)[LOGIN_STREAK_PROPERTY] ?? 0 : 0;
}

function getTotalLoginDays(player) {
    return isStatsStateLoaded(player) ? statsStates.get(player.id)[LOGIN_DAYS_PROPERTY] ?? 0 : 0;
}

function getLastLoginDate(player) {
    return isStatsStateLoaded(player) ? statsStates.get(player.id)[LAST_LOGIN_PROPERTY] : undefined;
}

function setLoginDayState(player,update) {
    if (!isStatsStateLoaded(player)) return Promise.resolve({ status: "error",reason: "stats_state_not_loaded" });
    if (!isObject(update) || !Number.isSafeInteger(update.streak) || update.streak < 0 || !Number.isSafeInteger(update.totalDays) || update.totalDays < 0 || !isDateKey(update.lastDate)) {
        return Promise.resolve({ status: "error",reason: "invalid_login_day_update" });
    }
    return enqueueStatsUpdate(player,async() => {
        const current = statsStates.get(player.id);
        if (!current) return { status: "error",reason: "stats_state_not_loaded" };
        const next = {
            ...current,
            [LOGIN_STREAK_PROPERTY]: update.streak,
            [LOGIN_DAYS_PROPERTY]: update.totalDays,
            [LAST_LOGIN_PROPERTY]: update.lastDate
        };
        const written = await writePlayerRecord(player,"stats",next,validateStatsRecord);
        if (written.status !== "ok") return { status: "error",reason: "stats_record_write_failed",detail: written };
        const verified = readPlayerRecord(player,"stats",validateStatsRecord);
        if (verified.status !== "ok" || verified.value[LOGIN_STREAK_PROPERTY] !== update.streak || verified.value[LOGIN_DAYS_PROPERTY] !== update.totalDays || verified.value[LAST_LOGIN_PROPERTY] !== update.lastDate) {
            return { status: "error",reason: "stats_record_verification_failed",detail: verified };
        }
        statsStates.set(player.id,{ ...verified.value });
        return { status: "ok",changed: true };
    }).catch(error => ({
        status: "error",
        reason: "login_day_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function unloadStatsState(playerId) {
    if (typeof playerId !== "string" || playerId.length === 0) return Promise.resolve();
    const pending = statsQueues.get(playerId);
    if (!pending) {
        statsStates.delete(playerId);
        return Promise.resolve();
    }
    return pending.catch(() => undefined).then(() => {
        statsStates.delete(playerId);
    });
}

export {
    getLastLoginDate,
    getLoginStreak,
    getTotalLoginDays,
    isStatsStateLoaded,
    loadStatsState,
    setLoginDayState,
    unloadStatsState,
    validateStatsRecord
};
