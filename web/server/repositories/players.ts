import { nanoid } from "nanoid"
import {
    type Account,
    linkedAccount,
    type PlayerStatus,
    player,
} from "../schemas/player"
import { now } from "../utilities"

const COLUMNS = `
    players.id,
    players.minecraft_uuid,
    players.name,
    players.status,
    players.first_seen_at,
    players.last_seen_at,
    (SELECT COUNT(*) FROM sessions WHERE sessions.player_id = players.id) AS sessions
`

/** Links a completed session to its player and records the accounts seen on its device. */
export async function recordIdentity(
    database: D1Database,
    values: {
        teamId: string
        sessionId: string
        deviceHash: string | null
        player: Account | null
        accounts: Account[]
    }
) {
    const seen = now()
    const playerId = values.player
        ? (
              await database
                  .prepare(
                      `INSERT INTO players
                          (id, team_id, minecraft_uuid, name, first_seen_at, last_seen_at)
                      VALUES (?1, ?2, ?3, ?4, ?5, ?5)
                      ON CONFLICT (team_id, minecraft_uuid) DO UPDATE SET
                          name = excluded.name,
                          last_seen_at = excluded.last_seen_at
                      RETURNING id`
                  )
                  .bind(
                      nanoid(),
                      values.teamId,
                      values.player.uuid,
                      values.player.name,
                      seen
                  )
                  .first<{ id: string }>()
          )?.id
        : null

    await database.batch([
        database
            .prepare(
                "UPDATE sessions SET player_id = ?, device_hash = ? WHERE id = ?"
            )
            .bind(playerId ?? null, values.deviceHash, values.sessionId),
        ...(values.deviceHash
            ? values.accounts.map((account) =>
                  database
                      .prepare(
                          `INSERT INTO device_accounts
                              (team_id, device_hash, minecraft_uuid, name, last_seen_at)
                          VALUES (?, ?, ?, ?, ?)
                          ON CONFLICT (team_id, device_hash, minecraft_uuid) DO UPDATE SET
                              name = excluded.name,
                              last_seen_at = excluded.last_seen_at`
                      )
                      .bind(
                          values.teamId,
                          values.deviceHash,
                          account.uuid,
                          account.name,
                          seen
                      )
              )
            : []),
    ])
}

export async function listPlayers(
    database: D1Database,
    teamId: string,
    filters: {
        limit: number
        offset: number
        search?: string
        status?: PlayerStatus
    }
) {
    const { results } = await database
        .prepare(
            `SELECT ${COLUMNS}
            FROM players
            WHERE team_id = ?1
                AND (?2 IS NULL OR name LIKE '%' || ?2 || '%' OR minecraft_uuid = ?2)
                AND (?3 IS NULL OR status = ?3)
            ORDER BY last_seen_at DESC, id
            LIMIT ?4 OFFSET ?5`
        )
        .bind(
            teamId,
            filters.search?.replaceAll("-", "").toLowerCase() || null,
            filters.status ?? null,
            filters.limit,
            filters.offset
        )
        .all()

    return player.array().parse(results)
}

export async function findPlayer(
    database: D1Database,
    teamId: string,
    id: string
) {
    const row = await database
        .prepare(
            `SELECT ${COLUMNS}
            FROM players
            WHERE id = ? AND team_id = ?`
        )
        .bind(id, teamId)
        .first()

    return player.nullable().parse(row)
}

/** Other accounts seen on any device where the player's account was seen. */
export async function listLinkedAccounts(
    database: D1Database,
    teamId: string,
    minecraftUuid: string
) {
    const { results } = await database
        .prepare(
            `SELECT
                linked.minecraft_uuid,
                MAX(linked.name) AS name,
                COUNT(DISTINCT linked.device_hash) AS shared_devices,
                MAX(linked.last_seen_at) AS last_seen_at,
                players.id AS player_id,
                players.status
            FROM device_accounts AS linked
            LEFT JOIN players
                ON players.team_id = linked.team_id
                AND players.minecraft_uuid = linked.minecraft_uuid
            WHERE linked.team_id = ?1
                AND linked.minecraft_uuid != ?2
                AND linked.device_hash IN (
                    SELECT device_hash
                    FROM device_accounts
                    WHERE team_id = ?1 AND minecraft_uuid = ?2
                )
            GROUP BY linked.minecraft_uuid
            ORDER BY players.status = 'banned' DESC, last_seen_at DESC`
        )
        .bind(teamId, minecraftUuid)
        .all()

    return linkedAccount.array().parse(results)
}

export const updatePlayerStatus = (
    database: D1Database,
    teamId: string,
    id: string,
    status: PlayerStatus
) =>
    database
        .prepare("UPDATE players SET status = ? WHERE id = ? AND team_id = ?")
        .bind(status, id, teamId)
        .run()
