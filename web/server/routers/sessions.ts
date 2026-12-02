import { Hono } from "hono"
import * as sessions from "../controllers/sessions"
import type { TeamEnv } from "../types"

export const sessionRouter = new Hono<TeamEnv>()
    .post("/", ...sessions.create)
    .get("/", ...sessions.list)
    .get("/:id", ...sessions.retrieve)
    .get("/:id/report", ...sessions.retrieveReport)
    .delete("/:id", ...sessions.remove)
    .put("/:id/note", ...sessions.annotate)
    .put("/:id/pin", ...sessions.pin)
    .put("/:id/share", ...sessions.share)
    .delete("/:id/share", ...sessions.unshare)
