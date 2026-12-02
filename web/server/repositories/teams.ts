import { nanoid } from "nanoid"
import type { Plan } from "../schemas/plan"
import { member, type Role, team, teamInvitation } from "../schemas/team"
import { now } from "../utilities"

const TEAM_COLUMNS =
    "teams.id, teams.name, members.role, teams.plan, teams.created_at"

export async function createTeam(
    database: D1Database,
    name: string,
    ownerId: string
) {
    const id = nanoid()
    const created = now()

    await database.batch([
        database
            .prepare(
                "INSERT INTO teams (id, name, created_at) VALUES (?, ?, ?)"
            )
            .bind(id, name, created),
        database
            .prepare(
                `INSERT INTO members (team_id, user_id, role, joined_at)
                VALUES (?, ?, 'owner', ?)`
            )
            .bind(id, ownerId, created),
    ])

    return team.parse({
        id,
        name,
        role: "owner",
        plan: "free",
        created_at: created,
    })
}

export async function listTeams(database: D1Database, userId: string) {
    const { results } = await database
        .prepare(
            `SELECT ${TEAM_COLUMNS}
            FROM teams
            JOIN members ON members.team_id = teams.id
            WHERE members.user_id = ?
            ORDER BY teams.name`
        )
        .bind(userId)
        .all()

    return team.array().parse(results)
}

export async function findTeam(
    database: D1Database,
    teamId: string,
    userId: string
) {
    const row = await database
        .prepare(
            `SELECT ${TEAM_COLUMNS}
            FROM teams
            JOIN members ON members.team_id = teams.id
            WHERE teams.id = ? AND members.user_id = ?`
        )
        .bind(teamId, userId)
        .first()

    return team.nullable().parse(row)
}

export const renameTeam = (
    database: D1Database,
    teamId: string,
    name: string
) =>
    database
        .prepare("UPDATE teams SET name = ? WHERE id = ?")
        .bind(name, teamId)
        .run()

export const deleteTeam = (database: D1Database, teamId: string) =>
    database.prepare("DELETE FROM teams WHERE id = ?").bind(teamId).run()

export async function listTeamSessionIdentifiers(
    database: D1Database,
    teamId: string
) {
    const { results } = await database
        .prepare("SELECT id FROM sessions WHERE team_id = ?")
        .bind(teamId)
        .all<{ id: string }>()

    return results.map(({ id }) => id)
}

export async function listMembers(database: D1Database, teamId: string) {
    const { results } = await database
        .prepare(
            `SELECT users.id, users.name, users.avatar, members.role, members.joined_at
            FROM members
            JOIN users ON users.id = members.user_id
            WHERE members.team_id = ?
            ORDER BY members.joined_at`
        )
        .bind(teamId)
        .all()

    return member.array().parse(results)
}

export const findMembership = (
    database: D1Database,
    teamId: string,
    userId: string
) =>
    database
        .prepare(
            `SELECT members.role, teams.plan
            FROM members
            JOIN teams ON teams.id = members.team_id
            WHERE members.team_id = ? AND members.user_id = ?`
        )
        .bind(teamId, userId)
        .first<{ role: Role; plan: Plan }>()

export const findPlan = async (database: D1Database, teamId: string) =>
    (
        await database
            .prepare("SELECT plan FROM teams WHERE id = ?")
            .bind(teamId)
            .first<{ plan: Plan }>()
    )?.plan ?? "free"

export const updatePlan = (database: D1Database, teamId: string, plan: Plan) =>
    database
        .prepare("UPDATE teams SET plan = ? WHERE id = ?")
        .bind(plan, teamId)
        .run()

export const countMembers = async (database: D1Database, teamId: string) =>
    (
        await database
            .prepare("SELECT COUNT(*) AS count FROM members WHERE team_id = ?")
            .bind(teamId)
            .first<{ count: number }>()
    )?.count ?? 0

export const findRole = async (
    database: D1Database,
    teamId: string,
    userId: string
) =>
    (
        await database
            .prepare(
                "SELECT role FROM members WHERE team_id = ? AND user_id = ?"
            )
            .bind(teamId, userId)
            .first<{ role: Role }>()
    )?.role

export const updateRole = (
    database: D1Database,
    teamId: string,
    userId: string,
    role: Role
) =>
    database
        .prepare(
            "UPDATE members SET role = ? WHERE team_id = ? AND user_id = ?"
        )
        .bind(role, teamId, userId)
        .run()

export const transferOwnership = (
    database: D1Database,
    teamId: string,
    ownerId: string,
    userId: string
) =>
    database.batch([
        database
            .prepare(
                "UPDATE members SET role = 'admin' WHERE team_id = ? AND user_id = ?"
            )
            .bind(teamId, ownerId),
        database
            .prepare(
                "UPDATE members SET role = 'owner' WHERE team_id = ? AND user_id = ?"
            )
            .bind(teamId, userId),
    ])

export const removeMember = (
    database: D1Database,
    teamId: string,
    userId: string
) =>
    database
        .prepare("DELETE FROM members WHERE team_id = ? AND user_id = ?")
        .bind(teamId, userId)
        .run()

export async function createTeamInvitation(
    database: D1Database,
    values: { teamId: string; role: Role; createdBy: string; lifetime: number }
) {
    const row = await database
        .prepare(
            `INSERT INTO team_invitations
                (code, team_id, role, created_by, created_at, expires_at)
            VALUES (?, ?, ?, ?, ?, ?)
            RETURNING code, role, created_by, created_at, expires_at`
        )
        .bind(
            nanoid(),
            values.teamId,
            values.role,
            values.createdBy,
            now(),
            now() + values.lifetime
        )
        .first()

    return teamInvitation.parse(row)
}

export async function listTeamInvitations(
    database: D1Database,
    teamId: string
) {
    const { results } = await database
        .prepare(
            `SELECT code, role, created_by, created_at, expires_at
            FROM team_invitations
            WHERE team_id = ? AND expires_at > ?
            ORDER BY created_at DESC`
        )
        .bind(teamId, now())
        .all()

    return teamInvitation.array().parse(results)
}

export const deleteTeamInvitation = (
    database: D1Database,
    teamId: string,
    code: string
) =>
    database
        .prepare("DELETE FROM team_invitations WHERE team_id = ? AND code = ?")
        .bind(teamId, code)
        .run()

export const findTeamInvitation = (database: D1Database, code: string) =>
    database
        .prepare(
            `SELECT team_invitations.team_id, team_invitations.role, teams.name AS team
            FROM team_invitations
            JOIN teams ON teams.id = team_invitations.team_id
            WHERE team_invitations.code = ? AND team_invitations.expires_at > ?`
        )
        .bind(code, now())
        .first<{ team_id: string; role: Role; team: string }>()

// Inserts only while the team has fewer than `limit` members; null means unlimited.
export const addMember = async (
    database: D1Database,
    teamId: string,
    userId: string,
    role: Role,
    limit: number | null
) =>
    (await database
        .prepare(
            `INSERT INTO members (team_id, user_id, role, joined_at)
            SELECT ?1, ?2, ?3, ?4
            WHERE ?5 IS NULL OR (
                SELECT COUNT(*) FROM members WHERE team_id = ?1
            ) < ?5
            ON CONFLICT DO NOTHING
            RETURNING 1`
        )
        .bind(teamId, userId, role, now(), limit)
        .first()) !== null
