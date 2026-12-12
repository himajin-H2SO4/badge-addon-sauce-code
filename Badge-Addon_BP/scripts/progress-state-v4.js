import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const PROGRESS_ADAPTER_VERSION = 1;

const ARRAY_PROPERTIES = new Set([
    "badge:bread_collection",
    "badge:unhealthy_bread_collection_v1",
    "badge:xmas_bread_collection"
]);

const NUMBER_PROPERTIES = new Set([
    "badge:xmas_snowman_count",
    "badge:approved_bug_reports",
    "badge:idea_adoptions",
    "badge:approved_grief_reports"
]);

const progressStates = new Map();
const progressQueues = new Map();
const progressLoading = new Map();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function isStringArrayProperty(value) {
    if (typeof value !== "string") return false;
    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) && parsed.every(item => typeof item === "string");
    } catch {
        return false;
    }
}

function validateProgressRecord(record) {
    if (!isObject(record)) return false;
    if (record._v4ProgressAdapter !== undefined && record._v4ProgressAdapter !== PROGRESS_ADAPTER_VERSION) return false;
    for (const property of ARRAY_PROPERTIES) {
        if (Object.prototype.hasOwnProperty.call(record,property) && !isStringArrayProperty(record[property])) return false;
    }
    for (const property of NUMBER_PROPERTIES) {
        if (Object.prototype.hasOwnProperty.call(record,property) && (typeof record[property] !== "number" || !Number.isFinite(record[property]) || record[property] < 0)) return false;
    }
    return true;
}

function enqueueProgressUpdate(player,task) {
    const playerId = player.id;
    const previous = progressQueues.get(playerId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    progressQueues.set(playerId,current);
    return current.finally(() => {
        if (progressQueues.get(playerId) === current) progressQueues.delete(playerId);
    });
}

function readLegacyProgressValue(player,property) {
    try {
        return { status: "ok",value: player.getDynamicProperty(property) };
    } catch (error) {
        return { status: "error",reason: "legacy_progress_read_failed",message: String(error?.message ?? error).slice(0,500) };
    }
}

function mergeLegacyProgress(record,player) {
    const merged = { ...record };
    let changed = false;
    for (const property of ARRAY_PROPERTIES) {
        const legacy = readLegacyProgressValue(player,property);
        if (legacy.status !== "ok" || typeof legacy.value !== "string") continue;
        if (!isStringArrayProperty(legacy.value)) continue;
        let current = [];
        if (typeof merged[property] === "string" && isStringArrayProperty(merged[property])) current = JSON.parse(merged[property]);
        const combined = [...new Set([...current,...JSON.parse(legacy.value)])];
        if (JSON.stringify(combined) !== JSON.stringify(current) || merged[property] === undefined) {
            merged[property] = JSON.stringify(combined);
            changed = true;
        }
    }
    for (const property of NUMBER_PROPERTIES) {
        const legacy = readLegacyProgressValue(player,property);
        if (legacy.status !== "ok" || typeof legacy.value !== "number" || !Number.isFinite(legacy.value) || legacy.value < 0) continue;
        const current = typeof merged[property] === "number" && Number.isFinite(merged[property]) && merged[property] >= 0 ? merged[property] : 0;
        if (legacy.value > current || merged[property] === undefined) {
            merged[property] = legacy.value;
            changed = true;
        }
    }
    return { value: merged,changed };
}

function loadProgressState(player) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) return Promise.resolve({ status: "error",reason: "invalid_player" });
    const existingLoad = progressLoading.get(player.id);
    if (existingLoad) return existingLoad;
    const pending = Promise.resolve().then(async() => {
        const pendingUpdate = progressQueues.get(player.id);
        if (pendingUpdate) await pendingUpdate.catch(() => undefined);
        const result = readPlayerRecord(player,"progress",validateProgressRecord);
        if (result.status !== "ok") {
            progressStates.delete(player.id);
            return { status: "error",reason: "progress_record_unavailable",detail: result };
        }
        const needsUpgrade = result.value._v4ProgressAdapter !== PROGRESS_ADAPTER_VERSION;
        const merged = needsUpgrade ? mergeLegacyProgress(result.value,player) : { value: { ...result.value },changed: false };
        let value = { ...merged.value,_v4ProgressAdapter: PROGRESS_ADAPTER_VERSION };
        if (needsUpgrade) {
            const written = await writePlayerRecord(player,"progress",value,validateProgressRecord);
            if (written.status !== "ok") {
                progressStates.delete(player.id);
                return { status: "error",reason: "legacy_progress_merge_failed",detail: written };
            }
            const verified = readPlayerRecord(player,"progress",validateProgressRecord);
            if (verified.status !== "ok") {
                progressStates.delete(player.id);
                return { status: "error",reason: "legacy_progress_merge_verification_failed",detail: verified };
            }
            value = verified.value;
        }
        progressStates.set(player.id,{ ...value });
        return { status: "ok",mergedLegacyChanges: merged.changed,upgraded: needsUpgrade };
    }).catch(error => {
        progressStates.delete(player.id);
        return { status: "error",reason: "progress_state_load_failed",message: String(error?.message ?? error).slice(0,500) };
    });
    progressLoading.set(player.id,pending);
    return pending.finally(() => {
        if (progressLoading.get(player.id) === pending) progressLoading.delete(player.id);
    });
}

function isProgressStateLoaded(player) {
    return Boolean(player && typeof player.id === "string" && progressStates.has(player.id));
}

function getProgressArray(player,property) {
    if (!ARRAY_PROPERTIES.has(property) || !isProgressStateLoaded(player)) return [];
    const raw = progressStates.get(player.id)[property];
    if (raw === undefined) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) && parsed.every(item => typeof item === "string") ? [...parsed] : [];
    } catch {
        return [];
    }
}

function getProgressNumber(player,property) {
    if (!NUMBER_PROPERTIES.has(property) || !isProgressStateLoaded(player)) return 0;
    const value = progressStates.get(player.id)[property];
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

async function persistProgressRecord(player,next) {
    const written = await writePlayerRecord(player,"progress",next,validateProgressRecord);
    if (written.status !== "ok") return { status: "error",reason: "progress_record_write_failed",detail: written };
    const verified = readPlayerRecord(player,"progress",validateProgressRecord);
    if (verified.status !== "ok") return { status: "error",reason: "progress_record_verification_failed",detail: verified };
    progressStates.set(player.id,{ ...verified.value });
    return { status: "ok",value: { ...verified.value } };
}

function updateLegacyProgressArray(player,property,mutator) {
    const legacy = readLegacyProgressValue(player,property);
    if (legacy.status !== "ok") return { status: "error",reason: legacy.reason,message: legacy.message };
    let previous = [];
    if (typeof legacy.value === "string") {
        if (!isStringArrayProperty(legacy.value)) return { status: "error",reason: "legacy_progress_array_invalid" };
        previous = JSON.parse(legacy.value);
    } else if (legacy.value !== undefined) {
        return { status: "error",reason: "legacy_progress_array_type_mismatch" };
    }
    const next = [...previous];
    let result;
    try {
        result = mutator(next);
    } catch (error) {
        return { status: "error",reason: "progress_mutator_failed",message: String(error?.message ?? error).slice(0,500) };
    }
    const normalized = [...new Set(Array.isArray(result) ? result : next)];
    if (normalized.some(item => typeof item !== "string")) return { status: "error",reason: "invalid_progress_array_value" };
    if (JSON.stringify(normalized) === JSON.stringify(previous)) return { status: "ok",changed: false,value: normalized,legacy: true };
    const serialized = JSON.stringify(normalized);
    try {
        player.setDynamicProperty(property,serialized);
        if (player.getDynamicProperty(property) !== serialized) return { status: "error",reason: "legacy_progress_write_verification_failed" };
        return { status: "ok",changed: true,value: normalized,legacy: true };
    } catch (error) {
        return { status: "error",reason: "legacy_progress_write_failed",message: String(error?.message ?? error).slice(0,500) };
    }
}

function updateLegacyProgressNumber(player,property,delta) {
    const legacy = readLegacyProgressValue(player,property);
    if (legacy.status !== "ok") return { status: "error",reason: legacy.reason,message: legacy.message };
    if (legacy.value !== undefined && (typeof legacy.value !== "number" || !Number.isFinite(legacy.value) || legacy.value < 0)) return { status: "error",reason: "legacy_progress_number_invalid" };
    const before = legacy.value ?? 0;
    const after = before + delta;
    if (!Number.isSafeInteger(after) || after < 0) return { status: "error",reason: "legacy_progress_number_out_of_range",before,delta };
    try {
        player.setDynamicProperty(property,after);
        if (player.getDynamicProperty(property) !== after) return { status: "error",reason: "legacy_progress_write_verification_failed" };
        return { status: "ok",changed: true,before,after,legacy: true };
    } catch (error) {
        return { status: "error",reason: "legacy_progress_write_failed",message: String(error?.message ?? error).slice(0,500) };
    }
}

function updateProgressArray(player,property,mutator) {
    if (!ARRAY_PROPERTIES.has(property)) return Promise.resolve({ status: "error",reason: "invalid_progress_array_property" });
    if (typeof mutator !== "function") return Promise.resolve({ status: "error",reason: "invalid_progress_mutator" });
    const loading = progressLoading.get(player.id);
    if (loading) return loading.then(() => updateProgressArray(player,property,mutator));
    if (!isProgressStateLoaded(player)) return Promise.resolve(updateLegacyProgressArray(player,property,mutator));
    return enqueueProgressUpdate(player,async() => {
        const current = progressStates.get(player.id);
        if (!current) return { status: "error",reason: "progress_state_not_loaded" };
        let previous = [];
        if (current[property] !== undefined) {
            try {
                previous = JSON.parse(current[property]);
            } catch {
                return { status: "error",reason: "progress_array_invalid" };
            }
        }
        if (!Array.isArray(previous) || previous.some(item => typeof item !== "string")) return { status: "error",reason: "progress_array_invalid" };
        const nextArray = [...previous];
        let result;
        try {
            result = mutator(nextArray);
        } catch (error) {
            return { status: "error",reason: "progress_mutator_failed",message: String(error?.message ?? error).slice(0,500) };
        }
        const normalized = [...new Set(Array.isArray(result) ? result : nextArray)];
        if (normalized.some(item => typeof item !== "string")) return { status: "error",reason: "invalid_progress_array_value" };
        if (JSON.stringify(normalized) === JSON.stringify(previous)) return { status: "ok",changed: false,value: normalized };
        const next = { ...current,[property]: JSON.stringify(normalized) };
        const saved = await persistProgressRecord(player,next);
        if (saved.status !== "ok") return saved;
        return { status: "ok",changed: true,value: normalized };
    }).catch(error => ({
        status: "error",
        reason: "progress_array_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function adjustProgressNumber(player,property,delta) {
    if (!NUMBER_PROPERTIES.has(property)) return Promise.resolve({ status: "error",reason: "invalid_progress_number_property" });
    if (!Number.isSafeInteger(delta) || delta === 0) return Promise.resolve({ status: "error",reason: "invalid_progress_delta" });
    const loading = progressLoading.get(player.id);
    if (loading) return loading.then(() => adjustProgressNumber(player,property,delta));
    if (!isProgressStateLoaded(player)) return Promise.resolve(updateLegacyProgressNumber(player,property,delta));
    return enqueueProgressUpdate(player,async() => {
        const current = progressStates.get(player.id);
        if (!current) return { status: "error",reason: "progress_state_not_loaded" };
        const before = current[property] ?? 0;
        if (typeof before !== "number" || !Number.isFinite(before) || before < 0) return { status: "error",reason: "progress_number_invalid" };
        const after = before + delta;
        if (!Number.isSafeInteger(after) || after < 0) return { status: "error",reason: "progress_number_out_of_range",before,delta };
        const next = { ...current,[property]: after };
        const saved = await persistProgressRecord(player,next);
        if (saved.status !== "ok") return saved;
        return { status: "ok",changed: true,before,after };
    }).catch(error => ({
        status: "error",
        reason: "progress_number_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function incrementProgressNumber(player,property) {
    return adjustProgressNumber(player,property,1);
}

function unloadProgressState(playerId) {
    if (typeof playerId !== "string" || playerId.length === 0) return Promise.resolve();
    const pending = progressQueues.get(playerId);
    const loading = progressLoading.get(playerId);
    return Promise.all([pending?.catch(() => undefined),loading?.catch(() => undefined)]).then(() => {
        progressStates.delete(playerId);
    });
}

export {
    ARRAY_PROPERTIES,
    NUMBER_PROPERTIES,
    adjustProgressNumber,
    getProgressArray,
    getProgressNumber,
    incrementProgressNumber,
    isProgressStateLoaded,
    loadProgressState,
    unloadProgressState,
    updateProgressArray,
    validateProgressRecord
};
