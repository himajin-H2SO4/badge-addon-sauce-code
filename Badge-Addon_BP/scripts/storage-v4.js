const playerQueues = new Map();
const MAX_DYNAMIC_PROPERTY_STRING_BYTES = 32767;

const isValidId = id => typeof id === "string" && id.length > 0 && id.length <= 128;
const isStoredValue = value => typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
const errorText = error => String(error?.message ?? error ?? "Unknown error").slice(0,500);

function getUtf8ByteLength(value) {
    let bytes = 0;
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code <= 0x7f) {
            bytes++;
        } else if (code <= 0x7ff) {
            bytes += 2;
        } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
            const next = value.charCodeAt(i + 1);
            if (next >= 0xdc00 && next <= 0xdfff) {
                bytes += 4;
                i++;
            } else {
                bytes += 3;
            }
        } else {
            bytes += 3;
        }
    }
    return bytes;
}

function enqueue(player,task) {
    const key = typeof player?.id === "string" && player.id.length > 0 ? player.id : player;
    const previous = playerQueues.get(key) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    playerQueues.set(key,current);
    return current.finally(() => {
        if (playerQueues.get(key) === current) playerQueues.delete(key);
    });
}

function readValue(player,id,expectedType,validator = () => true) {
    if (!isValidId(id)) return { status: "error",reason: "invalid_id" };
    try {
        const value = player.getDynamicProperty(id);
        if (value === undefined) return { status: "missing" };
        if (!isStoredValue(value)) return { status: "error",reason: "unsupported_stored_value" };
        if (typeof value === "string" && getUtf8ByteLength(value) > MAX_DYNAMIC_PROPERTY_STRING_BYTES) {
            return { status: "error",reason: "stored_string_too_large" };
        }
        if (expectedType && typeof value !== expectedType) {
            return { status: "error",reason: "type_mismatch",actualType: typeof value };
        }
        if (!validator(value)) return { status: "error",reason: "validation_failed" };
        return { status: "ok",value };
    } catch (error) {
        return { status: "error",reason: "read_failed",message: errorText(error) };
    }
}

function readJson(player,id,validator = () => true) {
    const result = readValue(player,id,"string");
    if (result.status !== "ok") return result;
    try {
        const value = JSON.parse(result.value);
        if (!validator(value)) return { status: "error",reason: "validation_failed" };
        return { status: "ok",value };
    } catch (error) {
        return { status: "error",reason: "invalid_json",message: errorText(error) };
    }
}

function writeValue(player,id,value,validator = () => true) {
    if (!isValidId(id)) return Promise.resolve({ status: "error",reason: "invalid_id" });
    if (!isStoredValue(value)) return Promise.resolve({ status: "error",reason: "invalid_value" });
    if (typeof value === "string" && getUtf8ByteLength(value) > MAX_DYNAMIC_PROPERTY_STRING_BYTES) {
        return Promise.resolve({ status: "error",reason: "string_too_large",maxBytes: MAX_DYNAMIC_PROPERTY_STRING_BYTES });
    }
    try {
        if (!validator(value)) return Promise.resolve({ status: "error",reason: "validation_failed" });
    } catch (error) {
        return Promise.resolve({ status: "error",reason: "validator_failed",message: errorText(error) });
    }
    return enqueue(player,() => {
        let previous;
        try {
            previous = player.getDynamicProperty(id);
        } catch (error) {
            return { status: "error",reason: "read_before_write_failed",message: errorText(error) };
        }
        try {
            player.setDynamicProperty(id,value);
            const actual = player.getDynamicProperty(id);
            if (actual !== value) throw new Error("readback_mismatch");
            return { status: "ok",value };
        } catch (error) {
            let rollback = "not_needed";
            try {
                player.setDynamicProperty(id,previous);
                const restored = player.getDynamicProperty(id);
                if (restored !== previous) rollback = "verification_failed";
                else rollback = "ok";
            } catch (rollbackError) {
                rollback = "failed:" + errorText(rollbackError);
            }
            return { status: "error",reason: "write_failed",message: errorText(error),rollback };
        }
    });
}

function writeJson(player,id,value,validator = () => true) {
    try {
        if (!validator(value)) return Promise.resolve({ status: "error",reason: "validation_failed" });
    } catch (error) {
        return Promise.resolve({ status: "error",reason: "validator_failed",message: errorText(error) });
    }
    let serialized;
    try {
        serialized = JSON.stringify(value);
    } catch (error) {
        return Promise.resolve({ status: "error",reason: "serialization_failed",message: errorText(error) });
    }
    if (typeof serialized !== "string") return Promise.resolve({ status: "error",reason: "serialization_failed" });
    return writeValue(player,id,serialized,stored => {
        if (typeof stored !== "string") return false;
        try {
            return validator(JSON.parse(stored));
        } catch {
            return false;
        }
    });
}

function writeTransaction(player,entries) {
    if (!Array.isArray(entries) || entries.length === 0) {
        return Promise.resolve({ status: "error",reason: "invalid_entries" });
    }
    const ids = new Set();
    for (const entry of entries) {
        if (!entry || !isValidId(entry.id) || !isStoredValue(entry.value) || ids.has(entry.id)) {
            return Promise.resolve({ status: "error",reason: "invalid_or_duplicate_entry" });
        }
        if (typeof entry.value === "string" && getUtf8ByteLength(entry.value) > MAX_DYNAMIC_PROPERTY_STRING_BYTES) {
            return Promise.resolve({ status: "error",reason: "string_too_large",id: entry.id,maxBytes: MAX_DYNAMIC_PROPERTY_STRING_BYTES });
        }
        try {
            if (entry.validator && !entry.validator(entry.value)) {
                return Promise.resolve({ status: "error",reason: "validation_failed",id: entry.id });
            }
        } catch (error) {
            return Promise.resolve({ status: "error",reason: "validator_failed",id: entry.id,message: errorText(error) });
        }
        ids.add(entry.id);
    }
    return enqueue(player,() => {
        const previous = [];
        try {
            for (const entry of entries) previous.push({ id: entry.id,value: player.getDynamicProperty(entry.id) });
        } catch (error) {
            return { status: "error",reason: "snapshot_failed",message: errorText(error) };
        }
        try {
            for (const entry of entries) player.setDynamicProperty(entry.id,entry.value);
            for (const entry of entries) {
                const actual = player.getDynamicProperty(entry.id);
                if (actual !== entry.value) throw new Error("readback_mismatch:" + entry.id);
                if (entry.validator && !entry.validator(actual)) throw new Error("readback_validation_failed:" + entry.id);
            }
            return { status: "ok",written: entries.length };
        } catch (error) {
            const rollbackErrors = [];
            for (let i = previous.length - 1; i >= 0; i--) {
                const item = previous[i];
                try {
                    player.setDynamicProperty(item.id,item.value);
                    if (player.getDynamicProperty(item.id) !== item.value) rollbackErrors.push(item.id + ":verification_failed");
                } catch (rollbackError) {
                    rollbackErrors.push(item.id + ":" + errorText(rollbackError));
                }
            }
            return {
                status: "error",
                reason: "transaction_failed",
                message: errorText(error),
                rollback: rollbackErrors.length === 0 ? "ok" : "failed",
                rollbackErrors
            };
        }
    });
}

function getPlayerStorageBytes(player) {
    try {
        const bytes = player.getDynamicPropertyTotalByteCount();
        if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
            return { status: "error",reason: "invalid_byte_count" };
        }
        return { status: "ok",bytes };
    } catch (error) {
        return { status: "error",reason: "measurement_failed",message: errorText(error) };
    }
}

export {
    MAX_DYNAMIC_PROPERTY_STRING_BYTES,
    getPlayerStorageBytes,
    getUtf8ByteLength,
    readJson,
    readValue,
    writeJson,
    writeTransaction,
    writeValue
};
