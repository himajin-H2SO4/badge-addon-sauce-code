const PLAYTIME_FLUSH_INTERVAL_SECONDS = 60;
const PLAYTIME_RETRY_DELAY_MS = 10000;

function isValidPlaytimeState(state) {
    return state !== null
        && typeof state === "object"
        && Number.isFinite(state.savedSeconds)
        && state.savedSeconds >= 0
        && Number.isSafeInteger(state.pendingSeconds)
        && state.pendingSeconds >= 0
        && Number.isFinite(state.retryAt)
        && state.retryAt >= 0;
}

function createPlaytimeState(savedSeconds) {
    if (typeof savedSeconds !== "number" || !Number.isFinite(savedSeconds) || savedSeconds < 0) return null;
    return { savedSeconds,pendingSeconds: 0,retryAt: 0 };
}

function advancePlaytimeState(state) {
    if (!isValidPlaytimeState(state)) return { status: "error",reason: "invalid_playtime_state" };
    const pendingSeconds = state.pendingSeconds + 1;
    const totalSeconds = state.savedSeconds + pendingSeconds;
    if (!Number.isSafeInteger(pendingSeconds) || !Number.isFinite(totalSeconds) || totalSeconds <= state.savedSeconds + state.pendingSeconds) return { status: "error",reason: "playtime_overflow" };
    state.pendingSeconds = pendingSeconds;
    return {
        status: "ok",
        totalSeconds,
        flushDue: pendingSeconds >= PLAYTIME_FLUSH_INTERVAL_SECONDS
    };
}

function isPlaytimeFlushReady(state,now) {
    return isValidPlaytimeState(state)
        && Number.isFinite(now)
        && now >= state.retryAt
        && state.pendingSeconds >= PLAYTIME_FLUSH_INTERVAL_SECONDS;
}

function commitPlaytimeState(state,totalSeconds) {
    if (!isValidPlaytimeState(state) || !Number.isFinite(totalSeconds) || totalSeconds !== state.savedSeconds + state.pendingSeconds) {
        return { status: "error",reason: "playtime_commit_mismatch" };
    }
    state.savedSeconds = totalSeconds;
    state.pendingSeconds = 0;
    state.retryAt = 0;
    return { status: "ok",savedSeconds: state.savedSeconds };
}

function deferPlaytimeFlush(state,now) {
    if (!isValidPlaytimeState(state) || !Number.isFinite(now) || now < 0) return false;
    state.retryAt = now + PLAYTIME_RETRY_DELAY_MS;
    return true;
}

export {
    PLAYTIME_FLUSH_INTERVAL_SECONDS,
    advancePlaytimeState,
    commitPlaytimeState,
    createPlaytimeState,
    deferPlaytimeFlush,
    isPlaytimeFlushReady
};
