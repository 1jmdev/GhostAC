import { Hono } from "hono"
import * as billing from "../controllers/billing"
import type { AppEnv, TeamEnv } from "../types"

export const teamBillingRouter = new Hono<TeamEnv>()
    .get("/", ...billing.retrieve)
    .post("/checkout", ...billing.checkout)
    .post("/portal", ...billing.portal)
    .post("/sync", ...billing.synchronize)

export const billingRouter = new Hono<AppEnv>().post(
    "/webhook",
    ...billing.webhook
)
