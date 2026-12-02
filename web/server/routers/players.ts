import { Hono } from "hono"
import * as players from "../controllers/players"
import type { TeamEnv } from "../types"

export const playerRouter = new Hono<TeamEnv>()
    .get("/", ...players.list)
    .get("/:id", ...players.retrieve)
    .put("/:id/status", ...players.changeStatus)
