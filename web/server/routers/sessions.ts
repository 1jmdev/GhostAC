import { Hono } from "hono"
import * as sessions from "../controllers/sessions"
import { authenticateUser } from "../middlewares/authentication"
import type { UserEnv } from "../types"

export const sessionRouter = new Hono<UserEnv>()
    .use(authenticateUser)
    .post("/", ...sessions.create)
    .get("/", ...sessions.list)
    .get("/:id", ...sessions.retrieve)
    .get("/:id/report", ...sessions.retrieveReport)
    .delete("/:id", ...sessions.remove)
