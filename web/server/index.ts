import { app } from "./app"
import { removeExpiredSessions } from "./services/retention"
import type { Bindings } from "./types"

export default {
    fetch: app.fetch,
    scheduled: (_, env) => removeExpiredSessions(env),
} satisfies ExportedHandler<Bindings>
