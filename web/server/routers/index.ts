import { Hono } from "hono"
import type { AppEnv } from "../types"
import { authRouter } from "./auth"
import { billingRouter } from "./billing"
import { downloadRouter } from "./download"
import { invitationRouter } from "./invitations"
import { scanRouter } from "./scans"
import { sharedRouter } from "./shared"
import { joinRouter, teamRouter } from "./teams"

export const router = new Hono<AppEnv>()
    .get("/health", (c) => c.json({ ok: true }))
    .route("/auth", authRouter)
    .route("/teams", teamRouter)
    .route("/joins", joinRouter)
    .route("/invitations", invitationRouter)
    .route("/download", downloadRouter)
    .route("/scan", scanRouter)
    .route("/shared", sharedRouter)
    .route("/billing", billingRouter)
