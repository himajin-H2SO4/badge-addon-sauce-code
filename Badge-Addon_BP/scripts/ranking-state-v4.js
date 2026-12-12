function buildCompetitionRanking(rows,limit = 15) {
    if (!Array.isArray(rows)) return { status: "error",reason: "invalid_rows" };
    if (!Number.isInteger(limit) || limit < 1) return { status: "error",reason: "invalid_limit" };
    const normalized = [];
    for (const row of rows) {
        if (!row || typeof row.name !== "string" || typeof row.value !== "number" || !Number.isFinite(row.value) || row.value < 0) {
            return { status: "error",reason: "invalid_row" };
        }
        normalized.push({ name: row.name,value: row.value });
    }
    normalized.sort((a,b) => b.value - a.value || a.name.localeCompare(b.name,"ja"));
    let previousValue = null;
    let previousRank = 0;
    const ranked = normalized.map((row,index) => {
        const rank = index === 0 || row.value !== previousValue ? index + 1 : previousRank;
        previousValue = row.value;
        previousRank = rank;
        return { ...row,rank };
    });
    return { status: "ok",rows: ranked,visibleRows: ranked.filter(row => row.rank <= limit) };
}

export { buildCompetitionRanking };
