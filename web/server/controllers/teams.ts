import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { TEAM_INVITATION_LIFETIME } from "../constants"
import { requireRole } from "../middlewares/authentication"
import { validate } from "../middlewares/validation"
import { deleteReports } from "../repositories/reports"
import {
    addMember,
    createTeam,
    createTeamInvitation,
    deleteTeam,
    deleteTeamInvitation,
    findPlan,
    findRole,
    findTeam,
    findTeamInvitation,
    listMembers,
    listTeamInvitations,
    listTeamSessionIdentifiers,
    listTeams,
    removeMember,
    renameTeam,
    transferOwnership,
    updateRole,
} from "../repositories/teams"
import { PLANS } from "../schemas/plan"
import {
    joinParameters,
    memberBody,
    memberParameters,
    rank,
    teamBody,
    teamInvitationBody,
    teamInvitationParameters,
    teamParameters,
} from "../schemas/team"
import { closeBilling } from "../services/billing"
import type { TeamEnv, UserEnv } from "../types"
import { requireUpgrade, sqlLimit } from "../utilities"

const factory = createFactory<UserEnv>()
const teamFactory = createFactory<TeamEnv>()

const forbid = () => {
    throw new HTTPException(403, { message: "Forbidden" })
}

export const create = factory.createHandlers(
    validate("json", teamBody),
    async (c) => {
        const team = await createTeam(
            c.env.DB,
            c.req.valid("json").name,
            c.get("jwtPayload").sub
        )

        return c.json({ team }, 201)
    }
)

export const list = factory.createHandlers(async (c) =>
    c.json({ teams: await listTeams(c.env.DB, c.get("jwtPayload").sub) })
)

export const retrieve = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("screensharer"),
    async (c) =>
        c.json({
            team: await findTeam(
                c.env.DB,
                c.req.valid("param").teamId,
                c.get("jwtPayload").sub
            ),
        })
)

export const rename = teamFactory.createHandlers(
    validate("param", teamParameters),
    validate("json", teamBody),
    requireRole("admin"),
    async (c) => {
        await renameTeam(
            c.env.DB,
            c.req.valid("param").teamId,
            c.req.valid("json").name
        )

        return c.body(null, 204)
    }
)

export const remove = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("owner"),
    async (c) => {
        const { teamId } = c.req.valid("param")
        const ids = await listTeamSessionIdentifiers(c.env.DB, teamId)

        if (ids.length > 0) {
            await deleteReports(c.env.BUCKET, ids)
        }

        await closeBilling(c.env, teamId)
        await deleteTeam(c.env.DB, teamId)

        return c.body(null, 204)
    }
)

export const members = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("screensharer"),
    async (c) =>
        c.json({
            members: await listMembers(c.env.DB, c.req.valid("param").teamId),
        })
)

export const changeRole = teamFactory.createHandlers(
    validate("param", memberParameters),
    validate("json", memberBody),
    requireRole("admin"),
    async (c) => {
        const { teamId, userId } = c.req.valid("param")
        const { role } = c.req.valid("json")
        const target = await findRole(c.env.DB, teamId, userId)
        const actor = rank(c.get("role"))

        if (!target) {
            throw new HTTPException(404, { message: "Member not found" })
        }

        if (actor <= rank(target) || actor <= rank(role)) {
            forbid()
        }

        await updateRole(c.env.DB, teamId, userId, role)

        return c.body(null, 204)
    }
)

export const transfer = teamFactory.createHandlers(
    validate("param", memberParameters),
    requireRole("owner"),
    async (c) => {
        const { teamId, userId } = c.req.valid("param")
        const ownerId = c.get("jwtPayload").sub

        if (userId === ownerId || !(await findRole(c.env.DB, teamId, userId))) {
            throw new HTTPException(404, { message: "Member not found" })
        }

        await transferOwnership(c.env.DB, teamId, ownerId, userId)

        return c.body(null, 204)
    }
)

export const removeTeamMember = teamFactory.createHandlers(
    validate("param", memberParameters),
    requireRole("screensharer"),
    async (c) => {
        const { teamId, userId } = c.req.valid("param")
        const target = await findRole(c.env.DB, teamId, userId)
        const leaving = userId === c.get("jwtPayload").sub

        if (!target) {
            throw new HTTPException(404, { message: "Member not found" })
        }

        if (
            target === "owner" ||
            (!leaving && rank(c.get("role")) <= rank(target))
        ) {
            forbid()
        }

        await removeMember(c.env.DB, teamId, userId)

        return c.body(null, 204)
    }
)

export const invitations = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("admin"),
    async (c) =>
        c.json({
            invitations: await listTeamInvitations(
                c.env.DB,
                c.req.valid("param").teamId
            ),
        })
)

export const invite = teamFactory.createHandlers(
    validate("param", teamParameters),
    validate("json", teamInvitationBody),
    requireRole("admin"),
    async (c) => {
        const { role } = c.req.valid("json")

        if (rank(c.get("role")) <= rank(role)) {
            forbid()
        }

        const invitation = await createTeamInvitation(c.env.DB, {
            teamId: c.req.valid("param").teamId,
            role,
            createdBy: c.get("jwtPayload").sub,
            lifetime: TEAM_INVITATION_LIFETIME,
        })

        return c.json({ invitation }, 201)
    }
)

export const revoke = teamFactory.createHandlers(
    validate("param", teamInvitationParameters),
    requireRole("admin"),
    async (c) => {
        const { teamId, code } = c.req.valid("param")

        await deleteTeamInvitation(c.env.DB, teamId, code)

        return c.body(null, 204)
    }
)

async function requireTeamInvitation(database: D1Database, code: string) {
    const invitation = await findTeamInvitation(database, code)

    if (!invitation) {
        throw new HTTPException(404, {
            message: "Invitation is invalid or expired",
        })
    }

    return invitation
}

export const viewInvitation = factory.createHandlers(
    validate("param", joinParameters),
    async (c) =>
        c.json({
            invitation: await requireTeamInvitation(
                c.env.DB,
                c.req.valid("param").code
            ),
        })
)

export const join = factory.createHandlers(
    validate("param", joinParameters),
    async (c) => {
        const { team_id, role } = await requireTeamInvitation(
            c.env.DB,
            c.req.valid("param").code
        )
        const userId = c.get("jwtPayload").sub
        const plan = await findPlan(c.env.DB, team_id)
        const joined = await addMember(
            c.env.DB,
            team_id,
            userId,
            role,
            sqlLimit(PLANS[plan].members)
        )

        if (!joined && !(await findRole(c.env.DB, team_id, userId))) {
            requireUpgrade("The team has reached its member limit")
        }

        return c.json({ team_id })
    }
)
