import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { validate } from "../middlewares/validation"
import { deleteReports, findReport } from "../repositories/reports"
import {
    createSession,
    deleteSessions,
    findOwnedSession,
    listSessions,
} from "../repositories/sessions"
import {
    createSessionBody,
    listSessionsQuery,
    sessionParameters,
} from "../schemas/session"
import type { UserEnv } from "../types"
import { generateCode } from "../utilities"

const factory = createFactory<UserEnv>()

async function requireSession(
    database: D1Database,
    id: string,
    ownerId: string
) {
    const session = await findOwnedSession(database, id, ownerId)

    if (!session) {
        throw new HTTPException(404, { message: "Session not found" })
    }

    return session
}

export const create = factory.createHandlers(
    validate("json", createSessionBody),
    async (c) => {
        const session = await createSession(c.env.DB, {
            ownerId: c.get("jwtPayload").sub,
            code: generateCode(),
            player: c.req.valid("json").player,
        })

        return c.json({ session }, 201)
    }
)

export const list = factory.createHandlers(
    validate("query", listSessionsQuery),
    async (c) => {
        const sessions = await listSessions(
            c.env.DB,
            c.get("jwtPayload").sub,
            c.req.valid("query")
        )

        return c.json({ sessions })
    }
)

export const retrieve = factory.createHandlers(
    validate("param", sessionParameters),
    async (c) => {
        const session = await requireSession(
            c.env.DB,
            c.req.valid("param").id,
            c.get("jwtPayload").sub
        )

        return c.json({ session })
    }
)

export const retrieveReport = factory.createHandlers(
    validate("param", sessionParameters),
    async (c) => {
        const { id, status } = await requireSession(
            c.env.DB,
            c.req.valid("param").id,
            c.get("jwtPayload").sub
        )
        const object =
            status === "complete" ? await findReport(c.env.BUCKET, id) : null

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
)

export const remove = factory.createHandlers(
    validate("param", sessionParameters),
    async (c) => {
        const { id } = await requireSession(
            c.env.DB,
            c.req.valid("param").id,
            c.get("jwtPayload").sub
        )

        await deleteSessions(c.env.DB, [id])
        await deleteReports(c.env.BUCKET, [id])

        return c.body(null, 204)
    }
)
