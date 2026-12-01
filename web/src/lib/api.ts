import type { Platform } from "@schemas/code"
import type { Report } from "@schemas/report"
import type { Session } from "@schemas/session"
import ky, { isHTTPError } from "ky"

export type User = {
    id: string
    name: string
    avatar: string | null
}

export type Invitation = {
    requested_by: string
    player: string | null
    available: Record<Platform, boolean>
}

export const PAGE_SIZE = 50
export const LOGIN_URL = "/api/auth/discord"

const client = ky.create({ prefix: "/api", retry: 0 })

export const hasStatus = (error: unknown, status: number) =>
    isHTTPError(error) && error.response.status === status

export const api = {
    user: () => client.get("auth/user").json<{ user: User }>(),
    logout: () => client.post("auth/logout"),
    sessions: (offset: number) =>
        client
            .get("sessions", { searchParams: { limit: PAGE_SIZE, offset } })
            .json<{ sessions: Session[] }>(),
    session: (id: string) =>
        client.get(`sessions/${id}`).json<{ session: Session }>(),
    report: (id: string) =>
        client.get(`sessions/${id}/report`, { timeout: 60_000 }).json<Report>(),
    createSession: (player?: string) =>
        client
            .post("sessions", { json: { player } })
            .json<{ session: Session }>(),
    deleteSession: (id: string) => client.delete(`sessions/${id}`),
    invitation: (code: string) =>
        client.get(`invitations/${code}`).json<{ invitation: Invitation }>(),
}
