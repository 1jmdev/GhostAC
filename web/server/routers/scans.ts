import { Hono } from "hono"
import * as scans from "../controllers/scans"
import type { AppEnv } from "../types"

export const scanRouter = new Hono<AppEnv>()
    .post("/:code/start", ...scans.start)
    .put("/report", ...scans.submit)
