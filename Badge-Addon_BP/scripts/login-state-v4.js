function isDateKey(value) {
    if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

function calculateLoginDayUpdate(today,lastDate,streak,totalDays,previousDate) {
    if (!isDateKey(today) || !isDateKey(previousDate) || (lastDate !== undefined && !isDateKey(lastDate)) || !Number.isSafeInteger(streak) || streak < 0 || !Number.isSafeInteger(totalDays) || totalDays < 0) {
        return { status: "error",reason: "invalid_login_state" };
    }
    if (lastDate === today) return { status: "ok",changed: false };
    return {
        status: "ok",
        changed: true,
        streak: lastDate === previousDate ? streak + 1 : 1,
        totalDays: totalDays + 1,
        lastDate: today
    };
}

export {
    calculateLoginDayUpdate
};
