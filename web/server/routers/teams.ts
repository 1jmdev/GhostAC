import { Hono } from "hono"
import * as teams from "../controllers/teams"
import { authenticateUser } from "../middlewares/authentication"
import type { UserEnv } from "../types"
import { teamBillingRouter } from "./billing"
import { playerRouter } from "./players"
import { sessionRouter } from "./sessions"

export const teamRouter = new Hono<UserEnv>()
    .use(authenticateUser)
    .get("/", ...teams.list)
    .post("/", ...teams.create)
    .get("/:teamId", ...teams.retrieve)
    .patch("/:teamId", ...teams.rename)
    .delete("/:teamId", ...teams.remove)
    .get("/:teamId/members", ...teams.members)
    .patch("/:teamId/members/:userId", ...teams.changeRole)
    .delete("/:teamId/members/:userId", ...teams.removeTeamMember)
    .post("/:teamId/members/:userId/ownership", ...teams.transfer)
    .get("/:teamId/invitations", ...teams.invitations)
    .post("/:teamId/invitations", ...teams.invite)
    .delete("/:teamId/invitations/:code", ...teams.revoke)
    .route("/:teamId/sessions", sessionRouter)
    .route("/:teamId/billing", teamBillingRouter)
    .route("/:teamId/players", playerRouter)

export const joinRouter = new Hono<UserEnv>()
    .use(authenticateUser)
    .get("/:code", ...teams.viewInvitation)
    .post("/:code", ...teams.join)
