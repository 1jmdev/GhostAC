import { Hono } from "hono"
import { secureHeaders } from "hono/secure-headers"
import { handleError, handleNotFound } from "./middlewares/errors"
import { router } from "./routers"
import type { AppEnv } from "./types"

export const app = new Hono<AppEnv>()

app.use(secureHeaders())
app.route("/api", router)
app.notFound(handleNotFound)
app.onError(handleError)
