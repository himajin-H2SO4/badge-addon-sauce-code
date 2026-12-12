import { ADMIN_TAG } from "./config.js";
import { getBadgeRecord,updateBadgeRecord } from "./badge-state-v4.js";

function isRankTag(tag) {
    if (typeof tag !== "string" || !tag.startsWith("rank_")) return false;
    const value = tag.slice(5);
    return value.length > 0 && value !== "_locked" && !value.startsWith("_");
}

function readRankTags(player) {
    try {
        const tags = player.getTags().filter(isRankTag);
        return {
            status: "ok",
            all: [...new Set(tags)],
            normal: [...new Set(tags.filter(tag => !tag.endsWith("_locked")))],
            locked: [...new Set(tags.filter(tag => tag.endsWith("_locked")))]
        };
    } catch (error) {
        return {
            status: "error",
            reason: "rank_tag_read_failed",
            message: String(error?.message ?? error).slice(0,500)
        };
    }
}

function syncRankState(player) {
    if (!player || typeof player.id !== "string") return Promise.resolve({ status: "error",reason: "invalid_player" });
    const tagResult = readRankTags(player);
    if (tagResult.status !== "ok") return Promise.resolve(tagResult);
    return updateBadgeRecord(player,record => {
        const state = record.rankState;
        const normalSet = new Set(tagResult.normal);
        const lockedSet = new Set(tagResult.locked);
        const nextNormal = state.normalOrder.filter(tag => normalSet.has(tag));
        const nextLocked = state.lockedOrder.filter(tag => lockedSet.has(tag));
        for (const tag of tagResult.normal) {
            if (!nextNormal.includes(tag)) nextNormal.push(tag);
        }
        for (const tag of tagResult.locked) {
            if (!nextLocked.includes(tag)) nextLocked.push(tag);
        }
        const nextSelectedNormal = state.selectedNormal && normalSet.has(state.selectedNormal)
            ? state.selectedNormal
            : nextNormal[0] ?? null;
        const nextSelectedLocked = state.selectedLocked && lockedSet.has(state.selectedLocked)
            ? state.selectedLocked
            : nextLocked[0] ?? null;
        const changed = JSON.stringify(nextNormal) !== JSON.stringify(state.normalOrder)
            || JSON.stringify(nextLocked) !== JSON.stringify(state.lockedOrder)
            || nextSelectedNormal !== state.selectedNormal
            || nextSelectedLocked !== state.selectedLocked;
        if (!changed) return false;
        state.normalOrder = nextNormal;
        state.lockedOrder = nextLocked;
        state.selectedNormal = nextSelectedNormal;
        state.selectedLocked = nextSelectedLocked;
        return true;
    });
}

function getRankState(player) {
    return getBadgeRecord(player)?.rankState ?? null;
}

function getSelectedRank(player) {
    const state = getRankState(player);
    if (!state) return null;
    const tags = readRankTags(player);
    if (tags.status !== "ok") return state.selectedLocked ?? state.selectedNormal ?? null;
    if (tags.locked.length > 0) {
        if (state.selectedLocked && tags.locked.includes(state.selectedLocked)) return state.selectedLocked;
        return state.lockedOrder.find(tag => tags.locked.includes(tag)) ?? tags.locked[0] ?? null;
    }
    if (state.selectedNormal && tags.normal.includes(state.selectedNormal)) return state.selectedNormal;
    return state.normalOrder.find(tag => tags.normal.includes(tag)) ?? tags.normal[0] ?? null;
}

function getDisplayedRank(player) {
    const state = getRankState(player);
    if (!state || !state.displayEnabled) return null;
    return getSelectedRank(player);
}
function setRankDisplayEnabled(player,enabled) {
    if (typeof enabled !== "boolean") return Promise.resolve({ status: "error",reason: "invalid_display_setting" });
    return updateBadgeRecord(player,record => {
        if (record.rankState.displayEnabled === enabled) return false;
        record.rankState.displayEnabled = enabled;
        return true;
    });
}

async function selectRank(player,rankTag) {
    const tags = readRankTags(player);
    if (tags.status !== "ok") return tags;
    if (!tags.all.includes(rankTag)) return { status: "error",reason: "rank_not_owned" };
    const locked = rankTag.endsWith("_locked");
    if (locked) {
        try {
            if (!player.hasTag(ADMIN_TAG)) return { status: "error",reason: "locked_rank_permission_required" };
        } catch {
            return { status: "error",reason: "locked_rank_permission_check_failed" };
        }
    }
    const synced = await syncRankState(player);
    if (synced.status !== "ok") return synced;
    return updateBadgeRecord(player,record => {
        const currentTags = readRankTags(player);
        if (currentTags.status !== "ok") return currentTags;
        if (!currentTags.all.includes(rankTag)) return { status: "error",reason: "rank_not_owned" };
        if (locked) {
            try {
                if (!player.hasTag(ADMIN_TAG)) return { status: "error",reason: "locked_rank_permission_required" };
            } catch {
                return { status: "error",reason: "locked_rank_permission_check_failed" };
            }
            if (!record.rankState.lockedOrder.includes(rankTag)) return { status: "error",reason: "rank_not_synced" };
            if (record.rankState.selectedLocked === rankTag) return false;
            record.rankState.selectedLocked = rankTag;
        } else {
            if (!record.rankState.normalOrder.includes(rankTag)) return { status: "error",reason: "rank_not_synced" };
            if (record.rankState.selectedNormal === rankTag) return false;
            record.rankState.selectedNormal = rankTag;
        }
        return true;
    });
}

function formatRankTag(rankTag) {
    if (typeof rankTag !== "string" || !rankTag.startsWith("rank_")) return "";
    let value = rankTag.slice(5);
    if (value.endsWith("_locked")) value = value.slice(0,-7);
    const colorMatch = value.match(/^§([0-9a-fk-or])_(.+)$/i);
    if (colorMatch) return "§" + colorMatch[1] + colorMatch[2] + "§r";
    return value;
}

export {
    formatRankTag,
    getDisplayedRank,
    getRankState,
    getSelectedRank,
    readRankTags,
    selectRank,
    setRankDisplayEnabled,
    syncRankState
};
