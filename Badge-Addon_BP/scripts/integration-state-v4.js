import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const DEFAULT_LUMINOTE_VOLUME = 50;
const integrationStates = new Map();
const integrationQueues = new Map();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function validateLegacyIntegrationRecord(record) {
    return isObject(record)
        && Array.isArray(record.legacyTags)
        && record.legacyTags.every(tag => typeof tag === "string" && tag.length > 0);
}

function validateIntegrationRecord(record) {
    return validateLegacyIntegrationRecord(record)
        && isObject(record.luminote)
        && typeof record.luminote.musicOff === "boolean"
        && Number.isInteger(record.luminote.volume)
        && record.luminote.volume >= 0
        && record.luminote.volume <= 100
        && record.luminote.volume % 10 === 0;
}

function getLegacyLuminoteSettings(tags) {
    const volumeTag = tags.find(tag => tag.startsWith("luminote_volume_"));
    const rawVolume = volumeTag ? Number(volumeTag.slice("luminote_volume_".length)) : DEFAULT_LUMINOTE_VOLUME;
    const volume = Number.isFinite(rawVolume) ? Math.max(0,Math.min(100,Math.round(rawVolume / 10) * 10)) : DEFAULT_LUMINOTE_VOLUME;
    return {
        musicOff: tags.includes("luminote_music_off"),
        volume
    };
}

function enqueueIntegrationUpdate(player,task) {
    const playerId = player.id;
    const previous = integrationQueues.get(playerId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    integrationQueues.set(playerId,current);
    return current.finally(() => {
        if (integrationQueues.get(playerId) === current) integrationQueues.delete(playerId);
    });
}

async function loadIntegrationState(player) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) return { status: "error",reason: "invalid_player" };
    const pending = integrationQueues.get(player.id);
    if (pending) await pending.catch(() => undefined);
    const result = readPlayerRecord(player,"integrations",validateLegacyIntegrationRecord);
    if (result.status !== "ok") {
        integrationStates.delete(player.id);
        return { status: "error",reason: "integration_record_unavailable",detail: result };
    }
    let value = result.value;
    if (!Object.prototype.hasOwnProperty.call(value,"luminote")) {
        value = { ...value,luminote: getLegacyLuminoteSettings(value.legacyTags) };
        const upgraded = await writePlayerRecord(player,"integrations",value,validateIntegrationRecord);
        if (upgraded.status !== "ok") {
            integrationStates.delete(player.id);
            return { status: "error",reason: "integration_record_upgrade_failed",detail: upgraded };
        }
        const verified = readPlayerRecord(player,"integrations",validateIntegrationRecord);
        if (verified.status !== "ok") {
            integrationStates.delete(player.id);
            return { status: "error",reason: "integration_record_upgrade_verification_failed",detail: verified };
        }
        value = verified.value;
    } else if (!validateIntegrationRecord(value)) {
        integrationStates.delete(player.id);
        return { status: "error",reason: "integration_record_invalid_luminote_data" };
    }
    integrationStates.set(player.id,JSON.parse(JSON.stringify(value)));
    return { status: "ok" };
}

function isIntegrationStateLoaded(player) {
    return Boolean(player && typeof player.id === "string" && integrationStates.has(player.id));
}

function getLuminoteMusicOff(player) {
    if (!isIntegrationStateLoaded(player)) return false;
    return integrationStates.get(player.id).luminote.musicOff;
}

function getLuminoteVolume(player) {
    if (!isIntegrationStateLoaded(player)) return DEFAULT_LUMINOTE_VOLUME;
    return integrationStates.get(player.id).luminote.volume;
}

function updateLuminoteSetting(player,field,value) {
    if (!isIntegrationStateLoaded(player)) return Promise.resolve({ status: "error",reason: "integration_state_not_loaded" });
    if (field === "musicOff" && typeof value !== "boolean") return Promise.resolve({ status: "error",reason: "invalid_music_setting" });
    if (field === "volume" && (!Number.isInteger(value) || value < 0 || value > 100 || value % 10 !== 0)) return Promise.resolve({ status: "error",reason: "invalid_volume" });
    return enqueueIntegrationUpdate(player,async() => {
        const current = integrationStates.get(player.id);
        if (!current) return { status: "error",reason: "integration_state_not_loaded" };
        if (current.luminote[field] === value) return { status: "ok",changed: false,value };
        const next = JSON.parse(JSON.stringify(current));
        next.luminote[field] = value;
        const written = await writePlayerRecord(player,"integrations",next,validateIntegrationRecord);
        if (written.status !== "ok") return { status: "error",reason: "integration_record_write_failed",detail: written };
        const verified = readPlayerRecord(player,"integrations",validateIntegrationRecord);
        if (verified.status !== "ok" || verified.value.luminote[field] !== value) {
            return { status: "error",reason: "integration_record_verification_failed",detail: verified };
        }
        integrationStates.set(player.id,JSON.parse(JSON.stringify(verified.value)));
        return { status: "ok",changed: true,value };
    }).catch(error => ({
        status: "error",
        reason: "integration_setting_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function setLuminoteMusicOff(player,value) {
    return updateLuminoteSetting(player,"musicOff",value);
}

function setLuminoteVolume(player,value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return Promise.resolve({ status: "error",reason: "invalid_volume" });
    const normalized = Math.max(0,Math.min(100,Math.round(numeric / 10) * 10));
    return updateLuminoteSetting(player,"volume",normalized);
}

function unloadIntegrationState(playerId) {
    if (typeof playerId !== "string" || playerId.length === 0) return Promise.resolve();
    const pending = integrationQueues.get(playerId);
    if (!pending) {
        integrationStates.delete(playerId);
        return Promise.resolve();
    }
    return pending.catch(() => undefined).then(() => {
        integrationStates.delete(playerId);
    });
}

export {
    DEFAULT_LUMINOTE_VOLUME,
    getLuminoteMusicOff,
    getLuminoteVolume,
    loadIntegrationState,
    setLuminoteMusicOff,
    setLuminoteVolume,
    unloadIntegrationState,
    validateIntegrationRecord
};
