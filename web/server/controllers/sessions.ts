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
} from "../repositories/sessions"
import {
    createSessionBody,
    listSessionsQuery,
    type Session,
    sessionParameters,
} from "../schemas/session"
import { rank, teamParameters } from "../schemas/team"
import type { TeamEnv } from "../types"
import { generateCode, generateToken } from "../utilities"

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
        const session = await createSession(c.env.DB, {
            teamId: c.req.valid("param").teamId,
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

const updateSharing = (generate: () => string | null) =>
    factory.createHandlers(
        validate("param", sessionParameters),
        requireRole("screensharer"),
        async (c) => {
            const { id } = await requireManagedSession(c, c.req.valid("param"))
            const session = await setShareToken(c.env.DB, id, generate())

            if (!session) {
                throw new HTTPException(409, {
                    message: "Only complete sessions can be shared",
                })
            }

            return c.json({ session })
        }
    )

export const share = updateSharing(generateToken)

export const unshare = updateSharing(() => null)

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
