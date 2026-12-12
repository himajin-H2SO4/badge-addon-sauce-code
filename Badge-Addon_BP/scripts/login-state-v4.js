function calculateLoginDayUpdate(today,lastDate,streak,totalDays,previousDate) {
    if (typeof today !== "string" || typeof previousDate !== "string" || !Number.isSafeInteger(streak) || streak < 0 || !Number.isSafeInteger(totalDays) || totalDays < 0) {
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
