// Counts a scan only while the period is below `limit`; null means unlimited.
export const recordScan = async (
    database: D1Database,
    teamId: string,
    period: string,
    limit: number | null
) =>
    (await database
        .prepare(
            `INSERT INTO team_usage (team_id, period, scans)
            SELECT ?1, ?2, 1
            WHERE ?3 IS NULL OR ?3 > 0
            ON CONFLICT (team_id, period) DO UPDATE SET scans = scans + 1
            WHERE ?3 IS NULL OR scans < ?3
            RETURNING scans`
        )
        .bind(teamId, period, limit)
        .first()) !== null

export const findScans = async (
    database: D1Database,
    teamId: string,
    period: string
) =>
    (
        await database
            .prepare(
                "SELECT scans FROM team_usage WHERE team_id = ? AND period = ?"
            )
            .bind(teamId, period)
            .first<{ scans: number }>()
    )?.scans ?? 0
