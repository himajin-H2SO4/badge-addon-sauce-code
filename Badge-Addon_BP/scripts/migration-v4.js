const NUMBER_PROPERTIES = new Set([
    "badge:playtime_seconds",
    "badge:login_streak",
    "badge:total_login_days",
    "badge:move_distance",
    "badge:placed_blocks",
    "badge:broken_blocks",
    "badge:approved_bug_reports",
    "badge:idea_adoptions",
    "badge:approved_grief_reports",
    "badge:xmas_snowman_count",
    "server:violation_points",
    "server:violation_last_add",
    "server:violation_decay_periods",
    "server:violation_record_count"
]);

const BOOLEAN_PROPERTIES = new Set([
    "badge:migration_v1",
    "badge:was_operator_v1",
    "badge:discord_linked_v1",
    "badge:public_profile",
    "badge:public_stats",
    "badge:public_ranking",
    "badge:public_badges"
]);

const STRING_PROPERTIES = new Set([
    "badge:last_login_date",
    "badge:rank_display",
    "badge:discord_username_v1",
    "server:violation_decay_check_day"
]);

const JSON_PROPERTIES = new Set([
    "badge:display_order_v1",
    "badge:block_category_counts",
    "badge:bread_collection",
    "badge:unhealthy_bread_collection_v1",
    "badge:xmas_bread_collection",
    "badge:earned_at_v1",
    "badge:management_history_v1"
]);

const errorText = error => String(error?.message ?? error ?? "Unknown error").slice(0,500);
const isPlainObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = value => typeof value === "number" && Number.isFinite(value);
const isValidVector = value => isPlainObject(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y) && isFiniteNumber(value.z);

function parseJsonProperty(id,raw) {
    let value;
    try {
        value = JSON.parse(raw);
    } catch (error) {
        return { status: "error",reason: "invalid_json",property: id,message: errorText(error) };
    }
    if ((id === "badge:display_order_v1" || id === "badge:bread_collection" || id === "badge:unhealthy_bread_collection_v1" || id === "badge:xmas_bread_collection") && (!Array.isArray(value) || value.some(item => typeof item !== "string"))) {
        return { status: "error",reason: "invalid_structure",property: id };
    }
    if (id === "badge:earned_at_v1" && (!isPlainObject(value) || Object.values(value).some(item => !isFiniteNumber(item) || item < 0))) {
        return { status: "error",reason: "invalid_structure",property: id };
    }
    if (id === "badge:management_history_v1") {
        if (!Array.isArray(value)) return { status: "error",reason: "invalid_structure",property: id };
        for (const item of value) {
            if (!isPlainObject(item) || typeof item.type !== "string" || typeof item.admin !== "string" || typeof item.reason !== "string" || !isFiniteNumber(item.at)) {
                return { status: "error",reason: "invalid_structure",property: id };
            }
            if (item.at < 0) return { status: "error",reason: "invalid_structure",property: id };
            if (item.type === "count_adjustment") {
                if ((item.kind !== "idea" && item.kind !== "report") || !Number.isInteger(item.before) || !Number.isInteger(item.delta) || !Number.isInteger(item.after) || item.delta === 0 || item.before < 0 || item.after < 0 || item.before + item.delta !== item.after) {
                    return { status: "error",reason: "invalid_structure",property: id };
                }
            } else if (item.type === "badge_revoked") {
                if (typeof item.badgeId !== "string" || item.badgeId.length === 0) {
                    return { status: "error",reason: "invalid_structure",property: id };
                }
            } else {
                return { status: "error",reason: "unknown_history_type",property: id };
            }
        }
    }
    if (id.startsWith("server:violation_record_")) {
        const suffix = id.slice("server:violation_record_".length);
        const index = Number(suffix);
        if (!/^[1-9]\\d*$/.test(suffix) || !isPlainObject(value) || !Number.isInteger(index) || index < 1 || value.id !== index || !isFiniteNumber(value.timestamp) || value.timestamp < 0 || typeof value.action !== "string" || !Number.isInteger(value.delta) || typeof value.description !== "string" || value.description.length > 200 || typeof value.admin !== "string" || value.admin.length > 40 || !Number.isInteger(value.relatedId)) {
            return { status: "error",reason: "invalid_structure",property: id };
        }
    }
    if (id === "badge:block_category_counts") {
        if (!isPlainObject(value)) return { status: "error",reason: "invalid_structure",property: id };
        for (const kind of Object.keys(value)) {
            if (kind !== "placed" && kind !== "broken") return { status: "error",reason: "invalid_structure",property: id };
            if (!isPlainObject(value[kind])) return { status: "error",reason: "invalid_structure",property: id };
            for (const [category,count] of Object.entries(value[kind])) {
                if (!["wood","ore","plant","ground","stone","decor","other"].includes(category) || !isFiniteNumber(count) || count < 0) {
                    return { status: "error",reason: "invalid_structure",property: id };
                }
            }
        }
    }
    return { status: "ok",value };
}

function validateProperty(id,value) {
    if (NUMBER_PROPERTIES.has(id)) {
        if (!isFiniteNumber(value)) return { status: "error",reason: "type_or_value_mismatch",property: id };
        if (value < 0) return { status: "error",reason: "negative_value",property: id };
        return { status: "ok" };
    }
    if (BOOLEAN_PROPERTIES.has(id)) {
        return typeof value === "boolean" ? { status: "ok" } : { status: "error",reason: "type_mismatch",property: id };
    }
    if (STRING_PROPERTIES.has(id)) {
        return typeof value === "string" ? { status: "ok" } : { status: "error",reason: "type_mismatch",property: id };
    }
    if (id.startsWith("server:violation_record_") && !/^server:violation_record_\d+$/.test(id)) {
        return { status: "error",reason: "invalid_property_id",property: id };
    }
    if (JSON_PROPERTIES.has(id) || /^server:violation_record_\d+$/.test(id)) {
        if (typeof value !== "string") return { status: "error",reason: "type_mismatch",property: id };
        const parsed = parseJsonProperty(id,value);
        return parsed.status === "ok" ? { status: "ok" } : parsed;
    }
    if (isStoredPrimitive(value) || isValidVector(value)) return { status: "ok" };
    return { status: "error",reason: "unsupported_value_type",property: id };
}

function isStoredPrimitive(value) {
    return typeof value === "string" || typeof value === "boolean" || isFiniteNumber(value);
}

function captureLegacyState(player,knownBadgeIds = []) {
    const errors = [];
    const warnings = [];
    let propertyIds;
    let tags;
    try {
        propertyIds = player.getDynamicPropertyIds();
        if (!Array.isArray(propertyIds)) return { status: "error",reason: "invalid_property_id_list" };
    } catch (error) {
        return { status: "error",reason: "property_id_read_failed",message: errorText(error) };
    }
    try {
        tags = player.getTags();
        if (!Array.isArray(tags)) return { status: "error",reason: "invalid_tag_list" };
    } catch (error) {
        return { status: "error",reason: "tag_read_failed",message: errorText(error) };
    }
    const properties = {};
    for (const id of propertyIds) {
        if (typeof id !== "string" || id.length === 0) {
            errors.push({ reason: "invalid_property_id" });
            continue;
        }
        if (id.startsWith("badge:v4:")) continue;
        try {
            const value = player.getDynamicProperty(id);
            if (value === undefined) {
                errors.push({ reason: "property_disappeared_during_snapshot",property: id });
                continue;
            }
            const validation = validateProperty(id,value);
            if (validation.status !== "ok") errors.push(validation);
            properties[id] = value;
        } catch (error) {
            errors.push({ reason: "property_read_failed",property: id,message: errorText(error) });
        }
    }
    const recordCount = properties["server:violation_record_count"];
    const recordIndexes = Object.keys(properties)
        .filter(id => /^server:violation_record_\d+$/.test(id))
        .map(id => Number(id.slice("server:violation_record_".length)))
        .sort((a,b) => a-b);
    if (recordIndexes.length > 0 || recordCount !== undefined) {
        if (!Number.isInteger(recordCount) || recordCount < 0) {
            errors.push({ reason: "invalid_violation_record_count",property: "server:violation_record_count" });
        } else {
            const expected = [];
            for (let index = 1; index <= recordCount; index++) expected.push(index);
            const missing = expected.filter(index => !recordIndexes.includes(index));
            const orphaned = recordIndexes.filter(index => index > recordCount);
            if (missing.length > 0) errors.push({ reason: "missing_violation_records",indexes: missing });
            if (orphaned.length > 0) errors.push({ reason: "orphaned_violation_records",indexes: orphaned });
        }
    }
    const known = new Set(knownBadgeIds);
    const legacyBadgeTags = [];
    const unknownBadgeTags = [];
    const oldUnderscoreTags = [];
    const rankTags = [];
    const progressTags = [];
    const integrationTags = [];
    const permissionTags = [];
    for (const tag of tags) {
        if (tag.startsWith("badge-")) {
            const badgeId = tag.slice(6);
            if (known.has(badgeId)) legacyBadgeTags.push({ tag,badgeId });
            else unknownBadgeTags.push(tag);
        } else if (tag === "badge_admin" || tag === "Server-Admin") {
            permissionTags.push(tag);
        } else if (tag.startsWith("badge_")) {
            oldUnderscoreTags.push(tag);
        } else if (tag.startsWith("rank_")) {
            rankTags.push(tag);
        } else if (/^(stamp_\d+|secret_cmd_\d+|cevent_star|cevent_stamp_\d+)$/.test(tag)) {
            progressTags.push(tag);
        } else if (tag === "luminote_installed" || tag === "luminote_music_off" || tag.startsWith("luminote_volume_")) {
            integrationTags.push(tag);
        }
    }
    let byteCount = null;
    try {
        const measured = player.getDynamicPropertyTotalByteCount();
        if (isFiniteNumber(measured) && measured >= 0) byteCount = measured;
        else warnings.push({ reason: "invalid_storage_byte_count" });
    } catch (error) {
        warnings.push({ reason: "storage_byte_count_unavailable",message: errorText(error) });
    }
    return {
        status: errors.length === 0 ? "ok" : "error",
        reason: errors.length === 0 ? undefined : "legacy_snapshot_validation_failed",
        playerId: player.id,
        propertyCount: Object.keys(properties).length,
        tagCount: tags.length,
        byteCount,
        properties,
        tags: [...tags],
        legacyBadgeTags,
        unknownBadgeTags,
        oldUnderscoreTags,
        rankTags,
        progressTags,
        integrationTags,
        permissionTags,
        warnings,
        errors
    };
}

export {
    captureLegacyState,
    parseJsonProperty,
    validateProperty
};
