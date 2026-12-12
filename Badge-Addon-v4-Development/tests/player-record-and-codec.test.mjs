import test from "node:test";
import assert from "node:assert/strict";
import { buildPlayerRecordV4,validateMigrationPayload,validatePlayerRecordV4 } from "../../Badge-Addon_BP/scripts/player-record-v4.js";
import { captureLegacyState } from "../../Badge-Addon_BP/scripts/migration-v4.js";
import { buildMigrationPayload } from "../../Badge-Addon_BP/scripts/migration-payload-v4.js";
import { readAllPlayerRecords,runLegacyMigrationV4 } from "../../Badge-Addon_BP/scripts/legacy-migration-runner-v4.js";
import { encodeRecord,decodeRecord } from "../../Badge-Addon_BP/scripts/record-codec-v4.js";
import { getUtf8ByteLength } from "../../Badge-Addon_BP/scripts/storage-v4.js";

function makePayload() {
    return {
        status: "ok",
        format: "badge-v4-migration-payload-v1",
        sourceVersion: "3.0.0",
        playerId: "fixture-player",
        legacyProperties: {
            "badge:playtime_seconds": 120,
            "badge:display_order_v1": "[\"alpha\",\"beta\"]",
            "badge:public_profile": false,
            "badge:discord_linked_v1": true,
            "badge:discord_username_v1": "example_user",
            "server:violation_points": 4,
            "server:violation_record_count": 1,
            "server:violation_record_1": "{\"id\":1,\"timestamp\":1,\"action\":\"test\",\"delta\":1,\"description\":\"fixture\",\"admin\":\"tester\",\"relatedId\":0}",
            "custom:future_property": { x: 1,y: 2,z: 3 }
        },
        legacyTags: ["badge-alpha","badge-unknown","rank_gold","badge_admin","stamp_1","luminote_installed","future_tag"],
        badgeOwnership: ["alpha","alpha"],
        unknownBadgeTags: ["badge-unknown"],
        rankOwnershipTags: ["rank_gold"],
        permissionTags: ["badge_admin"],
        legacyUnderscoreTags: ["badge_legacy"],
        progressTags: ["stamp_1"],
        integrationTags: ["luminote_installed"],
        unclassifiedTags: ["future_tag"],
        sourceWarnings: []
    };
}

test("player record groups known legacy values and retains unknown values",() => {
    const payload = makePayload();
    const record = buildPlayerRecordV4(payload);
    assert.equal(validateMigrationPayload(payload),true);
    assert.equal(validatePlayerRecordV4(record),true);
    assert.equal(record.records.stats["badge:playtime_seconds"],120);
    assert.deepEqual(record.records.badges.ownedIds,["alpha"]);
    assert.deepEqual(record.records.badges.displayOrderLegacy,["alpha","beta"]);
    assert.equal(record.records.badges.displayOrderLegacyRaw,"[\"alpha\",\"beta\"]");
    assert.equal(record.records.profile["badge:public_profile"],false);
    assert.equal(record.records.integrations["badge:discord_username_v1"],"example_user");
    assert.deepEqual(record.records.integrations.discord,{ linked: true,username: "example_user" });
    assert.deepEqual(record.records.integrations.legacyTags,["luminote_installed"]);
    assert.deepEqual(record.records.legacy.rawTags,["badge-alpha","badge-unknown","rank_gold","badge_admin","stamp_1","luminote_installed","future_tag"]);
    assert.deepEqual(record.records.legacy.progressTags,["stamp_1"]);
    assert.equal(record.records.violations.records["1"],"{\"id\":1,\"timestamp\":1,\"action\":\"test\",\"delta\":1,\"description\":\"fixture\",\"admin\":\"tester\",\"relatedId\":0}");
    assert.equal(record.records.violations.recordCountLegacy,1);
    assert.deepEqual(record.records.legacy.unclassifiedProperties["custom:future_property"],{x:1,y:2,z:3});
    assert.deepEqual(record.records.legacy.unclassifiedTags,["future_tag"]);
    assert.deepEqual(record.records.badges.rankTagsAtMigration,["rank_gold"]);
    assert.deepEqual(record.records.badges.rankState.normalOrder,["rank_gold"]);
    assert.equal(record.records.badges.rankState.selectedNormal,"rank_gold");
    assert.equal(record.records.badges.rankState.displayEnabled,true);
    assert.deepEqual(record.records.legacy.permissionTags,["badge_admin"]);
    assert.deepEqual(record.records.legacy.underscoreTags,["badge_legacy"]);
    assert.equal(payload.legacyProperties["badge:playtime_seconds"],120);
});

test("all legacy gameplay statistics and block-category breakdowns are preserved in the stats record",() => {
    const payload = makePayload();
    const values = {
        "badge:playtime_seconds": 98765,
        "badge:login_streak": 8,
        "badge:last_login_date": "2026-12-12",
        "badge:total_login_days": 42,
        "badge:move_distance": 123456.75,
        "badge:placed_blocks": 54321,
        "badge:broken_blocks": 43210,
        "badge:block_category_counts": JSON.stringify({
            placed: { wood: 100,stone: 200,other: 300 },
            broken: { wood: 400,stone: 500,other: 600 }
        })
    };
    payload.legacyProperties = { ...payload.legacyProperties,...values };
    const record = buildPlayerRecordV4(payload);
    assert.equal(validatePlayerRecordV4(record),true);
    for (const [key,value] of Object.entries(values)) assert.equal(record.records.stats[key],value);
});

test("player record builder rejects malformed payload arrays",() => {
    const payload = makePayload();
    payload.badgeOwnership = ["valid",null];
    assert.equal(validateMigrationPayload(payload),false);
    assert.equal(buildPlayerRecordV4(payload).reason,"invalid_migration_payload");
    const invalidPropertyPayload = makePayload();
    invalidPropertyPayload.legacyProperties["custom:invalid"] = Infinity;
    assert.equal(validateMigrationPayload(invalidPropertyPayload),false);
});

test("player record validator rejects missing logical groups",() => {
    const record = buildPlayerRecordV4(makePayload());
    assert.equal(validatePlayerRecordV4({...record,records:{}}),false);
});

test("record codec round-trips multibyte data over multiple chunks",() => {
    const value = { name: "暇人",emoji: "🧱🎖️",entries: Array.from({length:80},(_,i)=>"記録-"+i) };
    const encoded = encodeRecord(value,record => record.name === "暇人",64);
    assert.equal(encoded.status,"ok");
    assert.ok(encoded.chunkCount > 1);
    assert.ok(encoded.chunks.every(chunk => getUtf8ByteLength(chunk) <= 64));
    const decoded = decodeRecord(encoded,record => record.name === "暇人");
    assert.equal(decoded.status,"ok");
    assert.deepEqual(decoded.value,value);
});

test("record codec rejects corrupted chunk metadata and JSON",() => {
    const encoded = encodeRecord({ value: "test" },() => true,16);
    assert.equal(decodeRecord({...encoded,totalBytes:encoded.totalBytes + 1}).reason,"total_bytes_mismatch");
    assert.equal(decodeRecord({...encoded,chunkCount:encoded.chunkCount + 1}).reason,"invalid_chunk_count");
    assert.equal(decodeRecord({...encoded,maxChunkBytes:3}).reason,"invalid_chunk_limit");
    assert.equal(decodeRecord({...encoded,chunks:["{"],chunkCount:1,totalBytes:1}).reason,"invalid_json");
});

test("record codec rejects schema failures and invalid chunk limits",() => {
    assert.equal(encodeRecord({ value: 1 },() => false).reason,"validation_failed");
    assert.equal(encodeRecord({ value: 1 },() => true,3).reason,"invalid_chunk_limit");
    const encoded = encodeRecord({ value: 1 },() => true);
    assert.equal(decodeRecord(encoded,() => false).reason,"validation_failed");
});

test("player record validator rejects duplicate badge IDs and malformed violation indexes",() => {
    const record = buildPlayerRecordV4(makePayload());
    const duplicate = structuredClone(record);
    duplicate.records.badges.ownedIds.push("alpha");
    assert.equal(validatePlayerRecordV4(duplicate),false);
    const invalidViolation = structuredClone(record);
    invalidViolation.records.violations.records["not-an-index"] = "{}";
    assert.equal(validatePlayerRecordV4(invalidViolation),false);
    const zeroIndex = structuredClone(record);
    zeroIndex.records.violations.records["0"] = "{\"id\":0}";
    assert.equal(validatePlayerRecordV4(zeroIndex),false);
});

import { readPlayerRecord,writePlayerRecord } from "../../Badge-Addon_BP/scripts/record-store-v4.js";
import { addBadgeOwnership,appendBadgeManagementHistory,getBadgeDisplayOrder,getBadgeEarnedAt,getBadgeManagementHistory,getOwnedBadgeIds,getWasOperator,loadBadgeState,ownsBadge,removeBadgeOwnership,setBadgeDisplayOrder,setBadgeEarnedAt,setWasOperator,validateBadgeRecord } from "../../Badge-Addon_BP/scripts/badge-state-v4.js";

class MockPlayer {
    constructor() {
        this.id = "mock-player";
        this.properties = new Map();
        this.failKey = null;
        this.tags = [];
        this.throwTags = false;
    }

    getTags() {
        if (this.throwTags) throw new Error("injected_tag_read_failure");
        return [...this.tags];
    }

    hasTag(tag) {
        return this.tags.includes(tag);
    }

    getDynamicProperty(id) {
        return this.properties.get(id);
    }

    setDynamicProperty(id,value) {
        if (this.failKey === id) {
            this.failKey = null;
            throw new Error("injected_write_failure");
        }
        if (value === undefined) this.properties.delete(id);
        else this.properties.set(id,value);
    }
}

test("record store writes, reads, and alternates two slots",async() => {
    const player = new MockPlayer();
    const first = await writePlayerRecord(player,"stats",{ playtime: 100 },value => Number.isInteger(value.playtime));
    assert.equal(first.status,"ok");
    assert.equal(first.revision,1);
    assert.equal(first.slot,0);
    assert.deepEqual(readPlayerRecord(player,"stats",value => Number.isInteger(value.playtime)).value,{ playtime: 100 });
    const second = await writePlayerRecord(player,"stats",{ playtime: 200 },value => Number.isInteger(value.playtime));
    assert.equal(second.status,"ok");
    assert.equal(second.revision,2);
    assert.equal(second.slot,1);
    assert.deepEqual(readPlayerRecord(player,"stats",value => Number.isInteger(value.playtime)).value,{ playtime: 200 });
});

test("record store preserves active record when inactive-slot write fails",async() => {
    const player = new MockPlayer();
    const first = await writePlayerRecord(player,"stats",{ playtime: 100 });
    assert.equal(first.status,"ok");
    player.failKey = "badge:v4:rec:stats:slot:1:chunk:0";
    const failed = await writePlayerRecord(player,"stats",{ playtime: 300 });
    assert.equal(failed.status,"error");
    assert.deepEqual(readPlayerRecord(player,"stats").value,{ playtime: 100 });
});

test("record store serializes concurrent writes to the same record",async() => {
    const player = new MockPlayer();
    const results = await Promise.all([
        writePlayerRecord(player,"profile",{ revision: 1 }),
        writePlayerRecord(player,"profile",{ revision: 2 })
    ]);
    assert.deepEqual(results.map(result => result.revision),[1,2]);
    assert.deepEqual(readPlayerRecord(player,"profile").value,{ revision: 2 });
});

test("record store rejects invalid identifiers and corrupted active pointers",async() => {
    const player = new MockPlayer();
    assert.equal((await writePlayerRecord(player,"bad/id",{ value: 1 })).reason,"invalid_record_id");
    player.properties.set("badge:v4:rec:stats:active","not-json");
    assert.equal(readPlayerRecord(player,"stats").reason,"metadata_invalid_json");
    assert.equal((await writePlayerRecord(player,"stats",{ value: 1 })).reason,"active_pointer_unreadable");
});

class MockLegacyPlayer {
    constructor() {
        this.id = "legacy-fixture-player";
        this.properties = new Map([
            ["badge:playtime_seconds",120],
            ["badge:display_order_v1","[\"alpha\",\"beta\"]"],
            ["badge:public_profile",false],
            ["badge:discord_username_v1","example_user"],
            ["server:violation_points",4],
            ["server:violation_record_count",1],
            ["server:violation_record_1",JSON.stringify({ id: 1,timestamp: 123456789,action: "addition",delta: 4,description: "fixture",admin: "admin",relatedId: 0 })],
            ["custom:future_property",{ x: 1,y: 2,z: 3 }]
        ]);
        this.tags = ["badge-alpha","badge-unknown","rank_gold","badge_admin","stamp_1","luminote_installed","badge_legacy","future_tag"];
        this.failKey = null;
    }

    getDynamicPropertyIds() {
        return [...this.properties.keys()];
    }

    getDynamicProperty(id) {
        return this.properties.get(id);
    }

    getTags() {
        return [...this.tags];
    }

    getDynamicPropertyTotalByteCount() {
        return 4096;
    }

    setDynamicProperty(id,value) {
        if (this.failKey === id) {
            this.failKey = null;
            throw new Error("injected_write_failure");
        }
        if (value === undefined) this.properties.delete(id);
        else this.properties.set(id,value);
    }

    hasTag(tag) {
        return this.tags.includes(tag);
    }

    removeTag(tag) {
        const index = this.tags.indexOf(tag);
        if (index < 0) return false;
        this.tags.splice(index,1);
        return true;
    }
}

test("legacy snapshot migrates through payload into a validated player record",() => {
    const player = new MockLegacyPlayer();
    const snapshot = captureLegacyState(player,["alpha"]);
    assert.equal(snapshot.status,"ok");
    const payload = buildMigrationPayload(snapshot,["alpha"]);
    assert.equal(payload.status,"ok");
    const record = buildPlayerRecordV4(payload);
    assert.equal(validatePlayerRecordV4(record),true);
    assert.deepEqual(record.records.badges.ownedIds,["alpha"]);
    assert.deepEqual(record.records.badges.rankTagsAtMigration,["rank_gold"]);
    assert.deepEqual(record.records.legacy.permissionTags,["badge_admin"]);
    assert.deepEqual(record.records.legacy.progressTags,["stamp_1"]);
    assert.deepEqual(record.records.legacy.rawTags,player.tags);
    assert.equal(record.records.violations.records["1"] !== undefined,true);
    assert.deepEqual(record.records.legacy.unclassifiedProperties["custom:future_property"],{ x: 1,y: 2,z: 3 });
    assert.deepEqual(player.tags,["badge-alpha","badge-unknown","rank_gold","badge_admin","stamp_1","luminote_installed","badge_legacy","future_tag"]);
});

test("legacy migration commits verified records before removing known badge tags",async() => {
    const player = new MockLegacyPlayer();
    const result = await runLegacyMigrationV4(player,["alpha"]);
    assert.equal(result.status,"ok");
    assert.equal(result.stage,"complete");
    assert.equal(player.hasTag("badge-alpha"),false);
    assert.equal(player.hasTag("badge-unknown"),true);
    assert.equal(player.hasTag("badge_admin"),true);
    assert.equal(player.hasTag("rank_gold"),true);
    const badges = readPlayerRecord(player,"badges");
    assert.deepEqual(badges.value.ownedIds,["alpha"]);
    const completeRecords = await readAllPlayerRecords(player);
    assert.equal(completeRecords.status,"ok");
    assert.equal(completeRecords.record.records.violations.records["1"] !== undefined,true);
    assert.equal(completeRecords.record.records.violations.recordPageCount,1);
    const legacy = readPlayerRecord(player,"legacy");
    assert.equal(legacy.value.unclassifiedProperties["badge:v4:migration_state"],undefined);
    assert.equal(JSON.parse(player.getDynamicProperty("badge:v4:migration_state")).stage,"complete");
    assert.equal((await runLegacyMigrationV4(player,["alpha"])).reason,"already_migrated");
});

test("legacy migration resumes after a partial record write without losing source tags",async() => {
    const player = new MockLegacyPlayer();
    player.failKey = "badge:v4:rec:progress:slot:0:chunk:0";
    const first = await runLegacyMigrationV4(player,["alpha"]);
    assert.equal(first.status,"error");
    assert.equal(player.hasTag("badge-alpha"),true);
    assert.equal(JSON.parse(player.getDynamicProperty("badge:v4:migration_state")).stage,"writing");
    const retry = await runLegacyMigrationV4(player,["alpha"]);
    assert.equal(retry.status,"ok");
    assert.equal(player.hasTag("badge-alpha"),false);
    assert.equal(player.hasTag("badge-unknown"),true);
    const legacy = readPlayerRecord(player,"legacy");
    assert.equal(legacy.value.unclassifiedProperties["badge:v4:migration_state"],undefined);
    assert.equal(legacy.value.unclassifiedProperties["badge:v4:rec:stats:active"],undefined);
});

test("legacy migration splits large violation histories into bounded pages",async() => {
    const player = new MockLegacyPlayer();
    for (let id = 2; id <= 130; id++) {
        player.properties.set("server:violation_record_" + id,JSON.stringify({
            id,
            timestamp: 123456789 + id,
            action: "addition",
            delta: 1,
            description: "fixture",
            admin: "admin",
            relatedId: 0
        }));
    }
    player.properties.set("server:violation_record_count",130);
    const result = await runLegacyMigrationV4(player,["alpha"]);
    assert.equal(result.status,"ok");
    const complete = await readAllPlayerRecords(player);
    assert.equal(complete.status,"ok");
    assert.equal(complete.record.records.violations.recordPageCount,3);
    assert.equal(Object.keys(complete.record.records.violations.records).length,130);
    assert.equal(complete.record.records.violations.records["130"] !== undefined,true);
});

test("badge state uses internal ownership and persists mutations",async() => {
    const player = new MockPlayer();
    const seed = {
        ownedIds: ["alpha"],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    assert.equal((await writePlayerRecord(player,"badges",seed)).status,"ok");
    assert.equal((await loadBadgeState(player)).status,"ok");
    assert.equal(ownsBadge(player,"alpha"),true);
    assert.deepEqual(getOwnedBadgeIds(player),["alpha"]);
    assert.equal((await addBadgeOwnership(player,"beta")).changed,true);
    assert.equal(ownsBadge(player,"beta"),true);
    assert.equal((await removeBadgeOwnership(player,"alpha")).changed,true);
    assert.equal(ownsBadge(player,"alpha"),false);
    assert.deepEqual(getOwnedBadgeIds(player),["beta"]);
});

test("badge state does not update cache when persistence fails",async() => {
    const player = new MockPlayer();
    const seed = {
        ownedIds: ["alpha"],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    await writePlayerRecord(player,"badges",seed);
    await loadBadgeState(player);
    player.failKey = "badge:v4:rec:badges:slot:1:chunk:0";
    const result = await addBadgeOwnership(player,"beta");
    assert.equal(result.status,"error");
    assert.equal(ownsBadge(player,"alpha"),true);
    assert.equal(ownsBadge(player,"beta"),false);
});

test("badge state deduplicates repeated pending ownership requests",async() => {
    const player = new MockPlayer();
    const seed = {
        ownedIds: [],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    await writePlayerRecord(player,"badges",seed);
    await loadBadgeState(player);
    const first = addBadgeOwnership(player,"queued");
    const second = addBadgeOwnership(player,"queued");
    assert.equal(first,second);
    assert.equal((await first).changed,true);
    assert.equal(ownsBadge(player,"queued"),true);
});

import { readFileSync } from "node:fs";
import { BADGES } from "../../Badge-Addon_BP/scripts/badges.js";
import { getDisplayedRank,getRankState,getSelectedRank,selectRank,setRankDisplayEnabled,syncRankState } from "../../Badge-Addon_BP/scripts/rank-state-v4.js";
import { getProfileVisibility,loadProfileState,setProfileVisibility,unloadProfileState } from "../../Badge-Addon_BP/scripts/profile-state-v4.js";
import { getDiscordLinkState,getLuminoteMusicOff,getLuminoteVolume,loadIntegrationState,setDiscordLinkState,setLuminoteMusicOff,setLuminoteVolume,unloadIntegrationState } from "../../Badge-Addon_BP/scripts/integration-state-v4.js";
import { adjustProgressNumber,getProgressArray,getProgressNumber,incrementProgressNumber,loadProgressState,unloadProgressState,updateProgressArray } from "../../Badge-Addon_BP/scripts/progress-state-v4.js";
import { calculateLoginDayUpdate } from "../../Badge-Addon_BP/scripts/login-state-v4.js";
import { buildCompetitionRanking } from "../../Badge-Addon_BP/scripts/ranking-state-v4.js";
import { getLastLoginDate,getLoginStreak,getTotalLoginDays,loadStatsState,setLoginDayState,unloadStatsState,validateStatsRecord } from "../../Badge-Addon_BP/scripts/stats-state-v4.js";
import { advancePlaytimeState,commitPlaytimeState,createPlaytimeState,deferPlaytimeFlush,isPlaytimeFlushReady } from "../../Badge-Addon_BP/scripts/playtime-state-v4.js";
import { applyViolationAdjustment,getViolationPoints,getViolationRecord,getViolationRecordCount,getViolationRecords,getViolationState,loadViolationState,unloadViolationState,updateViolationDecay,validateViolationPage,validateViolationSummary } from "../../Badge-Addon_BP/scripts/violation-state-v4.js";

test("playtime state batches persistence after 60 active seconds",() => {
    const state = createPlaytimeState(3600);
    assert.ok(state);
    for (let index = 0; index < 59; index++) {
        const advanced = advancePlaytimeState(state);
        assert.equal(advanced.status,"ok");
        assert.equal(advanced.flushDue,false);
    }
    assert.equal(state.savedSeconds,3600);
    assert.equal(state.pendingSeconds,59);
    assert.equal(isPlaytimeFlushReady(state,1000),false);
    const due = advancePlaytimeState(state);
    assert.equal(due.totalSeconds,3660);
    assert.equal(due.flushDue,true);
    assert.equal(isPlaytimeFlushReady(state,1000),true);
    assert.deepEqual(commitPlaytimeState(state,due.totalSeconds),{ status: "ok",savedSeconds: 3660 });
    assert.equal(state.pendingSeconds,0);
    assert.equal(state.retryAt,0);
});

test("playtime state keeps pending time during a delayed retry",() => {
    const state = createPlaytimeState(100);
    for (let index = 0; index < 60; index++) advancePlaytimeState(state);
    assert.equal(deferPlaytimeFlush(state,5000),true);
    assert.equal(isPlaytimeFlushReady(state,14999),false);
    assert.equal(isPlaytimeFlushReady(state,15000),true);
    assert.equal(state.pendingSeconds,60);
    assert.deepEqual(commitPlaytimeState(state,159),{ status: "error",reason: "playtime_commit_mismatch" });
    assert.equal(state.savedSeconds,100);
    assert.equal(state.pendingSeconds,60);
});

test("playtime state rejects invalid counters and overflow",() => {
    assert.equal(createPlaytimeState(-1),null);
    assert.equal(createPlaytimeState(Infinity),null);
    assert.equal(advancePlaytimeState(null).status,"error");
    const state = createPlaytimeState(Number.MAX_VALUE);
    assert.equal(advancePlaytimeState(state).status,"error");
});

test("competition ranking uses 1,1,3 ties and includes all players tied at rank 15",() => {
    const ranked = buildCompetitionRanking([
        { name: "A",value: 100 },
        { name: "B",value: 100 },
        { name: "C",value: 90 },
        ...Array.from({ length: 11 },(_,index)=>({ name: "P" + index,value: 80-index })),
        { name: "T15-A",value: 0 },
        { name: "T15-B",value: 0 },
        { name: "OUT",value: 0 }
    ],15);
    assert.equal(ranked.status,"ok");
    assert.deepEqual(ranked.rows.slice(0,3).map(row=>row.rank),[1,1,3]);
    assert.equal(ranked.rows.find(row=>row.name === "T15-A").rank,15);
    assert.equal(ranked.rows.find(row=>row.name === "T15-B").rank,15);
    assert.equal(ranked.rows.find(row=>row.name === "OUT").rank,15);
    assert.equal(ranked.visibleRows.some(row=>row.name === "T15-A"),true);
    assert.equal(ranked.visibleRows.some(row=>row.name === "T15-B"),true);
    assert.equal(ranked.visibleRows.some(row=>row.name === "OUT"),true);
    assert.equal(buildCompetitionRanking([{ name: "Zero",value: 0 }]).rows[0].rank,1);
    assert.equal(buildCompetitionRanking([{ name: "Bad",value: -1 }]).status,"error");
});
test("main integration uses internal badge ownership and removes old admin grant paths",() => {
    const main = readFileSync(new URL("../../Badge-Addon_BP/scripts/main.js",import.meta.url),"utf8");
    assert.match(main,/runLegacyMigrationV4/);
    assert.match(main,/loadBadgeState/);
    assert.doesNotMatch(main,/tagFor\(/);
    assert.doesNotMatch(main,/migrateOldBadgeTags/);
    assert.doesNotMatch(main,/showManualBadgeGrant/);
    assert.doesNotMatch(main,/バッジを手動付与/);
    assert.doesNotMatch(main,/target\.removeTag\(tag\)/);
    assert.doesNotMatch(main,/setDynamicProperty\("badge:rank_display"/);
    assert.match(main,/badge\.permanent !== false/);
    assert.match(main,/readNonnegativeNumberProperty/);
    assert.doesNotMatch(main,/条件を満たさなくなったため/);
    assert.match(main,/awardBadge\(player,tier\.id,true\)/);
    assert.match(main,/async function showDisplaySettingsMenu\(player\)/);
    assert.match(main,/async function showRankSelection\(player\)/);
    assert.match(main,/buildCompetitionRanking\(/);
    assert.match(main,/syncRankState\(player\)/);
    assert.match(main,/loadProfileState\(player\)/);
    assert.match(main,/const targets = world\.getAllPlayers\(\)\.filter\(isBadgeStateLoaded\);/);
    assert.match(main,/setProfileVisibility\(player,selected\.key,nextValue\)/);
    assert.doesNotMatch(main,/function getProfileVisibility\(player,key\)/);
    assert.match(main,/loadIntegrationState\(player\)/);
    assert.match(main,/setLuminoteMusicOff\(player,!disabled\)/);
    assert.match(main,/setLuminoteVolume\(player,res\.formValues/);
    assert.doesNotMatch(main,/LUMINOTE_DISABLED_TAG/);
    assert.doesNotMatch(main,/LUMINOTE_VOLUME_TAG_PREFIX/);
    assert.match(main,/setDiscordLinkState\(player,true,verifiedUsername\)/);
    assert.doesNotMatch(main,/getDynamicProperty\(DISCORD_LINKED_PROPERTY\)/);
    assert.doesNotMatch(main,/setDynamicProperty\(DISCORD_LINKED_PROPERTY/);
    assert.match(main,/loadProgressState\(player\)/);
    assert.match(main,/updateProgressArray\(player,BREAD_PROPERTY/);
    assert.match(main,/incrementProgressNumber\(player,BUG_REPORT_PROPERTY\)/);
    assert.doesNotMatch(main,/getStringArrayProperty\(player,BREAD_PROPERTY\)/);
    assert.doesNotMatch(main,/getNumberProperty\(player,BUG_REPORT_PROPERTY\)/);
    assert.match(main,/setBadgeEarnedAt\(player,id,Date\.now\(\)\)/);
    assert.match(main,/getBadgeEarnedAt\(player,badge\.id\)/);
    assert.match(main,/getBadgeManagementHistory\(target\)/);
    assert.doesNotMatch(main,/BADGE_EARNED_AT_PROPERTY/);
    assert.doesNotMatch(main,/BADGE_MANAGEMENT_HISTORY_PROPERTY/);
    assert.match(main,/getBadgeDisplayOrder\(player\)/);
    assert.match(main,/setBadgeDisplayOrder\(player,normalized\)/);
    assert.doesNotMatch(main,/DISPLAY_PROPERTY/);
    assert.match(main,/getWasOperator\(player\)/);
    assert.match(main,/setWasOperator\(player,true\)/);
    assert.doesNotMatch(main,/WAS_OPERATOR_PROPERTY/);
    assert.match(main,/calculateLoginDayUpdate\(/);
    assert.match(main,/setLoginDayState\(player,update\)/);
    assert.match(main,/lastObservedJstDate/);
    assert.match(main,/pendingLoginDayPlayers/);
    assert.match(main,/await updateLoginStreak\(player\)/);
    assert.match(main,/loadStatsState\(player\)/);
    assert.match(main,/setLoginDayState\(player,update\)/);
    assert.match(main,/getTotalLoginDays\(target\)/);
    assert.doesNotMatch(main,/LOGIN_DAYS_PROPERTY/);
    assert.doesNotMatch(main,/LAST_LOGIN_PROPERTY/);
    assert.match(main,/loadViolationState\(player\)/);
    assert.match(main,/applyViolationAdjustment\(target/);
    assert.match(main,/getViolationRecords\(target,yieldMigrationTick\)/);
    assert.doesNotMatch(main,/VIOLATION_POINTS_PROPERTY/);
    assert.doesNotMatch(main,/VIOLATION_RECORD_PREFIX/);
    assert.doesNotMatch(main,/badge:display_order_v1|badge:earned_at_v1|badge:management_history_v1|badge:was_operator_v1|badge:login_streak|badge:last_login_date|badge:total_login_days|server:violation_/);
    assert.match(main,/function updatePlaytime\(player\) \{\s*let state = playtimeStates\.get\(player\.id\);/);
    assert.match(main,/isPlaytimeFlushReady\(state,Date\.now\(\)\)/);
    assert.match(main,/world\.afterEvents\.playerLeave\.subscribe\(event => \{\s*const playtimeState = playtimeStates\.get\(event\.playerId\);[\s\S]*?playtimeState\.pendingSeconds === 0/);
    assert.doesNotMatch(main,/world\.beforeEvents\.playerLeave\.subscribe/);
    assert.match(main,/player\.setDynamicProperty\(PLAYTIME_PROPERTY,totalSeconds\)/);
    assert.match(main,/playtimeState\.pendingSeconds === 0\) playtimeStates\.delete\(event\.playerId\)/);
    assert.match(main,/function updateBlockCategoryCount\(player,typeId,kind\) \{[\s\S]*?invalid_json/);
    assert.match(main,/if \(current\.status === "error"\) \{\s*warnStatisticFailure\(player,DISTANCE_PROPERTY/);
    assert.match(main,/if \(current\.status === "error"\) \{\s*warnStatisticFailure\(player,PLACE_PROPERTY/);
    assert.match(main,/if \(current\.status === "error"\) \{\s*warnStatisticFailure\(player,BROKEN_PROPERTY/);
    const badgeMenuStart = main.indexOf("async function showBadgeMenu(player)");
    const badgeMenuEnd = main.indexOf("async function showOwnedBadges(player)",badgeMenuStart);
    assert.doesNotMatch(main.slice(badgeMenuStart,badgeMenuEnd),/表示設定/);
});

test("migration queue serializes players and yields between migrations",async() => {
    const firstPlayer = new MockLegacyPlayer();
    const secondPlayer = new MockLegacyPlayer();
    secondPlayer.id = "second-legacy-fixture-player";
    let yieldedTicks = 0;
    const yieldTick = async() => {
        yieldedTicks++;
    };
    const results = await Promise.all([
        runLegacyMigrationV4(firstPlayer,["alpha"],yieldTick),
        runLegacyMigrationV4(secondPlayer,["alpha"],yieldTick)
    ]);
    assert.equal(results.every(result => result.status === "ok"),true);
    assert.ok(yieldedTicks >= 2);
});

test("badge definitions default to permanent and mark only movement and placement as condition-bound",() => {
    const conditionBound = ["place-1","place-2","place-3","place-4","place-5","place-6","move-1","move-2","move-3","move-4"];
    for (const id of conditionBound) {
        assert.equal(BADGES.find(badge => badge.id === id)?.permanent,false);
    }
    for (const badge of BADGES) {
        if (!conditionBound.includes(badge.id)) assert.notEqual(badge.permanent,false);
    }
});

test("rank state tracks tag ownership, locked priority, selection, and display toggle",async() => {
    const player = new MockPlayer();
    const seed = {
        ownedIds: [],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    await writePlayerRecord(player,"badges",seed);
    await loadBadgeState(player);
    player.tags = ["rank_member","rank_veteran","rank_admin_locked","rank_mod_locked"];
    assert.equal((await syncRankState(player)).status,"ok");
    let state = getRankState(player);
    assert.deepEqual(state.normalOrder,["rank_member","rank_veteran"]);
    assert.deepEqual(state.lockedOrder,["rank_admin_locked","rank_mod_locked"]);
    assert.equal(state.selectedNormal,"rank_member");
    assert.equal(state.selectedLocked,"rank_admin_locked");
    assert.equal(getDisplayedRank(player),"rank_admin_locked");
    assert.equal((await selectRank(player,"rank_veteran")).status,"ok");
    assert.equal(getDisplayedRank(player),"rank_admin_locked");
    assert.equal((await selectRank(player,"rank_mod_locked")).reason,"locked_rank_permission_required");
    player.tags.push("badge_admin");
    assert.equal((await selectRank(player,"rank_mod_locked")).status,"ok");
    assert.equal(getDisplayedRank(player),"rank_mod_locked");
    player.tags = ["rank_member","rank_veteran","rank_admin_locked"];
    await syncRankState(player);
    assert.equal(getRankState(player).selectedLocked,"rank_admin_locked");
    player.tags = ["rank_member","rank_veteran"];
    await syncRankState(player);
    assert.equal(getDisplayedRank(player),"rank_veteran");
    await setRankDisplayEnabled(player,false);
    assert.equal(getDisplayedRank(player),null);
    assert.equal(getSelectedRank(player),"rank_veteran");
    await setRankDisplayEnabled(player,true);
    assert.equal(getDisplayedRank(player),"rank_veteran");
});

test("rank tag read errors preserve existing rank state and display",async() => {
    const player = new MockPlayer();
    const seed = {
        ownedIds: [],
        rankTagsAtMigration: ["rank_member"],
        rankState: { normalOrder: ["rank_member"],lockedOrder: [],selectedNormal: "rank_member",selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    await writePlayerRecord(player,"badges",seed);
    await loadBadgeState(player);
    player.tags = ["rank_member"];
    player.throwTags = true;
    const result = await syncRankState(player);
    assert.equal(result.status,"error");
    assert.equal(getRankState(player).selectedNormal,"rank_member");
    assert.equal(getDisplayedRank(player),"rank_member");
});

test("player record validator rejects invalid migrated domain values",() => {
    const record = buildPlayerRecordV4(makePayload());
    const negativeStats = structuredClone(record);
    negativeStats.records.stats["badge:playtime_seconds"] = -1;
    assert.equal(validatePlayerRecordV4(negativeStats),false);
    const invalidPrivacy = structuredClone(record);
    invalidPrivacy.records.profile["badge:public_profile"] = "false";
    assert.equal(validatePlayerRecordV4(invalidPrivacy),false);
    const mismatchedDisplayOrder = structuredClone(record);
    mismatchedDisplayOrder.records.badges.displayOrderLegacyRaw = "[\"different\"]";
    assert.equal(validatePlayerRecordV4(mismatchedDisplayOrder),false);
    const gap = structuredClone(record);
    delete gap.records.violations.records["1"];
    gap.records.violations.records["2"] = "{\"id\":2,\"timestamp\":2,\"action\":\"test\",\"delta\":1,\"description\":\"fixture\",\"admin\":\"tester\",\"relatedId\":0}";
    assert.equal(validatePlayerRecordV4(gap),false);
});

test("profile state reads migrated visibility flags and defaults missing flags to public",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"profile",{
        "badge:public_profile": false,
        "badge:public_stats": true
    });
    assert.equal((await loadProfileState(player)).status,"ok");
    assert.equal(getProfileVisibility(player,"profile"),false);
    assert.equal(getProfileVisibility(player,"stats"),true);
    assert.equal(getProfileVisibility(player,"ranking"),true);
    assert.equal(getProfileVisibility(player,"badges"),true);
    await unloadProfileState(player.id);
});

test("profile visibility changes update cache only after verified persistence",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"profile",{
        "badge:public_profile": true
    });
    assert.equal((await loadProfileState(player)).status,"ok");
    assert.equal(getProfileVisibility(player,"profile"),true);
    const saved = await setProfileVisibility(player,"profile",false);
    assert.equal(saved.status,"ok");
    assert.equal(getProfileVisibility(player,"profile"),false);
    assert.equal(readPlayerRecord(player,"profile").value["badge:public_profile"],false);
    player.failKey = "badge:v4:rec:profile:slot:0:chunk:0";
    const failed = await setProfileVisibility(player,"profile",true);
    assert.equal(failed.status,"error");
    assert.equal(getProfileVisibility(player,"profile"),false);
    assert.equal(readPlayerRecord(player,"profile").value["badge:public_profile"],false);
});

test("profile state rejects malformed visibility data and does not initialize over it",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"profile",{
        "badge:public_profile": "false"
    });
    const loaded = await loadProfileState(player);
    assert.equal(loaded.status,"error");
    assert.equal(getProfileVisibility(player,"profile"),false);
    assert.equal(readPlayerRecord(player,"profile").value["badge:public_profile"],"false");
});

test("migration converts legacy Luminote tags into a validated integration setting record",() => {
    const payload = makePayload();
    payload.integrationTags = ["luminote_installed","luminote_music_off","luminote_volume_70"];
    const record = buildPlayerRecordV4(payload);
    assert.equal(validatePlayerRecordV4(record),true);
    assert.deepEqual(record.records.integrations.luminote,{ musicOff: true,volume: 70 });
    assert.deepEqual(record.records.integrations.legacyTags,payload.integrationTags);
});

test("Luminote integration state persists settings and retains cache after write failure",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"integrations",{
        legacyTags: ["luminote_installed","luminote_music_off","luminote_volume_40"],
        luminote: { musicOff: true,volume: 40 }
    });
    assert.equal((await loadIntegrationState(player)).status,"ok");
    assert.equal(getLuminoteMusicOff(player),true);
    assert.equal(getLuminoteVolume(player),40);
    const music = await setLuminoteMusicOff(player,false);
    assert.equal(music.status,"ok");
    assert.equal(getLuminoteMusicOff(player),false);
    const volume = await setLuminoteVolume(player,76);
    assert.equal(volume.status,"ok");
    assert.equal(volume.value,80);
    assert.equal(getLuminoteVolume(player),80);
    player.failKey = "badge:v4:rec:integrations:slot:0:chunk:0";
    const failed = await setLuminoteVolume(player,90);
    assert.equal(failed.status,"error");
    assert.equal(getLuminoteVolume(player),80);
    assert.equal(readPlayerRecord(player,"integrations").value.luminote.volume,80);
    await unloadIntegrationState(player.id);
});

test("Luminote integration state rejects malformed legacy setting records",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"integrations",{
        legacyTags: ["luminote_volume_55"],
        luminote: { musicOff: false,volume: 55 }
    });
    const loaded = await loadIntegrationState(player);
    assert.equal(loaded.status,"error");
    assert.equal(getLuminoteVolume(player),50);
});

test("integration adapter upgrades existing v4 records from preserved legacy Luminote tags",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"integrations",{
        legacyTags: ["luminote_installed","luminote_music_off","luminote_volume_70"]
    });
    const loaded = await loadIntegrationState(player);
    assert.equal(loaded.status,"ok");
    assert.equal(getLuminoteMusicOff(player),true);
    assert.equal(getLuminoteVolume(player),70);
    assert.deepEqual(readPlayerRecord(player,"integrations").value.luminote,{ musicOff: true,volume: 70 });
});

test("Discord linkage state is migrated and persisted through the integration record",async() => {
    const player = new MockPlayer();
    const payload = makePayload();
    const record = buildPlayerRecordV4(payload);
    assert.equal(record.records.integrations.discord.linked,true);
    assert.equal(record.records.integrations.discord.username,"example_user");
    await writePlayerRecord(player,"integrations",record.records.integrations);
    assert.equal((await loadIntegrationState(player)).status,"ok");
    assert.deepEqual(getDiscordLinkState(player),{ linked: true,username: "example_user" });
    const changed = await setDiscordLinkState(player,false,"");
    assert.equal(changed.status,"ok");
    assert.deepEqual(getDiscordLinkState(player),{ linked: false,username: "" });
    assert.deepEqual(readPlayerRecord(player,"integrations").value.discord,{ linked: false,username: "" });
    player.failKey = "badge:v4:rec:integrations:slot:0:chunk:0";
    const failed = await setDiscordLinkState(player,true,"another_user");
    assert.equal(failed.status,"error");
    assert.deepEqual(getDiscordLinkState(player),{ linked: false,username: "" });
});

test("integration adapter upgrades older records with Discord legacy properties",async() => {
    const player = new MockPlayer();
    await writePlayerRecord(player,"integrations",{
        "badge:discord_linked_v1": true,
        "badge:discord_username_v1": "legacy_user",
        legacyTags: ["luminote_installed"]
    });
    assert.equal((await loadIntegrationState(player)).status,"ok");
    assert.deepEqual(getDiscordLinkState(player),{ linked: true,username: "legacy_user" });
    assert.deepEqual(readPlayerRecord(player,"integrations").value.discord,{ linked: true,username: "legacy_user" });
});

test("progress adapter reconciles legacy events once and persists arrays and counters",async() => {
    const player = new MockPlayer();
    player.setDynamicProperty("badge:bread_collection",JSON.stringify(["neta:pan_001"]));
    player.setDynamicProperty("badge:approved_bug_reports",2);
    await writePlayerRecord(player,"progress",{
        "badge:bread_collection": JSON.stringify(["neta:pan_002"]),
        "badge:approved_bug_reports": 1
    });
    const loaded = await loadProgressState(player);
    assert.equal(loaded.status,"ok");
    assert.equal(loaded.mergedLegacyChanges,true);
    assert.deepEqual(getProgressArray(player,"badge:bread_collection"),["neta:pan_002","neta:pan_001"]);
    assert.equal(getProgressNumber(player,"badge:approved_bug_reports"),2);
    assert.equal(readPlayerRecord(player,"progress").value._v4ProgressAdapter,1);
    const added = await updateProgressArray(player,"badge:bread_collection",values => {
        values.push("neta:pan_003");
        return values;
    });
    assert.equal(added.status,"ok");
    const incremented = await incrementProgressNumber(player,"badge:approved_bug_reports");
    assert.equal(incremented.status,"ok");
    assert.equal(getProgressNumber(player,"badge:approved_bug_reports"),3);
    await unloadProgressState(player.id);
    const reloaded = await loadProgressState(player);
    assert.equal(reloaded.status,"ok");
    assert.deepEqual(getProgressArray(player,"badge:bread_collection"),["neta:pan_002","neta:pan_001","neta:pan_003"]);
    assert.equal(getProgressNumber(player,"badge:approved_bug_reports"),3);
    await unloadProgressState(player.id);
});

test("progress adapter does not reapply stale legacy counters after a v4 adjustment",async() => {
    const player = new MockPlayer();
    player.setDynamicProperty("badge:idea_adoptions",5);
    await writePlayerRecord(player,"progress",{"badge:idea_adoptions":5});
    assert.equal((await loadProgressState(player)).status,"ok");
    const adjusted = await adjustProgressNumber(player,"badge:idea_adoptions",-4);
    assert.equal(adjusted.status,"ok");
    assert.equal(getProgressNumber(player,"badge:idea_adoptions"),1);
    await unloadProgressState(player.id);
    assert.equal((await loadProgressState(player)).status,"ok");
    assert.equal(getProgressNumber(player,"badge:idea_adoptions"),1);
    await unloadProgressState(player.id);
});

test("progress events during migration use legacy storage and are merged on first load",async() => {
    const player = new MockPlayer();
    player.id = "migration-progress-player";
    const legacy = await updateProgressArray(player,"badge:xmas_bread_collection",values => {
        values.push("xmas:xmas_01");
        return values;
    });
    assert.equal(legacy.status,"ok");
    assert.equal(legacy.legacy,true);
    await writePlayerRecord(player,"progress",{});
    assert.equal((await loadProgressState(player)).status,"ok");
    assert.deepEqual(getProgressArray(player,"badge:xmas_bread_collection"),["xmas:xmas_01"]);
    await unloadProgressState(player.id);
});

test("progress updates arriving during adapter loading wait and persist after the one-time merge",async() => {
    const player = new MockPlayer();
    player.id = "loading-progress-player";
    await writePlayerRecord(player,"progress",{});
    const loading = loadProgressState(player);
    const update = updateProgressArray(player,"badge:bread_collection",values => {
        values.push("neta:pan_010");
        return values;
    });
    const [loaded,saved] = await Promise.all([loading,update]);
    assert.equal(loaded.status,"ok");
    assert.equal(saved.status,"ok");
    assert.deepEqual(getProgressArray(player,"badge:bread_collection"),["neta:pan_010"]);
    await unloadProgressState(player.id);
});

test("progress adapter rejects malformed legacy progress without overwriting it",async() => {
    const player = new MockPlayer();
    player.id = "malformed-progress-player";
    await writePlayerRecord(player,"progress",{"badge:bread_collection":"not-json"});
    const loaded = await loadProgressState(player);
    assert.equal(loaded.status,"error");
    assert.equal(readPlayerRecord(player,"progress").value["badge:bread_collection"],"not-json");
});

test("progress fallback preserves malformed legacy counters",async() => {
    const player = new MockPlayer();
    player.id = "invalid-legacy-progress-player";
    player.setDynamicProperty("badge:approved_bug_reports","invalid");
    const result = await incrementProgressNumber(player,"badge:approved_bug_reports");
    assert.equal(result.status,"error");
    assert.equal(result.reason,"legacy_progress_number_invalid");
    assert.equal(player.getDynamicProperty("badge:approved_bug_reports"),"invalid");
});

test("badge earned timestamps and management history use the internal badge record",async() => {
    const player = new MockPlayer();
    player.id = "badge-metadata-player";
    const record = {
        ownedIds: ["play-1"],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    await writePlayerRecord(player,"badges",record);
    assert.equal((await loadBadgeState(player)).status,"ok");
    const earned = await setBadgeEarnedAt(player,"play-1",123456);
    assert.equal(earned.status,"ok");
    assert.equal(getBadgeEarnedAt(player,"play-1"),123456);
    const entry = { type: "count_adjustment",kind: "idea",before: 1,delta: 2,after: 3,reason: "test",admin: "admin",at: 123456 };
    const history = await appendBadgeManagementHistory(player,entry);
    assert.equal(history.status,"ok");
    assert.deepEqual(getBadgeManagementHistory(player),[entry]);
    assert.equal(validateBadgeRecord(readPlayerRecord(player,"badges").value),true);
    player.failKey = "badge:v4:rec:badges:slot:1:chunk:0";
    const failed = await setBadgeEarnedAt(player,"play-1",999999);
    assert.equal(failed.status,"error");
    assert.equal(getBadgeEarnedAt(player,"play-1"),123456);
});

test("badge record validator rejects malformed earned timestamps and management history",() => {
    const base = {
        ownedIds: [],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: {}
    };
    const invalidEarned = structuredClone(base);
    invalidEarned.legacyMetadata["badge:earned_at_v1"] = "{bad";
    assert.equal(validateBadgeRecord(invalidEarned),false);
    const invalidHistory = structuredClone(base);
    invalidHistory.legacyMetadata["badge:management_history_v1"] = JSON.stringify([{ type: "count_adjustment",kind: "idea",before: 1,delta: 1,after: 9,reason: "bad",admin: "admin",at: 1 }]);
    assert.equal(validateBadgeRecord(invalidHistory),false);
});

test("badge display order upgrades legacy order into the canonical badge record",async() => {
    const player = new MockPlayer();
    player.id = "badge-display-order-player";
    const record = {
        ownedIds: ["play-1","play-2"],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: ["play-1"],
        displayOrderLegacyRaw: JSON.stringify(["play-1"]),
        legacyMetadata: {}
    };
    await writePlayerRecord(player,"badges",record);
    assert.equal((await loadBadgeState(player)).status,"ok");
    assert.deepEqual(getBadgeDisplayOrder(player),["play-1"]);
    const migrated = await setBadgeDisplayOrder(player,["play-1"]);
    assert.equal(migrated.status,"ok");
    assert.deepEqual(readPlayerRecord(player,"badges").value.displayOrder,["play-1"]);
    const changed = await setBadgeDisplayOrder(player,["play-2"]);
    assert.equal(changed.status,"ok");
    assert.deepEqual(getBadgeDisplayOrder(player),["play-2"]);
    player.failKey = "badge:v4:rec:badges:slot:1:chunk:0";
    const failed = await setBadgeDisplayOrder(player,["play-1"]);
    assert.equal(failed.status,"error");
    assert.deepEqual(getBadgeDisplayOrder(player),["play-2"]);
});

test("badge record validator rejects duplicate canonical display order IDs",() => {
    const record = {
        ownedIds: ["play-1"],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        displayOrder: ["play-1","play-1"],
        legacyMetadata: {}
    };
    assert.equal(validateBadgeRecord(record),false);
    const tooMany = { ...record,displayOrder: Array.from({ length: 11 },(_,index) => `badge-${index}`) };
    tooMany.legacyMetadata = {};
    assert.equal(validateBadgeRecord(tooMany),false);
});

test("operator history state uses the internal badge record",async() => {
    const player = new MockPlayer();
    player.id = "operator-history-player";
    const record = {
        ownedIds: [],
        rankTagsAtMigration: [],
        rankState: { normalOrder: [],lockedOrder: [],selectedNormal: null,selectedLocked: null,displayEnabled: true },
        displayOrderLegacy: null,
        displayOrderLegacyRaw: null,
        legacyMetadata: { "badge:was_operator_v1": true }
    };
    await writePlayerRecord(player,"badges",record);
    assert.equal((await loadBadgeState(player)).status,"ok");
    assert.equal(getWasOperator(player),true);
    const saved = await setWasOperator(player,false);
    assert.equal(saved.status,"ok");
    assert.equal(getWasOperator(player),false);
    assert.equal(readPlayerRecord(player,"badges").value.legacyMetadata["badge:was_operator_v1"],false);
});

test("JST login-day calculation increments once for the same day and consecutive dates",() => {
    assert.deepEqual(calculateLoginDayUpdate("2026-12-12","2026-12-12",5,12,"2026-12-11"),{
        status: "ok",
        changed: false
    });
    assert.deepEqual(calculateLoginDayUpdate("2026-12-12","2026-12-11",5,12,"2026-12-11"),{
        status: "ok",
        changed: true,
        streak: 6,
        totalDays: 13,
        lastDate: "2026-12-12"
    });
});

test("JST login-day calculation resets the streak after a missed day",() => {
    assert.deepEqual(calculateLoginDayUpdate("2026-12-12","2026-12-10",8,12,"2026-12-11"),{
        status: "ok",
        changed: true,
        streak: 1,
        totalDays: 13,
        lastDate: "2026-12-12"
    });
});

test("JST login-day calculation rejects invalid counter state",() => {
    assert.equal(calculateLoginDayUpdate("2026-12-12","2026-12-11",-1,12,"2026-12-11").status,"error");
    assert.equal(calculateLoginDayUpdate("2026-12-12","2026-12-11",1,1.5,"2026-12-11").status,"error");
    assert.equal(calculateLoginDayUpdate("2026-12-12",123,1,1,"2026-12-11").status,"error");
    assert.equal(calculateLoginDayUpdate("2026-02-30","2026-02-29",1,1,"2026-02-29").status,"error");
});

test("login statistics migrate into the stats record and persist future day updates",async() => {
    const player = new MockPlayer();
    player.id = "login-stats-player";
    player.setDynamicProperty("badge:login_streak",4);
    player.setDynamicProperty("badge:total_login_days",12);
    player.setDynamicProperty("badge:last_login_date","2026-12-11");
    await writePlayerRecord(player,"stats",{
        "badge:playtime_seconds": 3600,
        "badge:login_streak": 3,
        "badge:total_login_days": 10,
        "badge:last_login_date": "2026-12-10"
    });
    const loaded = await loadStatsState(player);
    assert.equal(loaded.status,"ok");
    assert.equal(loaded.mergedLegacyChanges,true);
    assert.equal(getLoginStreak(player),4);
    assert.equal(getTotalLoginDays(player),12);
    assert.equal(getLastLoginDate(player),"2026-12-11");
    assert.equal(readPlayerRecord(player,"stats").value._v4LoginAdapter,1);
    const saved = await setLoginDayState(player,{ streak: 5,totalDays: 13,lastDate: "2026-12-12" });
    assert.equal(saved.status,"ok");
    assert.equal(getLoginStreak(player),5);
    assert.equal(getTotalLoginDays(player),13);
    assert.equal(getLastLoginDate(player),"2026-12-12");
    assert.equal(readPlayerRecord(player,"stats").value["badge:playtime_seconds"],3600);
    await unloadStatsState(player.id);
});

test("login stats do not reapply stale legacy values after a v4 update",async() => {
    const player = new MockPlayer();
    player.id = "login-stats-stale-player";
    player.setDynamicProperty("badge:login_streak",5);
    player.setDynamicProperty("badge:total_login_days",20);
    player.setDynamicProperty("badge:last_login_date","2026-12-11");
    await writePlayerRecord(player,"stats",{
        "badge:login_streak": 5,
        "badge:total_login_days": 20,
        "badge:last_login_date": "2026-12-11"
    });
    assert.equal((await loadStatsState(player)).status,"ok");
    assert.equal((await setLoginDayState(player,{ streak: 1,totalDays: 21,lastDate: "2026-12-12" })).status,"ok");
    await unloadStatsState(player.id);
    assert.equal((await loadStatsState(player)).status,"ok");
    assert.equal(getLoginStreak(player),1);
    assert.equal(getTotalLoginDays(player),21);
    assert.equal(getLastLoginDate(player),"2026-12-12");
    await unloadStatsState(player.id);
});

test("stats adapter rejects invalid stored login dates without overwriting the record",async() => {
    const player = new MockPlayer();
    player.id = "invalid-login-stats-player";
    await writePlayerRecord(player,"stats",{"badge:last_login_date":"2026-02-30"});
    const loaded = await loadStatsState(player);
    assert.equal(loaded.status,"error");
    assert.equal(readPlayerRecord(player,"stats").value["badge:last_login_date"],"2026-02-30");
});

test("violation adapter loads paged records and persists additions, reductions, and decay",async() => {
    const player = new MockPlayer();
    player.id = "violation-adapter-player";
    const record1 = { id: 1,timestamp: 1000,action: "addition",delta: 5,description: "first",admin: "admin",relatedId: 0 };
    const record2 = { id: 2,timestamp: 2000,action: "manual_reduction",delta: -1,description: "second",admin: "admin",relatedId: 0 };
    const page = { schema: "badge-v4-violation-page-v1",pageIndex: 0,entries: [
        { id: "1",value: JSON.stringify(record1) },
        { id: "2",value: JSON.stringify(record2) }
    ] };
    await writePlayerRecord(player,"violations",{
        "server:violation_points": 4,
        "server:violation_last_add": 1000,
        "server:violation_decay_periods": 0,
        "server:violation_decay_check_day": "2026-12-11",
        recordCountLegacy: 2,
        recordPageCount: 1,
        records: {}
    });
    await writePlayerRecord(player,"violations_000000",page);
    assert.equal((await loadViolationState(player)).status,"ok");
    assert.equal(getViolationPoints(player),4);
    assert.equal(getViolationRecordCount(player),2);
    assert.deepEqual((await getViolationRecord(player,1)).record,record1);
    const all = await getViolationRecords(player);
    assert.equal(all.status,"ok");
    assert.equal(all.records.length,2);
    const added = await applyViolationAdjustment(player,3,{
        action: "addition",
        description: "third",
        admin: "admin"
    },{ lastAdd: 3000,resetDecay: true });
    assert.equal(added.status,"ok");
    assert.equal(getViolationPoints(player),7);
    assert.equal(getViolationRecordCount(player),3);
    assert.equal((await getViolationRecord(player,3)).record.action,"addition");
    const decayed = await updateViolationDecay(player,"2026-12-12",3200,100);
    assert.equal(decayed.status,"ok");
    assert.equal(getViolationPoints(player),5);
    assert.equal(getViolationRecordCount(player),4);
    assert.equal((await getViolationRecord(player,4)).record.action,"auto_reduction");
    const reduced = await applyViolationAdjustment(player,-2,{
        action: "manual_reduction",
        description: "manual",
        admin: "admin"
    });
    assert.equal(reduced.status,"ok");
    assert.equal(getViolationPoints(player),3);
    assert.equal(getViolationRecordCount(player),5);
    await unloadViolationState(player.id);
});

test("violation adapter retries a page-first append without duplicating an uncommitted record",async() => {
    const player = new MockPlayer();
    player.id = "violation-retry-player";
    const record = { id: 1,timestamp: 1000,action: "addition",delta: 2,description: "first",admin: "admin",relatedId: 0 };
    await writePlayerRecord(player,"violations",{
        "server:violation_points": 2,
        recordCountLegacy: 1,
        recordPageCount: 1,
        records: {}
    });
    await writePlayerRecord(player,"violations_000000",{
        schema: "badge-v4-violation-page-v1",
        pageIndex: 0,
        entries: [{ id: "1",value: JSON.stringify(record) }]
    });
    assert.equal((await loadViolationState(player)).status,"ok");
    player.failKey = "badge:v4:rec:violations:slot:1:chunk:0";
    const failed = await applyViolationAdjustment(player,1,{ action: "addition",description: "retry",admin: "admin" });
    assert.equal(failed.status,"error");
    assert.equal(getViolationPoints(player),2);
    assert.equal(getViolationRecordCount(player),1);
    player.failKey = null;
    const retried = await applyViolationAdjustment(player,1,{ action: "addition",description: "retry",admin: "admin" });
    assert.equal(retried.status,"ok");
    assert.equal(getViolationPoints(player),3);
    assert.equal(getViolationRecordCount(player),2);
    assert.equal((await getViolationRecord(player,2)).record.description,"retry");
    await unloadViolationState(player.id);
});

test("violation adapter writes a new page at the 64-record boundary",async() => {
    const player = new MockPlayer();
    player.id = "violation-page-boundary-player";
    const entries = [];
    for (let id = 1; id <= 64; id++) {
        const record = { id,timestamp: id,action: "addition",delta: 1,description: "entry " + id,admin: "admin",relatedId: 0 };
        entries.push({ id: String(id),value: JSON.stringify(record) });
    }
    await writePlayerRecord(player,"violations",{
        "server:violation_points": 64,
        recordCountLegacy: 64,
        recordPageCount: 1,
        records: {}
    });
    await writePlayerRecord(player,"violations_000000",{ schema: "badge-v4-violation-page-v1",pageIndex: 0,entries });
    assert.equal((await loadViolationState(player)).status,"ok");
    const saved = await applyViolationAdjustment(player,1,{ action: "addition",description: "entry 65",admin: "admin" });
    assert.equal(saved.status,"ok");
    assert.equal(getViolationRecordCount(player),65);
    assert.equal((await getViolationRecord(player,65)).record.description,"entry 65");
    assert.equal(readPlayerRecord(player,"violations").value.recordPageCount,2);
    await unloadViolationState(player.id);
});

test("violation adapter detects malformed pages when they are accessed",async() => {
    const player = new MockPlayer();
    player.id = "violation-invalid-page-player";
    await writePlayerRecord(player,"violations",{ recordCountLegacy: 1,recordPageCount: 1,records: {} });
    await writePlayerRecord(player,"violations_000000",{ schema: "wrong",pageIndex: 0,entries: [] });
    assert.equal((await loadViolationState(player)).status,"ok");
    const record = await getViolationRecord(player,1);
    assert.equal(record.status,"error");
    assert.equal(record.reason,"violation_page_read_failed");
    await unloadViolationState(player.id);
});

test("violation page and summary validators enforce page shape and count consistency",() => {
    const record = { id: 1,timestamp: 100,action: "addition",delta: 2,description: "test",admin: "admin",relatedId: 0 };
    const page = { schema: "badge-v4-violation-page-v1",pageIndex: 0,entries: [{ id: "1",value: JSON.stringify(record) }] };
    assert.equal(validateViolationPage(page,0),true);
    assert.equal(validateViolationPage({ ...page,entries: [{ id: "65",value: JSON.stringify({ ...record,id: 65 }) }] },0),false);
    assert.equal(validateViolationSummary({ recordCountLegacy: 1,recordPageCount: 1,records: {} }),true);
    assert.equal(validateViolationSummary({ recordCountLegacy: 65,recordPageCount: 1,records: {} }),false);
});

test("violation decay computes against the latest serialized last-add timestamp",async() => {
    const player = new MockPlayer();
    player.id = "violation-decay-race-player";
    await writePlayerRecord(player,"violations",{
        "server:violation_points": 5,
        "server:violation_last_add": 1000,
        "server:violation_decay_periods": 0,
        recordCountLegacy: 0,
        recordPageCount: 0,
        records: {}
    });
    assert.equal((await loadViolationState(player)).status,"ok");
    const added = applyViolationAdjustment(player,1,{
        action: "addition",
        description: "new activity",
        admin: "admin"
    },{ lastAdd: 2000,resetDecay: true });
    const decay = updateViolationDecay(player,"2026-12-12",2100,100);
    const [addResult,decayResult] = await Promise.all([added,decay]);
    assert.equal(addResult.status,"ok");
    assert.equal(decayResult.status,"ok");
    assert.equal(getViolationPoints(player),5);
    assert.equal(getViolationRecordCount(player),2);
    assert.equal((await getViolationRecord(player,2)).record.delta,-1);
    await unloadViolationState(player.id);
});

test("stats record validator accepts migrated gameplay counters and category JSON",() => {
    assert.equal(validateStatsRecord({
        "badge:playtime_seconds": 100,
        "badge:move_distance": 12.5,
        "badge:placed_blocks": 3,
        "badge:broken_blocks": 4,
        "badge:block_category_counts": JSON.stringify({
            placed: { wood: 1,stone: 2 },
            broken: { ore: 3,other: 4 }
        })
    }),true);
});

test("stats record validator rejects malformed gameplay counters and category JSON",() => {
    assert.equal(validateStatsRecord({ "badge:playtime_seconds": -1 }),false);
    assert.equal(validateStatsRecord({ "badge:move_distance": "12" }),false);
    assert.equal(validateStatsRecord({ "badge:placed_blocks": Infinity }),false);
    assert.equal(validateStatsRecord({ "badge:block_category_counts": "{broken json" }),false);
    assert.equal(validateStatsRecord({ "badge:block_category_counts": JSON.stringify({ placed: { unknown: 1 } }) }),false);
    assert.equal(validateStatsRecord({ "badge:block_category_counts": JSON.stringify({ other: { wood: 1 } }) }),false);
});
