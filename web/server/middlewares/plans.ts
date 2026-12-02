import { createMiddleware } from "hono/factory"
import { PLANS } from "../schemas/plan"
import type { TeamEnv } from "../types"
import { requireUpgrade } from "../utilities"

export const requireFeature = (feature: "players" | "pinning") =>
    createMiddleware<TeamEnv>(async (c, next) => {
        if (!PLANS[c.get("plan")][feature]) {
            requireUpgrade("This feature requires a paid plan")
        }

        await next()
    })
