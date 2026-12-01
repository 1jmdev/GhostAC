import type { Context } from "hono"
import { bearerAuth } from "hono/bearer-auth"
import { createMiddleware } from "hono/factory"
import { jwt } from "hono/jwt"
import { AUTH_COOKIE } from "../constants"
import { findRunningSession } from "../repositories/sessions"
import type { ScannerEnv, UserEnv } from "../types"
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
