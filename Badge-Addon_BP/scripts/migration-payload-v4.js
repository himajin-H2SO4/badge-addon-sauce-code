const isPlainObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function buildMigrationPayload(snapshot,knownBadgeIds = []) {
    if (!isPlainObject(snapshot) || snapshot.status !== "ok") {
        return { status: "error",reason: "snapshot_not_validated" };
    }
    if (typeof snapshot.playerId !== "string" || snapshot.playerId.length === 0) {
        return { status: "error",reason: "invalid_player_id" };
    }
    if (!isPlainObject(snapshot.properties) || !Array.isArray(snapshot.tags)) {
        return { status: "error",reason: "invalid_snapshot_shape" };
    }
    if (!Array.isArray(knownBadgeIds) || knownBadgeIds.some(id => typeof id !== "string" || id.length === 0)) {
        return { status: "error",reason: "invalid_badge_catalog" };
    }
    const known = new Set(knownBadgeIds);
    const badgeOwnership = [];
    const unknownBadgeTags = [];
    const rankOwnershipTags = [];
    const permissionTags = [];
    const legacyUnderscoreTags = [];
    const progressTags = [];
    const integrationTags = [];
    const unclassifiedTags = [];
    const seenTags = new Set();
    for (const tag of snapshot.tags) {
        if (typeof tag !== "string" || tag.length === 0) {
            return { status: "error",reason: "invalid_tag_value" };
        }
        if (seenTags.has(tag)) continue;
        seenTags.add(tag);
        if (tag.startsWith("badge-")) {
            const badgeId = tag.slice(6);
            if (known.has(badgeId)) badgeOwnership.push(badgeId);
            else unknownBadgeTags.push(tag);
        } else if (tag === "badge_admin" || tag === "Server-Admin") {
            permissionTags.push(tag);
        } else if (tag.startsWith("badge_")) {
            legacyUnderscoreTags.push(tag);
        } else if (tag.startsWith("rank_")) {
            rankOwnershipTags.push(tag);
        } else if (/^(stamp_\d+|secret_cmd_\d+|cevent_star|cevent_stamp_\d+)$/.test(tag)) {
            progressTags.push(tag);
        } else if (tag === "luminote_installed" || tag === "luminote_music_off" || tag.startsWith("luminote_volume_")) {
            integrationTags.push(tag);
        } else {
            unclassifiedTags.push(tag);
        }
    }
    return {
        status: "ok",
        format: "badge-v4-migration-payload-v1",
        sourceVersion: "3.0.0",
        playerId: snapshot.playerId,
        legacyProperties: { ...snapshot.properties },
        legacyTags: [...seenTags],
        badgeOwnership: [...new Set(badgeOwnership)],
        unknownBadgeTags,
        rankOwnershipTags,
        permissionTags,
        legacyUnderscoreTags,
        progressTags,
        integrationTags,
        unclassifiedTags,
        sourceWarnings: Array.isArray(snapshot.warnings) ? [...snapshot.warnings] : []
    };
}

export {
    buildMigrationPayload
};
