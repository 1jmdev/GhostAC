import { Hono } from "hono"
import * as invitations from "../controllers/invitations"
import type { AppEnv } from "../types"

export const invitationRouter = new Hono<AppEnv>().get(
    "/:code",
    ...invitations.retrieve
)
