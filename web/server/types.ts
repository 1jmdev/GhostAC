import type { DiscordUser } from "@hono/oauth-providers/discord"
import type { Plan } from "./schemas/plan"
import type { Session } from "./schemas/session"
import type { Role } from "./schemas/team"

export type Bindings = {
    DB: D1Database
    BUCKET: R2Bucket
    KV: KVNamespace
    DISCORD_CLIENT_ID: string
    DISCORD_CLIENT_SECRET: string
    AUTH_SECRET: string
    STRIPE_SECRET_KEY: string
    STRIPE_WEBHOOK_SECRET: string
}

export type AppEnv = {
    Bindings: Bindings
    Variables: {
        "user-discord"?: Partial<DiscordUser>
    }
}

export type UserEnv = AppEnv & {
    Variables: {
        jwtPayload: { sub: string }
    }
}

export type ScannerEnv = AppEnv & {
    Variables: {
        session: Session
    }
}

export type TeamEnv = UserEnv & {
    Variables: {
        role: Role
        plan: Plan
    }
}
