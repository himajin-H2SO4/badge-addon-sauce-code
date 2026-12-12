import { readPlayerRecord,writePlayerRecord } from "./record-store-v4.js";

const VIOLATION_PAGE_SCHEMA = "badge-v4-violation-page-v1";
const RECORDS_PER_PAGE = 64;
const MAX_VIOLATION_PAGES = 10000;
const POINTS_PROPERTY = "server:violation_points";
const LAST_ADD_PROPERTY = "server:violation_last_add";
const DECAY_PERIODS_PROPERTY = "server:violation_decay_periods";
const DECAY_CHECK_PROPERTY = "server:violation_decay_check_day";
const states = new Map();
const queues = new Map();
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function isDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function violationPageId(index) {
    return "violations_" + String(index).padStart(6,"0");
}

function validateViolationRecord(value,id) {
    return isObject(value)
        && value.id === id
        && Number.isFinite(value.timestamp)
        && value.timestamp >= 0
        && typeof value.action === "string"
        && Number.isSafeInteger(value.delta)
        && typeof value.description === "string"
        && value.description.length <= 200
        && typeof value.admin === "string"
        && value.admin.length <= 40
        && Number.isSafeInteger(value.relatedId);
}

function validateViolationPage(page,pageIndex) {
    if (!isObject(page) || page.schema !== VIOLATION_PAGE_SCHEMA || page.pageIndex !== pageIndex || !Array.isArray(page.entries) || page.entries.length > RECORDS_PER_PAGE) return false;
    const seen = new Set();
    let previous = 0;
    for (const entry of page.entries) {
        if (!isObject(entry) || typeof entry.id !== "string" || !/^[1-9]\d*$/.test(entry.id) || typeof entry.value !== "string" || seen.has(entry.id)) return false;
        const id = Number(entry.id);
        if (!Number.isSafeInteger(id) || id < pageIndex * RECORDS_PER_PAGE + 1 || id > (pageIndex + 1) * RECORDS_PER_PAGE || id <= previous) return false;
        let value;
        try {
            value = JSON.parse(entry.value);
        } catch {
            return false;
        }
        if (!validateViolationRecord(value,id)) return false;
        seen.add(entry.id);
        previous = id;
    }
    return true;
}

function validateViolationSummary(summary) {
    if (!isObject(summary) || !isObject(summary.records) || Object.keys(summary.records).length !== 0) return false;
    const points = summary[POINTS_PROPERTY];
    const lastAdd = summary[LAST_ADD_PROPERTY];
    const decayPeriods = summary[DECAY_PERIODS_PROPERTY];
    const decayCheck = summary[DECAY_CHECK_PROPERTY];
    const count = summary.recordCountLegacy;
    if (points !== undefined && (typeof points !== "number" || !Number.isFinite(points) || points < 0)) return false;
    if (lastAdd !== undefined && (typeof lastAdd !== "number" || !Number.isFinite(lastAdd) || lastAdd < 0)) return false;
    if (decayPeriods !== undefined && (typeof decayPeriods !== "number" || !Number.isFinite(decayPeriods) || decayPeriods < 0)) return false;
    if (decayCheck !== undefined && !isDateKey(decayCheck)) return false;
    if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) return false;
    if (!Number.isSafeInteger(summary.recordPageCount) || summary.recordPageCount < 0 || summary.recordPageCount > MAX_VIOLATION_PAGES) return false;
    const normalizedCount = count ?? 0;
    return summary.recordPageCount === Math.ceil(normalizedCount / RECORDS_PER_PAGE);
}

function enqueue(player,task) {
    const playerId = player.id;
    const previous = queues.get(playerId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    queues.set(playerId,current);
    return current.finally(() => {
        if (queues.get(playerId) === current) queues.delete(playerId);
    });
}

async function loadViolationState(player) {
    if (!player || typeof player.id !== "string" || player.id.length === 0) return { status: "error",reason: "invalid_player" };
    if (states.has(player.id)) return { status: "ok",loaded: false };
    return enqueue(player,async() => {
        const summaryResult = readPlayerRecord(player,"violations",validateViolationSummary);
        if (summaryResult.status !== "ok") {
            states.delete(player.id);
            return { status: "error",reason: "violation_summary_unavailable",detail: summaryResult };
        }
        states.set(player.id,{ summary: { ...summaryResult.value },pages: new Map() });
        return { status: "ok",loaded: true,recordCount: summaryResult.value.recordCountLegacy ?? 0,pageCount: summaryResult.value.recordPageCount };
    }).catch(error => {
        states.delete(player.id);
        return { status: "error",reason: "violation_state_load_failed",message: String(error?.message ?? error).slice(0,500) };
    });
}

function isViolationStateLoaded(player) {
    return Boolean(player && typeof player.id === "string" && states.has(player.id));
}

function getViolationState(player) {
    if (!isViolationStateLoaded(player)) return { points: 0,lastAdd: 0,decayPeriods: 0,decayCheckDay: undefined,recordCount: 0 };
    const summary = states.get(player.id).summary;
    return {
        points: Math.max(0,Math.floor(summary[POINTS_PROPERTY] ?? 0)),
        lastAdd: summary[LAST_ADD_PROPERTY] ?? 0,
        decayPeriods: Math.max(0,Math.floor(summary[DECAY_PERIODS_PROPERTY] ?? 0)),
        decayCheckDay: summary[DECAY_CHECK_PROPERTY],
        recordCount: summary.recordCountLegacy ?? 0
    };
}

function getViolationPoints(player) {
    return getViolationState(player).points;
}

function getViolationRecordCount(player) {
    return getViolationState(player).recordCount;
}

function readViolationPage(player,pageIndex) {
    const state = states.get(player.id);
    if (!state) return { status: "error",reason: "violation_state_not_loaded" };
    if (state.pages.has(pageIndex)) return { status: "ok",value: state.pages.get(pageIndex) };
    if (pageIndex < 0 || pageIndex >= state.summary.recordPageCount) return { status: "missing" };
    const result = readPlayerRecord(player,violationPageId(pageIndex),value => validateViolationPage(value,pageIndex));
    if (result.status !== "ok") return { status: "error",reason: "violation_page_read_failed",pageIndex,detail: result };
    state.pages.set(pageIndex,result.value);
    while (state.pages.size > 4) state.pages.delete(state.pages.keys().next().value);
    return { status: "ok",value: result.value };
}

async function getViolationRecord(player,id) {
    if (!Number.isSafeInteger(id) || id < 1 || !isViolationStateLoaded(player)) return { status: "error",reason: "invalid_violation_record_id" };
    const state = states.get(player.id);
    const count = state.summary.recordCountLegacy ?? 0;
    if (id > count) return { status: "missing" };
    const pageIndex = Math.floor((id - 1) / RECORDS_PER_PAGE);
    const page = readViolationPage(player,pageIndex);
    if (page.status !== "ok") return page;
    const entry = page.value.entries.find(value => Number(value.id) === id);
    if (!entry) return { status: "error",reason: "violation_record_missing",id };
    try {
        const record = JSON.parse(entry.value);
        return validateViolationRecord(record,id) ? { status: "ok",record } : { status: "error",reason: "violation_record_invalid",id };
    } catch {
        return { status: "error",reason: "violation_record_invalid",id };
    }
}

async function getViolationRecords(player,yieldTick = async() => {}) {
    if (!isViolationStateLoaded(player)) return { status: "error",reason: "violation_state_not_loaded" };
    const state = states.get(player.id);
    const count = state.summary.recordCountLegacy ?? 0;
    const records = [];
    for (let pageIndex = 0; pageIndex < state.summary.recordPageCount; pageIndex++) {
        const page = readViolationPage(player,pageIndex);
        if (page.status !== "ok") return page;
        for (const entry of page.value.entries) {
            const id = Number(entry.id);
            if (id > count) continue;
            try {
                const record = JSON.parse(entry.value);
                if (!validateViolationRecord(record,id)) return { status: "error",reason: "violation_record_invalid",id };
                records.push(record);
            } catch {
                return { status: "error",reason: "violation_record_invalid",id };
            }
        }
        if (yieldTick && (pageIndex + 1) % 32 === 0) await yieldTick();
    }
    if (records.length !== count) return { status: "error",reason: "violation_record_count_mismatch",expected: count,actual: records.length };
    return { status: "ok",records };
}

async function persistSummary(player,current,patch,newRecord) {
    let createdRecord = null;
    let nextCount = current.summary.recordCountLegacy ?? 0;
    if (newRecord) {
        nextCount++;
        const pageIndex = Math.floor((nextCount - 1) / RECORDS_PER_PAGE);
        const firstId = pageIndex * RECORDS_PER_PAGE + 1;
        let existingPage = { schema: VIOLATION_PAGE_SCHEMA,pageIndex,entries: [] };
        if (pageIndex < current.summary.recordPageCount) {
            const pageResult = readViolationPage(player,pageIndex);
            if (pageResult.status !== "ok") return { status: "error",reason: "violation_page_read_failed",pageIndex,detail: pageResult };
            existingPage = pageResult.value;
        }
        const pageEntries = existingPage.entries.filter(entry => Number(entry.id) >= firstId && Number(entry.id) < nextCount);
        if (pageEntries.length !== nextCount - firstId) return { status: "error",reason: "violation_record_gap",pageIndex };
        const record = {
            id: nextCount,
            timestamp: newRecord.timestamp,
            action: newRecord.action,
            delta: newRecord.delta,
            description: newRecord.description,
            admin: newRecord.admin,
            relatedId: newRecord.relatedId
        };
        if (!validateViolationRecord(record,nextCount)) return { status: "error",reason: "invalid_violation_record" };
        pageEntries.push({ id: String(nextCount),value: JSON.stringify(record) });
        const page = { schema: VIOLATION_PAGE_SCHEMA,pageIndex,entries: pageEntries };
        const pageWrite = await writePlayerRecord(player,violationPageId(pageIndex),page,value => validateViolationPage(value,pageIndex));
        if (pageWrite.status !== "ok") return { status: "error",reason: "violation_page_write_failed",detail: pageWrite };
        createdRecord = record;
        current.pages.set(pageIndex,page);
        while (current.pages.size > 4) current.pages.delete(current.pages.keys().next().value);
    }
    const nextSummary = {
        ...current.summary,
        ...patch,
        recordCountLegacy: nextCount,
        recordPageCount: Math.ceil(nextCount / RECORDS_PER_PAGE),
        records: {}
    };
    const summaryWrite = await writePlayerRecord(player,"violations",nextSummary,validateViolationSummary);
    if (summaryWrite.status !== "ok") return { status: "error",reason: "violation_summary_write_failed",detail: summaryWrite };
    const verified = readPlayerRecord(player,"violations",validateViolationSummary);
    if (verified.status !== "ok") return { status: "error",reason: "violation_summary_verification_failed",detail: verified };
    states.set(player.id,{ summary: { ...verified.value },pages: current.pages });
    return { status: "ok",record: createdRecord ? { ...createdRecord } : null };
}

function applyViolationAdjustment(player,delta,record,options = {}) {
    if (!Number.isSafeInteger(delta) || delta === 0 || !isObject(record)) return Promise.resolve({ status: "error",reason: "invalid_violation_adjustment" });
    if (!isViolationStateLoaded(player)) return Promise.resolve({ status: "error",reason: "violation_state_not_loaded" });
    return enqueue(player,async() => {
        const current = states.get(player.id);
        if (!current) return { status: "error",reason: "violation_state_not_loaded" };
        const before = Math.max(0,Math.floor(current.summary[POINTS_PROPERTY] ?? 0));
        const after = before + delta;
        if (!Number.isSafeInteger(after) || after < 0) return { status: "error",reason: "violation_points_out_of_range",before,delta };
        const patch = { [POINTS_PROPERTY]: after };
        if (options.lastAdd !== undefined) patch[LAST_ADD_PROPERTY] = options.lastAdd;
        if (options.resetDecay === true) patch[DECAY_PERIODS_PROPERTY] = 0;
        const safeRecord = {
            timestamp: Number.isFinite(record.timestamp) && record.timestamp >= 0 ? record.timestamp : Date.now(),
            action: String(record.action ?? "unknown"),
            delta,
            description: String(record.description ?? "").slice(0,200),
            admin: String(record.admin ?? "").slice(0,40),
            relatedId: Number.isSafeInteger(record.relatedId) ? record.relatedId : 0
        };
        const saved = await persistSummary(player,current,patch,safeRecord);
        if (saved.status !== "ok") return saved;
        return { status: "ok",before,after,record:saved.record };
    }).catch(error => ({
        status: "error",
        reason: "violation_adjustment_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function updateViolationDecay(player,today,now,decayMs) {
    if (!isDateKey(today) || typeof now !== "number" || !Number.isFinite(now) || now < 0 || typeof decayMs !== "number" || !Number.isFinite(decayMs) || decayMs <= 0) {
        return Promise.resolve({ status: "error",reason: "invalid_violation_decay_update" });
    }
    if (!isViolationStateLoaded(player)) return Promise.resolve({ status: "error",reason: "violation_state_not_loaded" });
    return enqueue(player,async() => {
        const current = states.get(player.id);
        if (!current) return { status: "error",reason: "violation_state_not_loaded" };
        const points = Math.max(0,Math.floor(current.summary[POINTS_PROPERTY] ?? 0));
        const lastAdd = current.summary[LAST_ADD_PROPERTY] ?? 0;
        const processedPeriods = Math.max(0,Math.floor(current.summary[DECAY_PERIODS_PROPERTY] ?? 0));
        let elapsedPeriods = processedPeriods;
        let reduction = 0;
        if (lastAdd > 0) {
            const elapsed = Math.floor((now - lastAdd) / decayMs);
            const due = elapsed - processedPeriods;
            if (due > 0) {
                elapsedPeriods = elapsed;
                reduction = Math.min(points,due);
            }
        }
        const patch = { [DECAY_CHECK_PROPERTY]: today };
        if (reduction > 0) {
            patch[POINTS_PROPERTY] = points - reduction;
            patch[DECAY_PERIODS_PROPERTY] = elapsedPeriods;
            const record = {
                timestamp: now,
                action: "auto_reduction",
                delta: -reduction,
                description: "180日間違反点数の追加がなかったため自動減点",
                admin: "システム",
                relatedId: 0
            };
            return persistSummary(player,current,patch,record);
        }
        if (elapsedPeriods > processedPeriods) patch[DECAY_PERIODS_PROPERTY] = elapsedPeriods;
        return persistSummary(player,current,patch,null);
    }).catch(error => ({
        status: "error",
        reason: "violation_decay_update_failed",
        message: String(error?.message ?? error).slice(0,500)
    }));
}

function unloadViolationState(playerId) {
    if (typeof playerId !== "string" || playerId.length === 0) return Promise.resolve();
    const pending = queues.get(playerId);
    if (!pending) {
        states.delete(playerId);
        return Promise.resolve();
    }
    return pending.catch(() => undefined).then(() => {
        states.delete(playerId);
    });
}

export {
    applyViolationAdjustment,
    getViolationPoints,
    getViolationRecord,
    getViolationRecordCount,
    getViolationRecords,
    getViolationState,
    isViolationStateLoaded,
    loadViolationState,
    unloadViolationState,
    updateViolationDecay,
    validateViolationPage,
    validateViolationSummary
};
