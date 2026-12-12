import { readJson,writeJson } from "./storage-v4.js";
import { captureLegacyState } from "./migration-v4.js";
import { buildMigrationPayload } from "./migration-payload-v4.js";
import { buildPlayerRecordV4,validatePlayerRecordV4 } from "./player-record-v4.js";
import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const MIGRATION_STATE_PROPERTY = "badge:v4:migration_state";
const MIGRATION_STATE_SCHEMA = "badge-v4-migration-state-v1";
const RECORD_GROUPS = ["stats","badges","progress","profile","integrations","violations","legacy"];
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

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

function readAllPlayerRecords(player) {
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

async function finishMigrationCleanup(player) {
    const verified = readAllPlayerRecords(player);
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

async function buildAndWriteLegacyRecords(player,knownBadgeIds) {
    const snapshot = captureLegacyState(player,knownBadgeIds);
    if (snapshot.status !== "ok") return { status: "error",reason: "legacy_snapshot_failed",detail: snapshot };
    const payload = buildMigrationPayload(snapshot,knownBadgeIds);
    if (payload.status !== "ok") return { status: "error",reason: "migration_payload_failed",detail: payload };
    const record = buildPlayerRecordV4(payload);
    if (!validatePlayerRecordV4(record)) return { status: "error",reason: "new_player_record_validation_failed" };
    for (const group of RECORD_GROUPS) {
        const written = await writePlayerRecord(player,group,record.records[group],isObject);
        if (written.status !== "ok") {
            return { status: "error",reason: "player_record_write_failed",group,detail: written };
        }
    }
    const verified = readAllPlayerRecords(player);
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

async function runLegacyMigrationV4(player,knownBadgeIds = []) {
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
        if (marker.value.stage === "cleanup_pending") return finishMigrationCleanup(player);
    }
    const existing = readAllPlayerRecords(player);
    if (existing.status === "error" && marker.status === "missing") {
        return { status: "error",reason: "existing_v4_records_unresolved",detail: existing };
    }
    if (marker.status === "missing" && existing.status === "ok") {
        const pending = await writeMigrationState(player,"cleanup_pending");
        if (pending.status !== "ok") return { status: "error",reason: "migration_pending_marker_failed",detail: pending };
        return finishMigrationCleanup(player);
    }
    if (marker.status === "missing" && existing.status === "missing") {
        const writing = await writeMigrationState(player,"writing");
        if (writing.status !== "ok") return { status: "error",reason: "migration_writing_marker_failed",detail: writing };
    }
    const built = await buildAndWriteLegacyRecords(player,knownBadgeIds);
    if (built.status !== "ok") return built;
    const pending = await writeMigrationState(player,"cleanup_pending");
    if (pending.status !== "ok") return { status: "error",reason: "migration_pending_marker_failed",detail: pending };
    return finishMigrationCleanup(player);
}

export {
    MIGRATION_STATE_PROPERTY,
    RECORD_GROUPS,
    readAllPlayerRecords,
    runLegacyMigrationV4,
    validateMigrationState
};
