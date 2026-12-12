const playerQueues = new WeakMap();

const isValidId = id => typeof id === "string" && id.length > 0 && id.length <= 128;
const isStoredValue = value => typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));
const errorText = error => String(error?.message ?? error ?? "Unknown error").slice(0,500);

function enqueue(player,task) {
    const previous = playerQueues.get(player) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    playerQueues.set(player,current);
    return current.finally(() => {
        if (playerQueues.get(player) === current) playerQueues.delete(player);
    });
}

function readValue(player,id,expectedType,validator = () => true) {
    if (!isValidId(id)) return { status: "error",reason: "invalid_id" };
    try {
        const value = player.getDynamicProperty(id);
        if (value === undefined) return { status: "missing" };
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
    if (!isValidId(id)) return { status: "error",reason: "invalid_id" };
    if (!isStoredValue(value)) return { status: "error",reason: "invalid_value" };
    if (!validator(value)) return { status: "error",reason: "validation_failed" };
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
    if (!validator(value)) return Promise.resolve({ status: "error",reason: "validation_failed" });
    let serialized;
    try {
        serialized = JSON.stringify(value);
    } catch (error) {
        return Promise.resolve({ status: "error",reason: "serialization_failed",message: errorText(error) });
    }
    if (typeof serialized !== "string") return Promise.resolve({ status: "error",reason: "serialization_failed" });
    return writeValue(player,id,serialized);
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
                if (player.getDynamicProperty(entry.id) !== entry.value) throw new Error("readback_mismatch:" + entry.id);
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
    getPlayerStorageBytes,
    readJson,
    readValue,
    writeJson,
    writeTransaction,
    writeValue
};
