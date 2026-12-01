import type { ErrorHandler, NotFoundHandler } from "hono"
import { HTTPException } from "hono/http-exception"
import type { AppEnv } from "../types"

export const handleNotFound: NotFoundHandler<AppEnv> = (c) =>
    c.json({ error: "Not found" }, 404)

export const handleError: ErrorHandler<AppEnv> = (error, c) => {
    if (error instanceof HTTPException) {
        return c.json(
            { error: error.message || error.res?.statusText },
            error.status
        )
    }

    console.error(error)

    return c.json({ error: "Internal server error" }, 500)
}
