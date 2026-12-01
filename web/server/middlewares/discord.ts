import { discordAuth } from "@hono/oauth-providers/discord"
import { createMiddleware } from "hono/factory"
import type { AppEnv } from "../types"

export const authenticateDiscord = createMiddleware<AppEnv>(async (c, next) => {
    // Discord returns an error when the user declines authorization.
    if (c.req.query("error")) {
        return c.redirect("/")
    }

    return discordAuth({
        client_id: c.env.DISCORD_CLIENT_ID,
        client_secret: c.env.DISCORD_CLIENT_SECRET,
        scope: ["identify"],
    })(c, next)
})
