import { Hono } from "hono"
import * as shared from "../controllers/shared"
import type { AppEnv } from "../types"

export const sharedRouter = new Hono<AppEnv>()
    .get("/:token", ...shared.retrieve)
    .get("/:token/report", ...shared.retrieveReport)
