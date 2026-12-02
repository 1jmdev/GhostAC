import { deleteCookie, setCookie } from "hono/cookie"
import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { sign } from "hono/jwt"
import { AUTH_COOKIE, AUTH_LIFETIME } from "../constants"
import { authenticateUser } from "../middlewares/authentication"
import { authenticateDiscord } from "../middlewares/discord"
import { findUser, saveUser } from "../repositories/users"
import type { AppEnv } from "../types"
import { now } from "../utilities"

const factory = createFactory<AppEnv>()

export const login = factory.createHandlers(authenticateDiscord, async (c) => {
    const user = c.get("user-discord")

    if (!user?.id || !user.username) {
        throw new HTTPException(502, {
            message: "Discord authentication failed",
        })
    }

    await saveUser(c.env.DB, {
        id: user.id,
        name: user.global_name ?? user.username,
        avatar: user.avatar ?? null,
    })

    const token = await sign(
        { sub: user.id, exp: now() + AUTH_LIFETIME },
        c.env.AUTH_SECRET,
        "HS256"
    )

    setCookie(c, AUTH_COOKIE, token, {
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        maxAge: AUTH_LIFETIME,
    })

    return c.redirect("/teams")
})

export const logout = factory.createHandlers((c) => {
    deleteCookie(c, AUTH_COOKIE, { secure: true })

    return c.body(null, 204)
})

export const currentUser = factory.createHandlers(
    authenticateUser,
    async (c) => {
        const user = await findUser(c.env.DB, c.get("jwtPayload").sub)

        if (!user) {
            throw new HTTPException(401, { message: "Unauthorized" })
        }

        return c.json({ user })
    }
)
