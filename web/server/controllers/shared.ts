import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { validate } from "../middlewares/validation"
import { findSharedSession } from "../repositories/sessions"
import { sharedSession, shareParameters } from "../schemas/session"
import type { AppEnv } from "../types"
import { reportResponse } from "./sessions"

const factory = createFactory<AppEnv>()

async function requireSharedSession(database: D1Database, token: string) {
    const session = await findSharedSession(database, token)

    if (!session) {
        throw new HTTPException(404, { message: "Shared report not found" })
    }

    return session
}

export const retrieve = factory.createHandlers(
    validate("param", shareParameters),
    async (c) => {
        const session = await requireSharedSession(
            c.env.DB,
            c.req.valid("param").token
        )

        c.header("Cache-Control", "private, no-store")

        return c.json({ session: sharedSession.parse(session) })
    }
)

export const retrieveReport = factory.createHandlers(
    validate("param", shareParameters),
    async (c) => {
        const { id, status } = await requireSharedSession(
            c.env.DB,
            c.req.valid("param").token
        )

        return reportResponse(c.env.BUCKET, id, status)
    }
)
