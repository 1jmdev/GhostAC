import { Hono } from "hono"
import * as auth from "../controllers/auth"
import type { AppEnv } from "../types"

export const authRouter = new Hono<AppEnv>()
    .get("/discord", ...auth.login)
    .get("/user", ...auth.currentUser)
    .post("/logout", ...auth.logout)
