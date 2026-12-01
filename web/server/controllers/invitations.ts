import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { SCANNER_KEY } from "../constants"
import { validate } from "../middlewares/validation"
import { findInvitation } from "../repositories/sessions"
import { codeParameters } from "../schemas/code"
import type { AppEnv } from "../types"

const factory = createFactory<AppEnv>()

async function requireInvitation(database: D1Database, code: string) {
    const invitation = await findInvitation(database, code)

    if (!invitation) {
        throw new HTTPException(404, { message: "Code is invalid or expired" })
    }

    return invitation
}

export const retrieve = factory.createHandlers(
    validate("param", codeParameters),
    async (c) => {
        const invitation = await requireInvitation(
            c.env.DB,
            c.req.valid("param").code
        )

        const scanner = await c.env.BUCKET.head(SCANNER_KEY)

        return c.json({
            invitation: { ...invitation, available: scanner !== null },
        })
    }
)

export const download = factory.createHandlers(
    validate("param", codeParameters),
    async (c) => {
        const { code } = c.req.valid("param")

        await requireInvitation(c.env.DB, code)

        const scanner = await c.env.BUCKET.get(SCANNER_KEY)

        if (!scanner) {
            throw new HTTPException(503, {
                message: "Scanner is not available",
            })
        }

        return c.body(scanner.body, 200, {
            "Content-Type": "application/vnd.microsoft.portable-executable",
            "Content-Length": String(scanner.size),
            "Content-Disposition": `attachment; filename="GhostAnticheat-${code}.exe"`,
            "Cache-Control": "private, no-store",
        })
    }
)
