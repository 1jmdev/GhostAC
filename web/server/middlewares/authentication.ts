import type { Context } from "hono"
import { bearerAuth } from "hono/bearer-auth"
import { createMiddleware } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { jwt } from "hono/jwt"
import { AUTH_COOKIE } from "../constants"
import { findRunningSession } from "../repositories/sessions"
import { findRole } from "../repositories/teams"
import { type Role, rank } from "../schemas/team"
import type { ScannerEnv, TeamEnv, UserEnv } from "../types"
import { hashToken } from "../utilities"

export const authenticateUser = createMiddleware<UserEnv>((c, next) =>
    jwt({
        secret: c.env.AUTH_SECRET,
        alg: "HS256",
        cookie: AUTH_COOKIE,
    })(c, next)
)

export const authenticateScanner = createMiddleware<ScannerEnv>((c, next) =>
    bearerAuth({
        verifyToken: async (token) => {
            const session = await findRunningSession(
                c.env.DB,
                await hashToken(token)
            )

            if (session) {
                c.set("session", session)
            }

            return session !== null
        },
    })(c as Context, next)
)

export const requireRole = (minimum: Role) =>
    createMiddleware<TeamEnv>(async (c, next) => {
        const role = await findRole(
            c.env.DB,
            c.req.param("teamId") ?? "",
            c.get("jwtPayload").sub
        )

        if (!role) {
            throw new HTTPException(404, { message: "Team not found" })
        }

        if (rank(role) < rank(minimum)) {
            throw new HTTPException(403, { message: "Forbidden" })
        }

        c.set("role", role)
        await next()
    })
