import { validateProperty } from "./migration-v4.js";

const PROPERTY_GROUPS = Object.freeze({
    stats: new Set([
        "badge:playtime_seconds",
        "badge:login_streak",
        "badge:last_login_date",
        "badge:total_login_days",
        "badge:move_distance",
        "badge:placed_blocks",
        "badge:broken_blocks",
        "badge:block_category_counts"
    ]),
    badges: new Set([
        "badge:display_order_v1",
        "badge:earned_at_v1",
        "badge:management_history_v1",
        "badge:migration_v1",
        "badge:was_operator_v1",
        "badge:rank_display"
    ]),
    progress: new Set([
        "badge:bread_collection",
        "badge:unhealthy_bread_collection_v1",
        "badge:xmas_bread_collection",
        "badge:xmas_snowman_count",
        "badge:approved_bug_reports",
        "badge:idea_adoptions",
        "badge:approved_grief_reports"
    ]),
    profile: new Set([
        "badge:public_profile",
        "badge:public_stats",
        "badge:public_ranking",
        "badge:public_badges"
    ]),
    integrations: new Set([
        "badge:discord_linked_v1",
        "badge:discord_username_v1"
    ]),
    violations: new Set([
        "server:violation_points",
        "server:violation_last_add",
        "server:violation_decay_periods",
        "server:violation_decay_check_day",
        "server:violation_record_count"
    ])
});

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function validateStringArray(value) {
    return Array.isArray(value) && value.every(item => typeof item === "string" && item.length > 0);
}

function isLegacyPropertyValue(value) {
    if (typeof value === "string" || typeof value === "boolean") return true;
    if (typeof value === "number") return Number.isFinite(value);
    return isObject(value)
        && Number.isFinite(value.x)
        && Number.isFinite(value.y)
        && Number.isFinite(value.z);
}

function validateLegacyPropertyMap(value) {
    return isObject(value) && Object.entries(value).every(([id,item]) =>
        typeof id === "string"
        && id.length > 0
        && id.length <= 128
        && isLegacyPropertyValue(item)
    );
}

function validateMigrationPayload(payload) {
    if (!isObject(payload) || payload.status !== "ok") return false;
    if (payload.format !== "badge-v4-migration-payload-v1") return false;
    if (typeof payload.playerId !== "string" || payload.playerId.length === 0) return false;
    if (!validateLegacyPropertyMap(payload.legacyProperties)) return false;
    const arrays = [
        payload.legacyTags,
        payload.badgeOwnership,
        payload.unknownBadgeTags,
        payload.rankOwnershipTags,
        payload.permissionTags,
        payload.legacyUnderscoreTags,
        payload.progressTags,
        payload.integrationTags,
        payload.unclassifiedTags
    ];
    if (!arrays.every(validateStringArray)) return false;
    if (payload.sourceWarnings !== undefined && !Array.isArray(payload.sourceWarnings)) return false;
    return true;
}

function buildPlayerRecordV4(payload) {
    if (!validateMigrationPayload(payload)) {
        return { status: "error",reason: "invalid_migration_payload" };
    }
    const rankTags = [...new Set(payload.rankOwnershipTags)];
    const records = {
        stats: {},
        badges: {
            ownedIds: [...new Set(payload.badgeOwnership)],
            rankTagsAtMigration: rankTags,
            rankState: {
                normalOrder: rankTags.filter(tag => !tag.endsWith("_locked")),
                lockedOrder: rankTags.filter(tag => tag.endsWith("_locked")),
                selectedNormal: rankTags.find(tag => !tag.endsWith("_locked")) ?? null,
                selectedLocked: rankTags.find(tag => tag.endsWith("_locked")) ?? null,
                displayEnabled: true
            },
            displayOrderLegacy: null,
            displayOrderLegacyRaw: null,
            legacyMetadata: {}
        },
        progress: {},
        profile: {},
        integrations: {
            legacyTags: [...new Set(payload.integrationTags)],
            discord: { linked: false,username: "" },
            luminote: {
                musicOff: payload.integrationTags.includes("luminote_music_off"),
                volume: (() => {
                    const tag = payload.integrationTags.find(value => value.startsWith("luminote_volume_"));
                    if (!tag) return 50;
                    const raw = Number(tag.slice("luminote_volume_".length));
                    return Number.isFinite(raw) ? Math.max(0,Math.min(100,Math.round(raw / 10) * 10)) : 50;
                })()
            }
        },
        violations: {
            recordPageCount: null,
            records: {}
        },
        legacy: {
            rawTags: [...new Set(payload.legacyTags)],
            underscoreTags: [...new Set(payload.legacyUnderscoreTags)],
            unknownBadgeTags: [...new Set(payload.unknownBadgeTags)],
            permissionTags: [...new Set(payload.permissionTags)],
            progressTags: [...new Set(payload.progressTags)],
            unclassifiedTags: [...new Set(payload.unclassifiedTags)],
            unclassifiedProperties: {},
            warnings: Array.isArray(payload.sourceWarnings) ? [...payload.sourceWarnings] : []
        }
    };
    for (const [id,value] of Object.entries(payload.legacyProperties)) {
        let group = null;
        for (const [name,keys] of Object.entries(PROPERTY_GROUPS)) {
            if (keys.has(id)) {
                group = name;
                break;
            }
        }
        if (group === "badges") {
            if (id === "badge:display_order_v1") {
                if (typeof value !== "string") return { status: "error",reason: "invalid_legacy_display_order" };
                let parsed;
                try {
                    parsed = JSON.parse(value);
                } catch {
                    return { status: "error",reason: "invalid_legacy_display_order" };
                }
                if (!validateStringArray(parsed)) return { status: "error",reason: "invalid_legacy_display_order" };
                records.badges.displayOrderLegacy = parsed;
                records.badges.displayOrderLegacyRaw = value;
            } else records.badges.legacyMetadata[id] = value;
        } else if (group === "violations") {
            if (id === "server:violation_record_count") records.violations.recordCountLegacy = value;
            else records.violations[id] = value;
        } else if (group) {
            records[group][id] = value;
        } else if (id.startsWith("server:violation_record_")) {
            const suffix = id.slice("server:violation_record_".length);
            if (!/^[1-9]\d*$/.test(suffix)) return { status: "error",reason: "invalid_violation_record_id" };
            records.violations.records[suffix] = value;
        } else {
            records.legacy.unclassifiedProperties[id] = value;
        }
    }
    const discordLinked = records.integrations["badge:discord_linked_v1"];
    const discordUsername = records.integrations["badge:discord_username_v1"];
    if (discordLinked !== undefined && typeof discordLinked !== "boolean") return { status: "error",reason: "invalid_legacy_discord_link_state" };
    if (discordUsername !== undefined && typeof discordUsername !== "string") return { status: "error",reason: "invalid_legacy_discord_username" };
    records.integrations.discord = {
        linked: discordLinked === true,
        username: discordUsername ?? ""
    };
    return {
        status: "ok",
        format: "badge-v4-player-record-v1",
        playerId: payload.playerId,
        records
    };
}

function validateStoredPropertyMap(properties) {
    if (!isObject(properties)) return false;
    for (const [id,value] of Object.entries(properties)) {
        if (validateProperty(id,value).status !== "ok") return false;
    }
    return true;
}

function validatePlayerRecordV4(record) {
    if (!isObject(record) || record.status !== "ok") return false;
    if (record.format !== "badge-v4-player-record-v1") return false;
    if (typeof record.playerId !== "string" || record.playerId.length === 0) return false;
    if (!isObject(record.records)) return false;
    const groups = ["stats","badges","progress","profile","integrations","violations","legacy"];
    if (groups.some(group => !isObject(record.records[group]))) return false;
    const { stats,badges,progress,profile,integrations,violations,legacy } = record.records;
    const integrationProperties = { ...integrations };
    delete integrationProperties.legacyTags;
    const luminote = integrationProperties.luminote;
    const discord = integrationProperties.discord;
    delete integrationProperties.luminote;
    delete integrationProperties.discord;
    if (!validateStoredPropertyMap(stats) || !validateStoredPropertyMap(progress) || !validateStoredPropertyMap(profile) || !validateStoredPropertyMap(integrationProperties)) return false;
    if (!validateStringArray(badges.ownedIds) || new Set(badges.ownedIds).size !== badges.ownedIds.length) return false;
    if (!validateStringArray(badges.rankTagsAtMigration) || new Set(badges.rankTagsAtMigration).size !== badges.rankTagsAtMigration.length) return false;
    if (badges.rankTagsAtMigration.some(tag => !tag.startsWith("rank_"))) return false;
    const rankState = badges.rankState;
    if (!isObject(rankState)) return false;
    if (!validateStringArray(rankState.normalOrder) || new Set(rankState.normalOrder).size !== rankState.normalOrder.length) return false;
    if (!validateStringArray(rankState.lockedOrder) || new Set(rankState.lockedOrder).size !== rankState.lockedOrder.length) return false;
    if (rankState.normalOrder.some(tag => !tag.startsWith("rank_") || tag.endsWith("_locked"))) return false;
    if (rankState.lockedOrder.some(tag => !tag.startsWith("rank_") || !tag.endsWith("_locked"))) return false;
    if (rankState.selectedNormal !== null && !rankState.normalOrder.includes(rankState.selectedNormal)) return false;
    if (rankState.selectedLocked !== null && !rankState.lockedOrder.includes(rankState.selectedLocked)) return false;
    if (typeof rankState.displayEnabled !== "boolean") return false;
    if (!isObject(badges.legacyMetadata) || !validateStoredPropertyMap(badges.legacyMetadata)) return false;
    if (badges.displayOrderLegacy !== null && !validateStringArray(badges.displayOrderLegacy)) return false;
    if (badges.displayOrderLegacyRaw !== null && typeof badges.displayOrderLegacyRaw !== "string") return false;
    if (badges.displayOrderLegacyRaw === null && badges.displayOrderLegacy !== null) return false;
    if (typeof badges.displayOrderLegacyRaw === "string") {
        if (validateProperty("badge:display_order_v1",badges.displayOrderLegacyRaw).status !== "ok") return false;
        let parsed;
        try {
            parsed = JSON.parse(badges.displayOrderLegacyRaw);
        } catch {
            return false;
        }
        if (JSON.stringify(parsed) !== JSON.stringify(badges.displayOrderLegacy)) return false;
    }
    if (!validateStringArray(integrations.legacyTags)) return false;
    if (luminote !== undefined && (!isObject(luminote) || typeof luminote.musicOff !== "boolean" || !Number.isInteger(luminote.volume) || luminote.volume < 0 || luminote.volume > 100 || luminote.volume % 10 !== 0)) return false;
    if (discord !== undefined && (!isObject(discord) || typeof discord.linked !== "boolean" || typeof discord.username !== "string")) return false;
    const violationProperties = { ...violations };
    delete violationProperties.records;
    delete violationProperties.recordCountLegacy;
    delete violationProperties.recordPageCount;
    if (!validateStoredPropertyMap(violationProperties)) return false;
    if (!isObject(violations.records)) return false;
    for (const [id,value] of Object.entries(violations.records)) {
        if (!/^[1-9]\d*$/.test(id) || typeof value !== "string") return false;
        if (validateProperty("server:violation_record_" + id,value).status !== "ok") return false;
    }
    const violationIndexes = Object.keys(violations.records).map(Number).sort((a,b) => a - b);
    if (violations.recordCountLegacy !== undefined) {
        if (!Number.isInteger(violations.recordCountLegacy) || violations.recordCountLegacy < 0) return false;
        if (violationIndexes.length !== violations.recordCountLegacy) return false;
        if (violationIndexes.some((index,position) => index !== position + 1)) return false;
    } else if (violationIndexes.length > 0) {
        return false;
    }
    if (violations.recordPageCount !== undefined && violations.recordPageCount !== null && (!Number.isInteger(violations.recordPageCount) || violations.recordPageCount < 0)) return false;
    for (const key of ["rawTags","underscoreTags","unknownBadgeTags","permissionTags","progressTags","unclassifiedTags"]) {
        if (!validateStringArray(legacy[key])) return false;
    }
    if (!Array.isArray(legacy.warnings) || legacy.warnings.some(warning => !isObject(warning) || typeof warning.reason !== "string")) return false;
    if (!validateStoredPropertyMap(legacy.unclassifiedProperties)) return false;
    return true;
}

export {
    buildPlayerRecordV4,
    validateMigrationPayload,
    validatePlayerRecordV4
};
