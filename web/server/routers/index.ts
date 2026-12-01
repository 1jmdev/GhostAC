import { Hono } from "hono"
import type { AppEnv } from "../types"
import { authRouter } from "./auth"
import { downloadRouter } from "./download"
import { invitationRouter } from "./invitations"
import { scanRouter } from "./scans"
import { sessionRouter } from "./sessions"

export const router = new Hono<AppEnv>()
    .get("/health", (c) => c.json({ ok: true }))
    .route("/auth", authRouter)
    .route("/sessions", sessionRouter)
    .route("/invitations", invitationRouter)
    .route("/download", downloadRouter)
    .route("/scan", scanRouter)
