import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const PROFILE_VISIBILITY_PROPERTIES = Object.freeze({
    profile: "badge:public_profile",
    stats: "badge:public_stats",
    ranking: "badge:public_ranking",
    badges: "badge:public_badges"
});

const profileStates = new Map();
const profileQueues = new Map();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function validateProfileRecord(record) {
    if (!isObject(record)) return false;
    for (const property of Object.values(PROFILE_VISIBILITY_PROPERTIES)) {
        if (Object.prototype.hasOwnProperty.call(record,property) && typeof record[property] !== "boolean") return false;
    }
    return true;
}

function enqueueProfileUpdate(player,task) {
    const playerId = player.id;
    const previous = profileQueues.get(playerId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    profileQueues.set(playerId,current);
    return current.finally(() => {
        if (profileQueues.get(playerId) === current) profileQueues.delete(playerId);
    });
}

async function loadProfileState(player) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) return { status: "error",reason: "invalid_player" };
    const pending = profileQueues.get(player.id);
    if (pending) await pending.catch(() => undefined);
    const result = readPlayerRecord(player,"profile",validateProfileRecord);
    if (result.status !== "ok") {
        profileStates.delete(player.id);
        return { status: "error",reason: "profile_record_unavailable",detail: result };
    }
    profileStates.set(player.id,{ ...result.value });
    return { status: "ok" };
}

function isProfileStateLoaded(player) {
    return Boolean(player && typeof player.id === "string" && profileStates.has(player.id));
}

function getProfileVisibility(player,key) {
    const property = PROFILE_VISIBILITY_PROPERTIES[key];
    if (!property || !isProfileStateLoaded(player)) return false;
    const record = profileStates.get(player.id);
    const value = record[property];
    if (value === undefined) return true;
    return typeof value === "boolean" ? value : false;
}

function setProfileVisibility(player,key,value) {
    const property = PROFILE_VISIBILITY_PROPERTIES[key];
    if (!property) return Promise.resolve({ status: "error",reason: "invalid_visibility_key" });
    if (typeof value !== "boolean") return Promise.resolve({ status: "error",reason: "invalid_visibility_value" });
    if (!isProfileStateLoaded(player)) return Promise.resolve({ status: "error",reason: "profile_state_not_loaded" });
    return enqueueProfileUpdate(player,async() => {
        const current = profileStates.get(player.id);
        if (!current) return { status: "error",reason: "profile_state_not_loaded" };
        if (current[property] === value) return { status: "ok",changed: false };
        const next = { ...current,[property]: value };
        const written = await writePlayerRecord(player,"profile",next,validateProfileRecord);
        if (written.status !== "ok") return { status: "error",reason: "profile_record_write_failed",detail: written };
        const verified = readPlayerRecord(player,"profile",validateProfileRecord);
        if (verified.status !== "ok" || verified.value[property] !== value) {
            return { status: "error",reason: "profile_record_verification_failed",detail: verified };
        }
        profileStates.set(player.id,{ ...verified.value });
        return { status: "ok",changed: true,value };
    }).catch(error => ({
        status: "error",
        reason: "profile_visibility_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function unloadProfileState(playerId) {
    if (typeof playerId !== "string" || playerId.length === 0) return Promise.resolve();
    const pending = profileQueues.get(playerId);
    if (!pending) {
        profileStates.delete(playerId);
        return Promise.resolve();
    }
    return pending.catch(() => undefined).then(() => {
        profileStates.delete(playerId);
    });
}

export {
    PROFILE_VISIBILITY_PROPERTIES,
    getProfileVisibility,
    isProfileStateLoaded,
    loadProfileState,
    setProfileVisibility,
    unloadProfileState,
    validateProfileRecord
};
