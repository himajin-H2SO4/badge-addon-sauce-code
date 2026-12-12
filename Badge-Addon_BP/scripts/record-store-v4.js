import { readValue,writeTransaction } from "./storage-v4.js";
import { decodeRecord,encodeRecord } from "./record-codec-v4.js";

const RECORD_PREFIX = "badge:v4:rec:";
const RECORD_SCHEMA = "badge-v4-record-slot-v1";
const POINTER_SCHEMA = "badge-v4-record-pointer-v1";
const CHUNK_BYTES = 8192;
const MAX_CHUNKS = 64;
const MAX_RECORD_ID_LENGTH = 32;
const recordWriteQueues = new Map();

function enqueueRecordWrite(player,recordId,task) {
    const playerKey = typeof player?.id === "string" && player.id.length > 0 ? player.id : player;
    let queues = recordWriteQueues.get(playerKey);
    if (!queues) {
        queues = new Map();
        recordWriteQueues.set(playerKey,queues);
    }
    const previous = queues.get(recordId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    queues.set(recordId,current);
    return current.finally(() => {
        if (queues.get(recordId) === current) {
            queues.delete(recordId);
            if (queues.size === 0) recordWriteQueues.delete(playerKey);
        }
    });
}

function isValidRecordId(recordId) {
    return typeof recordId === "string"
        && recordId.length > 0
        && recordId.length <= MAX_RECORD_ID_LENGTH
        && /^[a-z0-9_-]+$/.test(recordId);
}

function pointerId(recordId) {
    return RECORD_PREFIX + recordId + ":active";
}

function slotMetaId(recordId,slot) {
    return RECORD_PREFIX + recordId + ":slot:" + slot + ":meta";
}

function chunkId(recordId,slot,index) {
    return RECORD_PREFIX + recordId + ":slot:" + slot + ":chunk:" + index;
}

function parseJsonValue(result,validator) {
    if (result.status !== "ok") return result;
    try {
        const value = JSON.parse(result.value);
        if (!validator(value)) return { status: "error",reason: "metadata_validation_failed" };
        return { status: "ok",value };
    } catch (error) {
        return { status: "error",reason: "metadata_invalid_json",message: String(error?.message ?? error).slice(0,500) };
    }
}

function validatePointer(value) {
    return value !== null
        && typeof value === "object"
        && !Array.isArray(value)
        && value.schema === POINTER_SCHEMA
        && (value.slot === 0 || value.slot === 1)
        && Number.isSafeInteger(value.revision)
        && value.revision > 0;
}

function validateSlotMeta(value,expectedRevision) {
    return value !== null
        && typeof value === "object"
        && !Array.isArray(value)
        && value.schema === RECORD_SCHEMA
        && Number.isSafeInteger(value.revision)
        && value.revision === expectedRevision
        && Number.isInteger(value.chunkCount)
        && value.chunkCount > 0
        && value.chunkCount <= MAX_CHUNKS
        && Number.isInteger(value.totalBytes)
        && value.totalBytes > 0
        && value.maxChunkBytes === CHUNK_BYTES;
}

function readPlayerRecord(player,recordId,validator = () => true) {
    if (!isValidRecordId(recordId)) return { status: "error",reason: "invalid_record_id" };
    const pointerResult = parseJsonValue(readValue(player,pointerId(recordId),"string"),validatePointer);
    if (pointerResult.status === "missing") return { status: "missing" };
    if (pointerResult.status !== "ok") return pointerResult;
    const pointer = pointerResult.value;
    const metaResult = parseJsonValue(
        readValue(player,slotMetaId(recordId,pointer.slot),"string"),
        value => validateSlotMeta(value,pointer.revision)
    );
    if (metaResult.status !== "ok") return { status: "error",reason: "active_slot_metadata_unavailable",detail: metaResult };
    const meta = metaResult.value;
    const chunks = [];
    for (let index = 0; index < meta.chunkCount; index++) {
        const chunk = readValue(player,chunkId(recordId,pointer.slot,index),"string");
        if (chunk.status !== "ok") return { status: "error",reason: "record_chunk_unavailable",index,detail: chunk };
        chunks.push(chunk.value);
    }
    return decodeRecord({
        status: "ok",
        format: "badge-v4-chunked-json-v1",
        chunkCount: meta.chunkCount,
        totalBytes: meta.totalBytes,
        maxChunkBytes: meta.maxChunkBytes,
        chunks
    },validator);
}

function writePlayerRecordUnlocked(player,recordId,value,validator = () => true) {
    if (!isValidRecordId(recordId)) return Promise.resolve({ status: "error",reason: "invalid_record_id" });
    const currentPointerResult = parseJsonValue(readValue(player,pointerId(recordId),"string"),validatePointer);
    if (currentPointerResult.status !== "ok" && currentPointerResult.status !== "missing") {
        return Promise.resolve({ status: "error",reason: "active_pointer_unreadable",detail: currentPointerResult });
    }
    const currentPointer = currentPointerResult.status === "ok" ? currentPointerResult.value : null;
    const nextSlot = currentPointer ? 1 - currentPointer.slot : 0;
    const nextRevision = currentPointer ? currentPointer.revision + 1 : 1;
    if (!Number.isSafeInteger(nextRevision)) return Promise.resolve({ status: "error",reason: "revision_overflow" });
    const encoded = encodeRecord(value,validator,CHUNK_BYTES);
    if (encoded.status !== "ok") return Promise.resolve(encoded);
    if (encoded.chunkCount > MAX_CHUNKS) {
        return Promise.resolve({ status: "error",reason: "record_too_many_chunks",maxChunks: MAX_CHUNKS });
    }
    const slotMeta = {
        schema: RECORD_SCHEMA,
        revision: nextRevision,
        chunkCount: encoded.chunkCount,
        totalBytes: encoded.totalBytes,
        maxChunkBytes: CHUNK_BYTES
    };
    const pointer = {
        schema: POINTER_SCHEMA,
        slot: nextSlot,
        revision: nextRevision
    };
    const entries = encoded.chunks.map((chunk,index) => ({
        id: chunkId(recordId,nextSlot,index),
        value: chunk,
        validator: stored => typeof stored === "string"
    }));
    entries.push({
        id: slotMetaId(recordId,nextSlot),
        value: JSON.stringify(slotMeta),
        validator: stored => {
            try {
                return validateSlotMeta(JSON.parse(stored),nextRevision);
            } catch {
                return false;
            }
        }
    });
    entries.push({
        id: pointerId(recordId),
        value: JSON.stringify(pointer),
        validator: stored => {
            try {
                const parsed = JSON.parse(stored);
                return validatePointer(parsed) && parsed.slot === nextSlot && parsed.revision === nextRevision;
            } catch {
                return false;
            }
        }
    });
    return writeTransaction(player,entries).then(result => {
        if (result.status !== "ok") return result;
        const verified = readPlayerRecord(player,recordId,validator);
        if (verified.status !== "ok") {
            return { status: "error",reason: "post_commit_verification_failed",detail: verified };
        }
        return { status: "ok",revision: nextRevision,slot: nextSlot,chunkCount: encoded.chunkCount,totalBytes: encoded.totalBytes };
    });
}

function writePlayerRecord(player,recordId,value,validator = () => true) {
    if (!isValidRecordId(recordId)) return Promise.resolve({ status: "error",reason: "invalid_record_id" });
    return enqueueRecordWrite(player,recordId,() => writePlayerRecordUnlocked(player,recordId,value,validator));
}

export {
    CHUNK_BYTES,
    MAX_CHUNKS,
    isValidRecordId,
    readPlayerRecord,
    writePlayerRecord
};
