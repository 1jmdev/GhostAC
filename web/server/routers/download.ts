import { Hono } from "hono"
import * as invitations from "../controllers/invitations"
import type { AppEnv } from "../types"

export const downloadRouter = new Hono<AppEnv>()
    .get("/:code", ...invitations.launcher)
    .get("/:code/:platform", ...invitations.download)
