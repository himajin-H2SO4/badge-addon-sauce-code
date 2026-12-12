import { getUtf8ByteLength,MAX_DYNAMIC_PROPERTY_STRING_BYTES } from "./storage-v4.js";

function encodeRecord(value,validator = () => true,maxChunkBytes = MAX_DYNAMIC_PROPERTY_STRING_BYTES) {
    if (!Number.isInteger(maxChunkBytes) || maxChunkBytes < 4 || maxChunkBytes > MAX_DYNAMIC_PROPERTY_STRING_BYTES) {
        return { status: "error",reason: "invalid_chunk_limit" };
    }
    try {
        if (!validator(value)) return { status: "error",reason: "validation_failed" };
    } catch (error) {
        return { status: "error",reason: "validator_failed",message: String(error?.message ?? error).slice(0,500) };
    }
    let serialized;
    try {
        serialized = JSON.stringify(value);
    } catch (error) {
        return { status: "error",reason: "serialization_failed",message: String(error?.message ?? error).slice(0,500) };
    }
    if (typeof serialized !== "string") return { status: "error",reason: "serialization_failed" };
    const chunks = [];
    let current = "";
    let currentBytes = 0;
    for (const character of serialized) {
        const characterBytes = getUtf8ByteLength(character);
        if (characterBytes > maxChunkBytes) return { status: "error",reason: "unencodable_character" };
        if (currentBytes + characterBytes > maxChunkBytes) {
            chunks.push(current);
            current = "";
            currentBytes = 0;
        }
        current += character;
        currentBytes += characterBytes;
    }
    if (current.length > 0) chunks.push(current);
    if (chunks.length === 0) return { status: "error",reason: "empty_serialization" };
    return {
        status: "ok",
        format: "badge-v4-chunked-json-v1",
        chunkCount: chunks.length,
        totalBytes: getUtf8ByteLength(serialized),
        maxChunkBytes,
        chunks
    };
}

function decodeRecord(encoded,validator = () => true) {
    if (!encoded || encoded.status !== "ok" || encoded.format !== "badge-v4-chunked-json-v1") {
        return { status: "error",reason: "invalid_chunk_envelope" };
    }
    if (!Number.isInteger(encoded.chunkCount) || encoded.chunkCount < 1 || !Array.isArray(encoded.chunks) || encoded.chunks.length !== encoded.chunkCount) {
        return { status: "error",reason: "invalid_chunk_count" };
    }
    if (!Number.isInteger(encoded.totalBytes) || encoded.totalBytes < 1) {
        return { status: "error",reason: "invalid_total_bytes" };
    }
    if (!Number.isInteger(encoded.maxChunkBytes) || encoded.maxChunkBytes < 4 || encoded.maxChunkBytes > MAX_DYNAMIC_PROPERTY_STRING_BYTES) {
        return { status: "error",reason: "invalid_chunk_limit" };
    }
    let serialized = "";
    let totalBytes = 0;
    for (const chunk of encoded.chunks) {
        if (typeof chunk !== "string" || chunk.length === 0) return { status: "error",reason: "invalid_chunk_value" };
        const bytes = getUtf8ByteLength(chunk);
        if (bytes > encoded.maxChunkBytes) return { status: "error",reason: "chunk_too_large" };
        serialized += chunk;
        totalBytes += bytes;
    }
    if (totalBytes !== encoded.totalBytes) return { status: "error",reason: "total_bytes_mismatch" };
    let value;
    try {
        value = JSON.parse(serialized);
    } catch (error) {
        return { status: "error",reason: "invalid_json",message: String(error?.message ?? error).slice(0,500) };
    }
    try {
        if (!validator(value)) return { status: "error",reason: "validation_failed" };
    } catch (error) {
        return { status: "error",reason: "validator_failed",message: String(error?.message ?? error).slice(0,500) };
    }
    return { status: "ok",value,totalBytes,chunkCount: encoded.chunkCount };
}

export {
    decodeRecord,
    encodeRecord
};
