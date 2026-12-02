import { nanoid } from "nanoid"
import { CODE_LIFETIME, TOKEN_LIFETIME } from "../constants"
import { PLANS } from "../schemas/plan"
import type { FindingCounts, Host, SessionVerdict } from "../schemas/report"
import { session } from "../schemas/session"
import { now } from "../utilities"

// A shared session without an expiry is shared permanently.
const SHARE_ACTIVE =
    "share_token IS NOT NULL AND (share_expires_at IS NULL OR share_expires_at > unixepoch())"

const PLAN_RETENTION = `CASE teams.plan ${Object.entries(PLANS)
    .map(([name, { retention }]) => `WHEN '${name}' THEN ${retention}`)
    .join(" ")} END`

const UNPINNABLE_PLANS = Object.entries(PLANS)
    .filter(([, { pinning }]) => !pinning)
    .map(([name]) => `'${name}'`)
    .join(", ")

const COLUMNS = `
    id,
    team_id,
    created_by,
    (SELECT name FROM users WHERE users.id = sessions.created_by) AS created_by_name,
    code,
    player,
    CASE
        WHEN status = 'waiting' AND created_at <= unixepoch() - ${CODE_LIFETIME}
            THEN 'expired'
        WHEN status = 'running' AND started_at <= unixepoch() - ${TOKEN_LIFETIME}
            THEN 'expired'
        ELSE status
    END AS status,
    verdict,
    host,
    finding_counts,
    scanner_version,
    rules_version,
    created_at,
    started_at,
    finished_at,
    CASE WHEN ${SHARE_ACTIVE} THEN share_token END AS share_token,
    CASE WHEN ${SHARE_ACTIVE} THEN share_expires_at END AS share_expires_at,
    note,
    player_id,
    retained
`

export async function createSession(
    database: D1Database,
    values: { teamId: string; createdBy: string; code: string; player?: string }
) {
    const row = await database
        .prepare(
            `INSERT INTO sessions (id, team_id, created_by, code, player, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            RETURNING ${COLUMNS}`
        )
        .bind(
            nanoid(),
            values.teamId,
            values.createdBy,
            values.code,
            values.player ?? null,
            now()
        )
        .first()

    return session.parse(row)
}

export async function listSessions(
    database: D1Database,
    teamId: string,
    filters: {
        limit: number
        offset: number
        search?: string
        verdict?: string
        requester?: string
        player?: string
    }
) {
    const { results } = await database
        .prepare(
            `SELECT ${COLUMNS}
            FROM sessions
            WHERE team_id = ?1
                AND (?2 IS NULL OR player LIKE '%' || ?2 || '%')
                AND (?3 IS NULL OR verdict = ?3)
                AND (?4 IS NULL OR created_by = ?4)
                AND (?5 IS NULL OR player_id = ?5)
            ORDER BY created_at DESC, id
            LIMIT ?6 OFFSET ?7`
        )
        .bind(
            teamId,
            filters.search || null,
            filters.verdict ?? null,
            filters.requester ?? null,
            filters.player ?? null,
            filters.limit,
            filters.offset
        )
        .all()

    return session.array().parse(results)
}

export async function findTeamSession(
    database: D1Database,
    id: string,
    teamId: string
) {
    const row = await database
        .prepare(
            `SELECT ${COLUMNS}
            FROM sessions
            WHERE id = ? AND team_id = ?`
        )
        .bind(id, teamId)
        .first()

    return session.nullable().parse(row)
}

export const findInvitation = (database: D1Database, code: string) =>
    database
        .prepare(
            `SELECT users.name AS requested_by, teams.name AS team, sessions.player
            FROM sessions
            JOIN users ON users.id = sessions.created_by
            JOIN teams ON teams.id = sessions.team_id
            WHERE sessions.code = ?
                AND sessions.status = 'waiting'
                AND sessions.created_at > ?`
        )
        .bind(code, now() - CODE_LIFETIME)
        .first<{
            requested_by: string
            team: string
            player: string | null
        }>()

export async function setShareToken(
    database: D1Database,
    id: string,
    token: string | null,
    expiresAt: number | null
) {
    const row = await database
        .prepare(
            `UPDATE sessions
            SET share_token = ?, share_expires_at = ?
            WHERE id = ? AND status = 'complete'
            RETURNING ${COLUMNS}`
        )
        .bind(token, expiresAt, id)
        .first()

    return session.nullable().parse(row)
}

export async function findSharedSession(database: D1Database, token: string) {
    const row = await database
        .prepare(
            `SELECT ${COLUMNS}
            FROM sessions
            WHERE share_token = ?
                AND status = 'complete'
                AND ${SHARE_ACTIVE}`
        )
        .bind(token)
        .first()

    return session.nullable().parse(row)
}

export async function updateNote(
    database: D1Database,
    id: string,
    note: string
) {
    const row = await database
        .prepare(
            `UPDATE sessions
            SET note = ?
            WHERE id = ?
            RETURNING ${COLUMNS}`
        )
        .bind(note || null, id)
        .first()

    return session.parse(row)
}

export async function updateRetained(
    database: D1Database,
    id: string,
    retained: boolean
) {
    const row = await database
        .prepare(
            `UPDATE sessions
            SET retained = ?
            WHERE id = ?
            RETURNING ${COLUMNS}`
        )
        .bind(Number(retained), id)
        .first()

    return session.parse(row)
}

export async function findRunningSession(
    database: D1Database,
    tokenHash: string
) {
    const row = await database
        .prepare(
            `SELECT ${COLUMNS}
            FROM sessions
            WHERE token_hash = ? AND status = 'running' AND started_at > ?`
        )
        .bind(tokenHash, now() - TOKEN_LIFETIME)
        .first()

    return session.nullable().parse(row)
}

export async function startSession(
    database: D1Database,
    code: string,
    values: { tokenHash: string; scannerVersion: string; rulesVersion: string }
) {
    const { meta } = await database
        .prepare(
            `UPDATE sessions
            SET status = 'running',
                token_hash = ?,
                scanner_version = ?,
                rules_version = ?,
                started_at = ?
            WHERE code = ? AND status = 'waiting' AND created_at > ?`
        )
        .bind(
            values.tokenHash,
            values.scannerVersion,
            values.rulesVersion,
            now(),
            code,
            now() - CODE_LIFETIME
        )
        .run()

    return meta.changes > 0
}

export async function completeSession(
    database: D1Database,
    id: string,
    verdict: SessionVerdict,
    host: Host,
    findingCounts: FindingCounts
) {
    const { meta } = await database
        .prepare(
            `UPDATE sessions
            SET status = 'complete',
                token_hash = NULL,
                verdict = ?,
                host = ?,
                finding_counts = ?,
                finished_at = ?
            WHERE id = ? AND status = 'running'`
        )
        .bind(
            verdict,
            JSON.stringify(host),
            JSON.stringify(findingCounts),
            now(),
            id
        )
        .run()

    return meta.changes > 0
}

export async function listExpiredIdentifiers(
    database: D1Database,
    limit: number
) {
    const { results } = await database
        .prepare(
            `SELECT sessions.id
            FROM sessions
            JOIN teams ON teams.id = sessions.team_id
            WHERE sessions.created_at < unixepoch() - ${PLAN_RETENTION}
                AND (sessions.retained = 0 OR teams.plan IN (${UNPINNABLE_PLANS}))
            LIMIT ?`
        )
        .bind(limit)
        .all<{ id: string }>()

    return results.map(({ id }) => id)
}

export const deleteSessions = (database: D1Database, ids: string[]) =>
    database
        .prepare(
            `DELETE FROM sessions
            WHERE id IN (SELECT value FROM json_each(?))`
        )
        .bind(JSON.stringify(ids))
        .run()
