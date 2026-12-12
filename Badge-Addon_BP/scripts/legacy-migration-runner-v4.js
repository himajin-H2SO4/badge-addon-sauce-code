import { readJson,writeJson } from "./storage-v4.js";
import { captureLegacyState } from "./migration-v4.js";
import { buildMigrationPayload } from "./migration-payload-v4.js";
import { buildPlayerRecordV4,validatePlayerRecordV4 } from "./player-record-v4.js";
import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const MIGRATION_STATE_PROPERTY = "badge:v4:migration_state";
const MIGRATION_STATE_SCHEMA = "badge-v4-migration-state-v1";
const VIOLATION_PAGE_SCHEMA = "badge-v4-violation-page-v1";
const MAX_VIOLATION_RECORDS_PER_PAGE = 64;
const MAX_VIOLATION_PAGES = 10000;
const RECORD_GROUPS = ["stats","badges","progress","profile","integrations","violations","legacy"];
let migrationQueue = Promise.resolve();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function violationPageId(index) {
    return "violations_" + String(index).padStart(6,"0");
}

function validateViolationPage(value,expectedIndex) {
    if (!isObject(value) || value.schema !== VIOLATION_PAGE_SCHEMA || value.pageIndex !== expectedIndex) return false;
    if (!Array.isArray(value.entries) || value.entries.length > MAX_VIOLATION_RECORDS_PER_PAGE) return false;
    const seen = new Set();
    for (const entry of value.entries) {
        if (!isObject(entry) || typeof entry.id !== "string" || !/^[1-9]\d*$/.test(entry.id) || typeof entry.value !== "string" || seen.has(entry.id)) return false;
        try {
            if (!isObject(JSON.parse(entry.value))) return false;
        } catch {
            return false;
        }
        seen.add(entry.id);
    }
    return true;
}

function validateMigrationState(value) {
    return isObject(value)
        && value.schema === MIGRATION_STATE_SCHEMA
        && typeof value.playerId === "string"
        && value.playerId.length > 0
        && value.sourceVersion === "3.0.0"
        && (value.stage === "writing" || value.stage === "cleanup_pending" || value.stage === "complete")
        && Number.isFinite(value.updatedAt)
        && value.updatedAt >= 0;
}

async function readAllPlayerRecords(player,yieldTick = async() => {}) {
    const records = {};
    let presentCount = 0;
    for (const group of RECORD_GROUPS) {
        const result = readPlayerRecord(player,group,isObject);
        if (result.status === "error") {
            return { status: "error",reason: "player_record_read_failed",group,detail: result };
        }
        if (result.status === "ok") {
            records[group] = result.value;
            presentCount++;
        } else if (result.status !== "missing") {
            return { status: "error",reason: "unexpected_player_record_status",group,detail: result };
        }
    }
    if (presentCount === 0) return { status: "missing" };
    if (presentCount !== RECORD_GROUPS.length) {
        return { status: "error",reason: "partial_player_record_set",presentCount,expectedCount: RECORD_GROUPS.length };
    }
    const violations = records.violations;
    if (!Number.isInteger(violations.recordPageCount) || violations.recordPageCount < 0 || violations.recordPageCount > MAX_VIOLATION_PAGES) {
        return { status: "error",reason: "invalid_violation_page_count" };
    }
    const mergedRecords = { ...violations.records };
    for (let pageIndex = 0; pageIndex < violations.recordPageCount; pageIndex++) {
        const pageResult = readPlayerRecord(player,violationPageId(pageIndex),value => validateViolationPage(value,pageIndex));
        if (pageResult.status !== "ok") {
            return { status: "error",reason: "violation_page_read_failed",pageIndex,detail: pageResult };
        }
        for (const entry of pageResult.value.entries) {
            if (Object.prototype.hasOwnProperty.call(mergedRecords,entry.id)) {
                return { status: "error",reason: "duplicate_violation_record_index",index: entry.id };
            }
            mergedRecords[entry.id] = entry.value;
        }
        if (yieldTick && (pageIndex + 1) % 32 === 0) await yieldTick();
    }
    violations.records = mergedRecords;
    const record = {
        status: "ok",
        format: "badge-v4-player-record-v1",
        playerId: player.id,
        records
    };
    if (!validatePlayerRecordV4(record)) return { status: "error",reason: "player_record_set_validation_failed" };
    return { status: "ok",record };
}

async function writeMigrationState(player,stage) {
    const state = {
        schema: MIGRATION_STATE_SCHEMA,
        playerId: player.id,
        sourceVersion: "3.0.0",
        stage,
        updatedAt: Date.now()
    };
    const written = await writeJson(player,MIGRATION_STATE_PROPERTY,state,validateMigrationState);
    if (written.status !== "ok") return written;
    const verified = readJson(player,MIGRATION_STATE_PROPERTY,validateMigrationState);
    if (verified.status !== "ok" || verified.value.playerId !== player.id || verified.value.stage !== stage) {
        return { status: "error",reason: "migration_state_verification_failed",detail: verified };
    }
    return { status: "ok",value: verified.value };
}

function removeMigratedBadgeTags(player,ownedIds) {
    for (const badgeId of ownedIds) {
        const tag = "badge-" + badgeId;
        try {
            if (!player.hasTag(tag)) continue;
            const removed = player.removeTag(tag);
            if (removed === false || player.hasTag(tag)) {
                return { status: "error",reason: "legacy_badge_tag_removal_failed",tag };
            }
        } catch (error) {
            return { status: "error",reason: "legacy_badge_tag_removal_failed",tag,message: String(error?.message ?? error).slice(0,500) };
        }
    }
    return { status: "ok" };
}

async function finishMigrationCleanup(player,yieldTick) {
    const verified = await readAllPlayerRecords(player,yieldTick);
    if (verified.status !== "ok") return { status: "error",reason: "migration_records_not_verified",detail: verified };
    const removed = removeMigratedBadgeTags(player,verified.record.records.badges.ownedIds);
    if (removed.status !== "ok") return removed;
    const completed = await writeMigrationState(player,"complete");
    if (completed.status !== "ok") return { status: "error",reason: "migration_complete_marker_failed",detail: completed };
    return {
        status: "ok",
        stage: "complete",
        migratedBadgeCount: verified.record.records.badges.ownedIds.length,
        retainedUnknownBadgeTagCount: verified.record.records.legacy.unknownBadgeTags.length
    };
}

function createViolationPages(record) {
    const entries = Object.entries(record.records.violations.records).sort((a,b) => Number(a[0]) - Number(b[0]));
    const pages = [];
    for (let offset = 0; offset < entries.length; offset += MAX_VIOLATION_RECORDS_PER_PAGE) {
        const pageIndex = pages.length;
        pages.push({
            id: violationPageId(pageIndex),
            value: {
                schema: VIOLATION_PAGE_SCHEMA,
                pageIndex,
                entries: entries.slice(offset,offset + MAX_VIOLATION_RECORDS_PER_PAGE).map(([id,value]) => ({ id,value }))
            }
        });
    }
    if (pages.length > MAX_VIOLATION_PAGES) return { status: "error",reason: "too_many_violation_pages" };
    record.records.violations.recordPageCount = pages.length;
    return { status: "ok",pages };
}

async function buildAndWriteLegacyRecords(player,knownBadgeIds,yieldTick) {
    const snapshot = captureLegacyState(player,knownBadgeIds);
    if (snapshot.status !== "ok") return { status: "error",reason: "legacy_snapshot_failed",detail: snapshot };
    const payload = buildMigrationPayload(snapshot,knownBadgeIds);
    if (payload.status !== "ok") return { status: "error",reason: "migration_payload_failed",detail: payload };
    const record = buildPlayerRecordV4(payload);
    if (!validatePlayerRecordV4(record)) return { status: "error",reason: "new_player_record_validation_failed" };
    const pageResult = createViolationPages(record);
    if (pageResult.status !== "ok") return pageResult;
    for (let index = 0; index < pageResult.pages.length; index++) {
        const page = pageResult.pages[index];
        const written = await writePlayerRecord(player,page.id,page.value,value => validateViolationPage(value,page.value.pageIndex));
        if (written.status !== "ok") {
            return { status: "error",reason: "violation_page_write_failed",pageId: page.id,detail: written };
        }
        if (yieldTick && (index + 1) % 8 === 0) await yieldTick();
    }
    const groupsForStorage = {
        ...record.records,
        violations: {
            ...record.records.violations,
            records: {}
        }
    };
    for (const group of RECORD_GROUPS) {
        const written = await writePlayerRecord(player,group,groupsForStorage[group],isObject);
        if (written.status !== "ok") {
            return { status: "error",reason: "player_record_write_failed",group,detail: written };
        }
    }
    const verified = await readAllPlayerRecords(player,yieldTick);
    if (verified.status !== "ok") {
        return { status: "error",reason: "player_record_set_verification_failed",detail: verified };
    }
    for (const group of RECORD_GROUPS) {
        if (JSON.stringify(verified.record.records[group]) !== JSON.stringify(record.records[group])) {
            return { status: "error",reason: "player_record_content_mismatch",group };
        }
    }
    return { status: "ok",record: verified.record };
}

async function runLegacyMigrationUnlocked(player,knownBadgeIds = [],yieldTick = async() => {}) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) {
        return { status: "error",reason: "invalid_player" };
    }
    if (!Array.isArray(knownBadgeIds) || knownBadgeIds.some(id => typeof id !== "string" || id.length === 0)) {
        return { status: "error",reason: "invalid_badge_catalog" };
    }
    const marker = readJson(player,MIGRATION_STATE_PROPERTY,validateMigrationState);
    if (marker.status === "error") {
        return { status: "error",reason: "migration_marker_unreadable",detail: marker };
    }
    if (marker.status === "ok") {
        if (marker.value.playerId !== player.id) return { status: "error",reason: "migration_marker_player_mismatch" };
        if (marker.value.stage === "complete") return { status: "ok",reason: "already_migrated" };
        if (marker.value.stage === "cleanup_pending") return finishMigrationCleanup(player,yieldTick);
    }
    const existing = await readAllPlayerRecords(player,yieldTick);
    if (existing.status === "error" && marker.status === "missing") {
        return { status: "error",reason: "existing_v4_records_unresolved",detail: existing };
    }
    if (marker.status === "missing" && existing.status === "ok") {
        const pending = await writeMigrationState(player,"cleanup_pending");
        if (pending.status !== "ok") return { status: "error",reason: "migration_pending_marker_failed",detail: pending };
        return finishMigrationCleanup(player,yieldTick);
    }
    if (marker.status === "missing" && existing.status === "missing") {
        const writing = await writeMigrationState(player,"writing");
        if (writing.status !== "ok") return { status: "error",reason: "migration_writing_marker_failed",detail: writing };
    }
    const built = await buildAndWriteLegacyRecords(player,knownBadgeIds,yieldTick);
    if (built.status !== "ok") return built;
    const pending = await writeMigrationState(player,"cleanup_pending");
    if (pending.status !== "ok") return { status: "error",reason: "migration_pending_marker_failed",detail: pending };
    return finishMigrationCleanup(player,yieldTick);
}

function runLegacyMigrationV4(player,knownBadgeIds = [],yieldTick = async() => {}) {
    const current = migrationQueue.catch(() => undefined).then(() => runLegacyMigrationUnlocked(player,knownBadgeIds,yieldTick));
    migrationQueue = current.catch(() => undefined).then(() => yieldTick()).catch(() => undefined);
    return current;
}

export {
    MAX_VIOLATION_RECORDS_PER_PAGE,
    MIGRATION_STATE_PROPERTY,
    RECORD_GROUPS,
    readAllPlayerRecords,
    runLegacyMigrationV4,
    validateMigrationState
};
