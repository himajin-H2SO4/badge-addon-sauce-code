const SCHEMA_VERSION = 1;
const MAX_RECORD_BYTES = 24000;
const MAX_BADGE_IDS = 2000;
const MAX_HISTORY_ENTRIES = 500;
const MAX_PROGRESS_ITEMS = 5000;
const MAX_VIOLATION_RECORDS = 500;

const RECORD_IDS = Object.freeze({
    meta: "badge:v4:meta",
    stats: "badge:v4:stats",
    badges: "badge:v4:badges",
    profile: "badge:v4:profile",
    progress: "badge:v4:progress",
    discord: "badge:v4:discord",
    violations: "badge:v4:violations",
    integration: "badge:v4:integration"
});

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isString = value => typeof value === "string";
const isBoolean = value => typeof value === "boolean";
const isFiniteNumber = value => typeof value === "number" && Number.isFinite(value);
const isNonNegativeNumber = value => isFiniteNumber(value) && value >= 0;
const isNonNegativeInteger = value => Number.isSafeInteger(value) && value >= 0;
const isStringArray = value => Array.isArray(value) && value.length <= MAX_PROGRESS_ITEMS && value.every(isString);
const isTimestampMap = value => isObject(value) && Object.values(value).every(isNonNegativeNumber);

function isManagementHistory(value) {
    if (!Array.isArray(value) || value.length > MAX_HISTORY_ENTRIES) return false;
    return value.every(item => {
        if (!isObject(item) || !isString(item.type) || !isString(item.admin) || !isString(item.reason) || !isNonNegativeNumber(item.at)) return false;
        if (item.type === "count_adjustment") {
            return (item.kind === "idea" || item.kind === "report") && Number.isSafeInteger(item.before) && Number.isSafeInteger(item.delta) && Number.isSafeInteger(item.after) && item.delta !== 0 && item.before >= 0 && item.after >= 0 && item.before + item.delta === item.after;
        }
        if (item.type === "badge_revoked") return isString(item.badgeId) && item.badgeId.length > 0;
        return false;
    });
}

function isMetaRecord(value) {
    return isObject(value) && value.schemaVersion === SCHEMA_VERSION && isNonNegativeInteger(value.revision) && (value.migrationStatus === "pending" || value.migrationStatus === "in_progress" || value.migrationStatus === "verified") && isString(value.playerId) && value.playerId.length > 0 && isNonNegativeNumber(value.updatedAt);
}

function isStatsRecord(value) {
    return isObject(value) && isNonNegativeNumber(value.playtimeSeconds) && isNonNegativeInteger(value.loginStreak) && (value.lastLoginDate === null || isString(value.lastLoginDate)) && isNonNegativeInteger(value.totalLoginDays) && isNonNegativeNumber(value.moveDistance) && isNonNegativeNumber(value.placedBlocks) && isNonNegativeNumber(value.brokenBlocks) && isNonNegativeNumber(value.approvedBugReports) && isNonNegativeNumber(value.ideaAdoptions) && isNonNegativeNumber(value.approvedGriefReports) && isNonNegativeNumber(value.xmasSnowmanCount) && isObject(value.blockCategoryCounts);
}

function isBadgeRecord(value) {
    return isObject(value) && Array.isArray(value.ownedIds) && value.ownedIds.length <= MAX_BADGE_IDS && value.ownedIds.every(id => isString(id) && id.length > 0) && new Set(value.ownedIds).size === value.ownedIds.length && isTimestampMap(value.acquiredAt) && isStringArray(value.displayOrder) && isBoolean(value.wasOperator) && isManagementHistory(value.managementHistory);
}

function isProfileRecord(value) {
    return isObject(value) && isBoolean(value.publicProfile) && isBoolean(value.publicStats) && isBoolean(value.publicRanking) && isBoolean(value.publicBadges) && isBoolean(value.rankDisplay) && isBoolean(value.badgeDisplay) && (value.selectedNormalRank === null || isString(value.selectedNormalRank)) && (value.selectedLockedRank === null || isString(value.selectedLockedRank)) && isStringArray(value.normalRankOrder) && isStringArray(value.lockedRankOrder);
}

function isProgressRecord(value) {
    return isObject(value) && isStringArray(value.breadCollection) && isStringArray(value.unhealthyBreadCollection) && isStringArray(value.xmasBreadCollection) && isStringArray(value.stampTags) && isStringArray(value.secretCmdTags) && isStringArray(value.xmasEventTags);
}

function isDiscordRecord(value) {
    return isObject(value) && isBoolean(value.linked) && isString(value.username);
}

function isIntegrationRecord(value) {\n    return isObject(value) && isBoolean(value.installed) && isBoolean(value.musicOff) && (value.volume === null || (isNonNegativeInteger(value.volume) && value.volume <= 100));\n}\n\nfunction isViolationsRecord(value) {
    return isObject(value) && isNonNegativeInteger(value.points) && isNonNegativeNumber(value.lastAdd) && isNonNegativeInteger(value.decayPeriods) && (value.decayCheckDay === null || isString(value.decayCheckDay)) && isNonNegativeInteger(value.recordCount) && value.recordCount <= MAX_VIOLATION_RECORDS;
}

const VALIDATORS = Object.freeze({
    meta: isMetaRecord,
    stats: isStatsRecord,
    badges: isBadgeRecord,
    profile: isProfileRecord,
    progress: isProgressRecord,
    discord: isDiscordRecord,
    violations: isViolationsRecord
});

function validateRecord(kind,value) {
    const validator = VALIDATORS[kind];
    if (!validator) return { status: "error",reason: "unknown_record_kind" };
    if (!isObject(value) || value.schemaVersion !== SCHEMA_VERSION || !isNonNegativeInteger(value.revision) || !isObject(value.data)) {
        return { status: "error",reason: "invalid_record_envelope" };
    }
    if (!validator(value.data)) return { status: "error",reason: "invalid_record_data" };
    return { status: "ok" };
}

function createRecord(kind,data,revision = 0) {
    if (!VALIDATORS[kind] || !isNonNegativeInteger(revision)) return { status: "error",reason: "invalid_record_input" };
    const record = { schemaVersion: SCHEMA_VERSION,revision,data };
    if (!VALIDATORS[kind](data)) return { status: "error",reason: "invalid_record_data" };
    let serialized;
    try {
        serialized = JSON.stringify(record);
    } catch {
        return { status: "error",reason: "serialization_failed" };
    }
    if (typeof serialized !== "string") return { status: "error",reason: "serialization_failed" };
    let bytes = 0;
    for (let i = 0; i < serialized.length; i++) {
        const code = serialized.charCodeAt(i);
        if (code <= 0x7f) bytes++;
        else if (code <= 0x7ff) bytes += 2;
        else if (code >= 0xd800 && code <= 0xdbff && i + 1 < serialized.length && serialized.charCodeAt(i + 1) >= 0xdc00 && serialized.charCodeAt(i + 1) <= 0xdfff) {
            bytes += 4;
            i++;
        } else bytes += 3;
    }
    if (bytes > MAX_RECORD_BYTES) return { status: "error",reason: "record_too_large",bytes,maxBytes: MAX_RECORD_BYTES };
    return { status: "ok",record,serialized,bytes };
}

export {
    MAX_RECORD_BYTES,
    MAX_VIOLATION_RECORDS,
    RECORD_IDS,
    SCHEMA_VERSION,
    createRecord,
    validateRecord
};
