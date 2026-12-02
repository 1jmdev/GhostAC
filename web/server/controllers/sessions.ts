import { hoursToSeconds } from "date-fns"
import type { Context } from "hono"
import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { requireRole } from "../middlewares/authentication"
import { validate } from "../middlewares/validation"
import { deleteReports, findReport } from "../repositories/reports"
import {
    createSession,
    deleteSessions,
    findTeamSession,
    listSessions,
    setShareToken,
    updateNote,
    updateRetained,
} from "../repositories/sessions"
import { recordScan } from "../repositories/usage"
import { PLANS } from "../schemas/plan"
import {
    createSessionBody,
    listSessionsQuery,
    noteBody,
    pinBody,
    type Session,
    sessionParameters,
    shareBody,
} from "../schemas/session"
import { rank, teamParameters } from "../schemas/team"
import type { TeamEnv } from "../types"
import {
    generateCode,
    generateToken,
    now,
    requireUpgrade,
    sqlLimit,
    usagePeriod,
} from "../utilities"

const factory = createFactory<TeamEnv>()

async function requireSession(
    database: D1Database,
    { id, teamId }: { id: string; teamId: string }
) {
    const session = await findTeamSession(database, id, teamId)

    if (!session) {
        throw new HTTPException(404, { message: "Session not found" })
    }

    return session
}

export const create = factory.createHandlers(
    validate("param", teamParameters),
    validate("json", createSessionBody),
    requireRole("screensharer"),
    async (c) => {
        const { teamId } = c.req.valid("param")

        if (
            !(await recordScan(
                c.env.DB,
                teamId,
                usagePeriod(),
                sqlLimit(PLANS[c.get("plan")].monthlyScans)
            ))
        ) {
            requireUpgrade("The team has used all scans for this month")
        }

        const session = await createSession(c.env.DB, {
            teamId,
            createdBy: c.get("jwtPayload").sub,
            code: generateCode(),
            player: c.req.valid("json").player,
        })

        return c.json({ session }, 201)
    }
)

export const list = factory.createHandlers(
    validate("param", teamParameters),
    validate("query", listSessionsQuery),
    requireRole("screensharer"),
    async (c) => {
        const sessions = await listSessions(
            c.env.DB,
            c.req.valid("param").teamId,
            c.req.valid("query")
        )

        return c.json({ sessions })
    }
)

export const retrieve = factory.createHandlers(
    validate("param", sessionParameters),
    requireRole("screensharer"),
    async (c) => {
        const session = await requireSession(c.env.DB, c.req.valid("param"))

        return c.json({ session })
    }
)

export const retrieveReport = factory.createHandlers(
    validate("param", sessionParameters),
    requireRole("screensharer"),
    async (c) => {
        const { id, status } = await requireSession(
            c.env.DB,
            c.req.valid("param")
        )

        return reportResponse(c.env.BUCKET, id, status)
    }
)

export async function reportResponse(
    bucket: R2Bucket,
    id: string,
    status: Session["status"]
) {
    const object = status === "complete" ? await findReport(bucket, id) : null

    if (!object) {
        throw new HTTPException(404, { message: "Report not found" })
    }

    // Manual encoding prevents the stored gzip bytes from being compressed again.
    return new Response(object.body, {
        encodeBody: "manual",
        headers: {
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
            "Cache-Control": "private, no-store",
        },
    })
}

async function requireManagedSession(
    c: Context<TeamEnv>,
    parameters: { id: string; teamId: string }
) {
    const session = await requireSession(c.env.DB, parameters)

    if (
        session.created_by !== c.get("jwtPayload").sub &&
        rank(c.get("role")) < rank("admin")
    ) {
        throw new HTTPException(403, { message: "Forbidden" })
    }

    return session
}

const SHARE_LIFETIMES = {
    hour: hoursToSeconds(1),
    day: hoursToSeconds(24),
    week: hoursToSeconds(7 * 24),
    permanent: null,
}

const updateSharing = (
    database: D1Database,
    id: string,
    token: string | null,
    expiresAt: number | null
) =>
    setShareToken(database, id, token, expiresAt).then((session) => {
        if (!session) {
            throw new HTTPException(409, {
                message: "Only complete sessions can be shared",
            })
        }

        return { session }
    })

export const share = factory.createHandlers(
    validate("param", sessionParameters),
    validate("json", shareBody),
    requireRole("screensharer"),
    async (c) => {
        const { id } = await requireManagedSession(c, c.req.valid("param"))
        const lifetime = c.req.valid("json").expires_in

        if (!PLANS[c.get("plan")].shareLifetimes.includes(lifetime)) {
            requireUpgrade("This share duration requires a paid plan")
        }

        const seconds = SHARE_LIFETIMES[lifetime]

        return c.json(
            await updateSharing(
                c.env.DB,
                id,
                generateToken(),
                seconds === null ? null : now() + seconds
            )
        )
    }
)

export const unshare = factory.createHandlers(
    validate("param", sessionParameters),
    requireRole("screensharer"),
    async (c) => {
        const { id } = await requireManagedSession(c, c.req.valid("param"))

        return c.json(await updateSharing(c.env.DB, id, null, null))
    }
)

export const pin = factory.createHandlers(
    validate("param", sessionParameters),
    validate("json", pinBody),
    requireRole("screensharer"),
    async (c) => {
        if (!PLANS[c.get("plan")].pinning) {
            requireUpgrade("Pinning sessions requires a paid plan")
        }

        const { id } = await requireManagedSession(c, c.req.valid("param"))
        const session = await updateRetained(
            c.env.DB,
            id,
            c.req.valid("json").retained
        )

        return c.json({ session })
    }
)

export const annotate = factory.createHandlers(
    validate("param", sessionParameters),
    validate("json", noteBody),
    requireRole("screensharer"),
    async (c) => {
        const { id } = await requireSession(c.env.DB, c.req.valid("param"))
        const session = await updateNote(c.env.DB, id, c.req.valid("json").note)

        return c.json({ session })
    }
)

export const remove = factory.createHandlers(
    validate("param", sessionParameters),
    requireRole("screensharer"),
    async (c) => {
        const { id } = await requireManagedSession(c, c.req.valid("param"))

        await deleteSessions(c.env.DB, [id])
        await deleteReports(c.env.BUCKET, [id])

        return c.body(null, 204)
    }
)
