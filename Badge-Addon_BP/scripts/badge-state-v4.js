import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const badgeStates = new Map();
const mutationQueues = new Map();
const pendingMutations = new Map();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
}

function validateDisplayOrderFields(record) {
    if (record.displayOrderLegacyRaw === null) return record.displayOrderLegacy === null;
    if (typeof record.displayOrderLegacyRaw !== "string") return false;
    try {
        const parsed = JSON.parse(record.displayOrderLegacyRaw);
        return Array.isArray(parsed)
            && parsed.every(id => typeof id === "string" && id.length > 0)
            && JSON.stringify(parsed) === JSON.stringify(record.displayOrderLegacy);
    } catch {
        return false;
    }
}

function validateBadgeRecord(record) {
    return isObject(record)
        && Array.isArray(record.ownedIds)
        && record.ownedIds.every(id => typeof id === "string" && id.length > 0)
        && new Set(record.ownedIds).size === record.ownedIds.length
        && Array.isArray(record.rankTagsAtMigration)
        && record.rankTagsAtMigration.every(tag => typeof tag === "string" && tag.startsWith("rank_") && tag.length > 5)
        && new Set(record.rankTagsAtMigration).size === record.rankTagsAtMigration.length
        && isObject(record.rankState)
        && Array.isArray(record.rankState.normalOrder)
        && record.rankState.normalOrder.every(tag => typeof tag === "string" && tag.startsWith("rank_") && !tag.endsWith("_locked"))
        && new Set(record.rankState.normalOrder).size === record.rankState.normalOrder.length
        && Array.isArray(record.rankState.lockedOrder)
        && record.rankState.lockedOrder.every(tag => typeof tag === "string" && tag.startsWith("rank_") && tag.endsWith("_locked"))
        && new Set(record.rankState.lockedOrder).size === record.rankState.lockedOrder.length
        && (record.rankState.selectedNormal === null || record.rankState.normalOrder.includes(record.rankState.selectedNormal))
        && (record.rankState.selectedLocked === null || record.rankState.lockedOrder.includes(record.rankState.selectedLocked))
        && typeof record.rankState.displayEnabled === "boolean"
        && isObject(record.legacyMetadata)
        && (record.legacyMetadata["badge:was_operator_v1"] === undefined || typeof record.legacyMetadata["badge:was_operator_v1"] === "boolean")
        && (record.legacyMetadata["badge:earned_at_v1"] === undefined || (() => { try { return isValidEarnedAt(JSON.parse(record.legacyMetadata["badge:earned_at_v1"])); } catch { return false; } })())
        && (record.legacyMetadata["badge:management_history_v1"] === undefined || (() => { try { return isValidManagementHistory(JSON.parse(record.legacyMetadata["badge:management_history_v1"])); } catch { return false; } })())
        && (record.displayOrderLegacy === null || (Array.isArray(record.displayOrderLegacy) && record.displayOrderLegacy.every(id => typeof id === "string" && id.length > 0)))
        && (record.displayOrder === undefined || (Array.isArray(record.displayOrder) && record.displayOrder.length <= 10 && record.displayOrder.every(id => typeof id === "string" && id.length > 0) && new Set(record.displayOrder).size === record.displayOrder.length))
        && validateDisplayOrderFields(record);
}

function parseLegacyMetadataJson(record,key,validator,fallback) {
    const raw = record?.legacyMetadata?.[key];
    if (raw === undefined) return fallback;
    if (typeof raw !== "string") return fallback;
    try {
        const value = JSON.parse(raw);
        return validator(value) ? value : fallback;
    } catch {
        return fallback;
    }
}

function isValidEarnedAt(value) {
    return isObject(value) && Object.values(value).every(item => typeof item === "number" && Number.isFinite(item) && item >= 0);
}

function isValidManagementHistory(value) {
    if (!Array.isArray(value) || value.length > 100) return false;
    return value.every(item => {
        if (!isObject(item) || typeof item.type !== "string" || typeof item.admin !== "string" || typeof item.reason !== "string" || typeof item.at !== "number" || !Number.isFinite(item.at) || item.at < 0) return false;
        if (item.type === "count_adjustment") {
            return (item.kind === "idea" || item.kind === "report") && Number.isSafeInteger(item.before) && Number.isSafeInteger(item.delta) && Number.isSafeInteger(item.after) && item.delta !== 0 && item.before >= 0 && item.after >= 0 && item.before + item.delta === item.after;
        }
        if (item.type === "badge_revoked") return typeof item.badgeId === "string" && item.badgeId.length > 0;
        return false;
    });
}

function getWasOperator(player) {
    const record = getBadgeRecord(player);
    return record?.legacyMetadata?.["badge:was_operator_v1"] === true;
}

function setWasOperator(player,value) {
    if (typeof value !== "boolean") return Promise.resolve({ status: "error",reason: "invalid_operator_state" });
    return updateBadgeRecord(player,record => {
        if (record.legacyMetadata["badge:was_operator_v1"] === value) return false;
        record.legacyMetadata["badge:was_operator_v1"] = value;
        return true;
    });
}

function getBadgeDisplayOrder(player) {
    const record = getBadgeRecord(player);
    if (!record) return null;
    if (Array.isArray(record.displayOrder)) return [...record.displayOrder];
    if (Array.isArray(record.displayOrderLegacy)) return [...record.displayOrderLegacy];
    return null;
}

function setBadgeDisplayOrder(player,ids) {
    if (!Array.isArray(ids) || ids.length > 10 || ids.some(id => typeof id !== "string" || id.length === 0) || new Set(ids).size !== ids.length) {
        return Promise.resolve({ status: "error",reason: "invalid_display_order" });
    }
    return updateBadgeRecord(player,record => {
        if (Array.isArray(record.displayOrder) && JSON.stringify(record.displayOrder) === JSON.stringify(ids)) return false;
        record.displayOrder = [...ids];
        return true;
    });
}

function getBadgeEarnedAt(player,badgeId) {
    const state = getBadgeRecord(player);
    if (!state || typeof badgeId !== "string") return undefined;
    const values = parseLegacyMetadataJson(state,"badge:earned_at_v1",isValidEarnedAt,{});
    return values[badgeId];
}

function getBadgeManagementHistory(player) {
    const state = getBadgeRecord(player);
    if (!state) return [];
    return parseLegacyMetadataJson(state,"badge:management_history_v1",isValidManagementHistory,[]);
}

function setBadgeEarnedAt(player,badgeId,timestamp) {
    if (typeof badgeId !== "string" || badgeId.length === 0 || typeof timestamp !== "number" || !Number.isFinite(timestamp) || timestamp < 0) {
        return Promise.resolve({ status: "error",reason: "invalid_earned_at_input" });
    }
    return updateBadgeRecord(player,record => {
        const raw = record.legacyMetadata["badge:earned_at_v1"];
        let values = {};
        if (raw !== undefined) {
            if (typeof raw !== "string") return { status: "error",reason: "earned_at_record_invalid" };
            try {
                values = JSON.parse(raw);
            } catch {
                return { status: "error",reason: "earned_at_record_invalid" };
            }
            if (!isValidEarnedAt(values)) return { status: "error",reason: "earned_at_record_invalid" };
        }
        if (values[badgeId] === timestamp) return false;
        values[badgeId] = timestamp;
        record.legacyMetadata["badge:earned_at_v1"] = JSON.stringify(values);
        return true;
    });
}

function appendBadgeManagementHistory(player,entry) {
    if (!isValidManagementHistory([entry])) return Promise.resolve({ status: "error",reason: "invalid_management_history_entry" });
    return updateBadgeRecord(player,record => {
        const raw = record.legacyMetadata["badge:management_history_v1"];
        let history = [];
        if (raw !== undefined) {
            if (typeof raw !== "string") return { status: "error",reason: "management_history_record_invalid" };
            try {
                history = JSON.parse(raw);
            } catch {
                return { status: "error",reason: "management_history_record_invalid" };
            }
            if (!isValidManagementHistory(history)) return { status: "error",reason: "management_history_record_invalid" };
        }
        history.push(entry);
        if (history.length > 100) history.splice(0,history.length - 100);
        record.legacyMetadata["badge:management_history_v1"] = JSON.stringify(history);
        return true;
    });
}

function enqueueMutation(player,task) {
    const playerId = player.id;
    const previous = mutationQueues.get(playerId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    mutationQueues.set(playerId,current);
    return current.finally(() => {
        if (mutationQueues.get(playerId) === current) mutationQueues.delete(playerId);
    });
}

async function loadBadgeState(player) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) {
        return { status: "error",reason: "invalid_player" };
    }
    const pending = mutationQueues.get(player.id);
    if (pending) {
        try {
            await pending;
        } catch {
        }
    }
    const result = readPlayerRecord(player,"badges",validateBadgeRecord);
    if (result.status !== "ok") {
        badgeStates.delete(player.id);
        return { status: "error",reason: "badge_record_unavailable",detail: result };
    }
    const state = {
        record: cloneJson(result.value),
        ownedIds: new Set(result.value.ownedIds)
    };
    badgeStates.set(player.id,state);
    return { status: "ok",ownedCount: state.ownedIds.size };
}

function isBadgeStateLoaded(player) {
    return Boolean(player && typeof player.id === "string" && badgeStates.has(player.id));
}

function ownsBadge(player,badgeId) {
    if (!player || typeof player.id !== "string" || typeof badgeId !== "string") return false;
    return badgeStates.get(player.id)?.ownedIds.has(badgeId) ?? false;
}

function getOwnedBadgeIds(player) {
    if (!player || typeof player.id !== "string") return [];
    return [...(badgeStates.get(player.id)?.ownedIds ?? [])];
}

function getBadgeRecord(player) {
    if (!player || typeof player.id !== "string") return null;
    const state = badgeStates.get(player.id);
    return state ? cloneJson(state.record) : null;
}

function updateBadgeOwnership(player,badgeId,shouldOwn) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) {
        return Promise.resolve({ status: "error",reason: "invalid_player" });
    }
    if (typeof badgeId !== "string" || badgeId.length === 0) {
        return Promise.resolve({ status: "error",reason: "invalid_badge_id" });
    }
    let playerPending = pendingMutations.get(player.id);
    const existing = playerPending?.get(badgeId);
    if (existing && existing.shouldOwn === shouldOwn) return existing.promise;
    const promise = enqueueMutation(player,async() => {
        const current = badgeStates.get(player.id);
        if (!current) return { status: "error",reason: "badge_state_not_loaded" };
        const currentlyOwned = current.ownedIds.has(badgeId);
        if (currentlyOwned === shouldOwn) return { status: "ok",changed: false };
        const nextRecord = cloneJson(current.record);
        const nextOwned = new Set(current.ownedIds);
        if (shouldOwn) nextOwned.add(badgeId);
        else nextOwned.delete(badgeId);
        nextRecord.ownedIds = [...nextOwned];
        const written = await writePlayerRecord(player,"badges",nextRecord,validateBadgeRecord);
        if (written.status !== "ok") return { status: "error",reason: "badge_record_write_failed",detail: written };
        badgeStates.set(player.id,{
            record: nextRecord,
            ownedIds: nextOwned
        });
        return { status: "ok",changed: true,owned: shouldOwn };
    }).catch(error => ({
        status: "error",
        reason: "badge_mutation_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
    if (!playerPending) {
        playerPending = new Map();
        pendingMutations.set(player.id,playerPending);
    }
    const entry = { shouldOwn,promise };
    playerPending.set(badgeId,entry);
    const cleanup = () => {
        if (playerPending.get(badgeId) !== entry) return;
        playerPending.delete(badgeId);
        if (playerPending.size === 0) pendingMutations.delete(player.id);
    };
    promise.then(cleanup,cleanup);
    return promise;
}
function updateBadgeRecord(player,updater) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) {
        return Promise.resolve({ status: "error",reason: "invalid_player" });
    }
    if (typeof updater !== "function") {
        return Promise.resolve({ status: "error",reason: "invalid_badge_record_updater" });
    }
    return enqueueMutation(player,async() => {
        const current = badgeStates.get(player.id);
        if (!current) return { status: "error",reason: "badge_state_not_loaded" };
        const nextRecord = cloneJson(current.record);
        let updateResult;
        try {
            updateResult = updater(nextRecord);
        } catch (error) {
            return { status: "error",reason: "badge_record_update_failed",message: String(error?.message ?? error).slice(0,500) };
        }
        if (updateResult === false) return { status: "ok",changed: false };
        if (isObject(updateResult) && updateResult.status === "error") return updateResult;
        if (!validateBadgeRecord(nextRecord)) return { status: "error",reason: "badge_record_validation_failed" };
        if (JSON.stringify(nextRecord) === JSON.stringify(current.record)) return { status: "ok",changed: false };
        const written = await writePlayerRecord(player,"badges",nextRecord,validateBadgeRecord);
        if (written.status !== "ok") return { status: "error",reason: "badge_record_write_failed",detail: written };
        badgeStates.set(player.id,{
            record: nextRecord,
            ownedIds: new Set(nextRecord.ownedIds)
        });
        return { status: "ok",changed: true,record: cloneJson(nextRecord) };
    }).catch(error => ({
        status: "error",
        reason: "badge_record_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function addBadgeOwnership(player,badgeId) {
    return updateBadgeOwnership(player,badgeId,true);
}

function removeBadgeOwnership(player,badgeId) {
    return updateBadgeOwnership(player,badgeId,false);
}

function unloadBadgeState(playerId) {
    if (typeof playerId !== "string" || playerId.length === 0) return Promise.resolve();
    const pending = mutationQueues.get(playerId);
    if (!pending) {
        badgeStates.delete(playerId);
        return Promise.resolve();
    }
    return pending.catch(() => undefined).then(() => {
        badgeStates.delete(playerId);
    });
}

export {
    addBadgeOwnership,
    appendBadgeManagementHistory,
    getBadgeDisplayOrder,
    getBadgeEarnedAt,
    getBadgeManagementHistory,
    getBadgeRecord,
    getWasOperator,
    getOwnedBadgeIds,
    isBadgeStateLoaded,
    loadBadgeState,
    ownsBadge,
    removeBadgeOwnership,
    setBadgeDisplayOrder,
    setBadgeEarnedAt,
    setWasOperator,
    unloadBadgeState,
    updateBadgeRecord,
    validateBadgeRecord
};
