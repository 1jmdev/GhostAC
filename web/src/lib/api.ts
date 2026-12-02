import type { Platform } from "@schemas/code"
import type {
    Billing,
    BillingInterval,
    PaidPlan,
    ShareLifetime,
} from "@schemas/plan"
import type { LinkedAccount, Player, PlayerStatus } from "@schemas/player"
import type { Report } from "@schemas/report"
import type { Session, SharedSession } from "@schemas/session"
import type { Member, Role, Team, TeamInvitation } from "@schemas/team"
import ky, { isHTTPError } from "ky"

export type User = {
    id: string
    name: string
    avatar: string | null
}

export type Invitation = {
    requested_by: string
    team: string
    player: string | null
    available: Record<Platform, boolean>
}

export type TeamInvitationPreview = {
    team_id: string
    team: string
    role: Role
}

export type SessionFilters = Partial<
    Record<"search" | "verdict" | "requester" | "player", string>
>

export type PlayerFilters = Partial<Record<"search" | "status", string>>

export const PAGE_SIZE = 50
export const LOGIN_URL = "/api/auth/discord"

const client = ky.create({ prefix: "/api", retry: 0 })

export const hasStatus = (error: unknown, status: number) =>
    isHTTPError(error) && error.response.status === status

export const api = {
    user: () => client.get("auth/user").json<{ user: User }>(),
    logout: () => client.post("auth/logout"),
    teams: () => client.get("teams").json<{ teams: Team[] }>(),
    team: (teamId: string) =>
        client.get(`teams/${teamId}`).json<{ team: Team }>(),
    createTeam: (name: string) =>
        client.post("teams", { json: { name } }).json<{ team: Team }>(),
    renameTeam: (teamId: string, name: string) =>
        client.patch(`teams/${teamId}`, { json: { name } }),
    deleteTeam: (teamId: string) => client.delete(`teams/${teamId}`),
    members: (teamId: string) =>
        client.get(`teams/${teamId}/members`).json<{ members: Member[] }>(),
    changeRole: (teamId: string, userId: string, role: Role) =>
        client.patch(`teams/${teamId}/members/${userId}`, { json: { role } }),
    transferOwnership: (teamId: string, userId: string) =>
        client.post(`teams/${teamId}/members/${userId}/ownership`),
    removeMember: (teamId: string, userId: string) =>
        client.delete(`teams/${teamId}/members/${userId}`),
    teamInvitations: (teamId: string) =>
        client
            .get(`teams/${teamId}/invitations`)
            .json<{ invitations: TeamInvitation[] }>(),
    createTeamInvitation: (teamId: string, role: Role) =>
        client
            .post(`teams/${teamId}/invitations`, { json: { role } })
            .json<{ invitation: TeamInvitation }>(),
    revokeTeamInvitation: (teamId: string, code: string) =>
        client.delete(`teams/${teamId}/invitations/${code}`),
    joinPreview: (code: string) =>
        client
            .get(`joins/${code}`)
            .json<{ invitation: TeamInvitationPreview }>(),
    join: (code: string) =>
        client.post(`joins/${code}`).json<{ team_id: string }>(),
    sessions: (teamId: string, offset: number, filters: SessionFilters) =>
        client
            .get(`teams/${teamId}/sessions`, {
                searchParams: { limit: PAGE_SIZE, offset, ...filters },
            })
            .json<{ sessions: Session[] }>(),
    session: (teamId: string, id: string) =>
        client
            .get(`teams/${teamId}/sessions/${id}`)
            .json<{ session: Session }>(),
    report: (path: string) =>
        client.get(path, { timeout: 60_000 }).json<Report>(),
    shareSession: (teamId: string, id: string, expiresIn: ShareLifetime) =>
        client
            .put(`teams/${teamId}/sessions/${id}/share`, {
                json: { expires_in: expiresIn },
            })
            .json<{ session: Session }>(),
    saveNote: (teamId: string, id: string, note: string) =>
        client
            .put(`teams/${teamId}/sessions/${id}/note`, { json: { note } })
            .json<{ session: Session }>(),
    unshareSession: (teamId: string, id: string) =>
        client
            .delete(`teams/${teamId}/sessions/${id}/share`)
            .json<{ session: Session }>(),
    shared: (token: string) =>
        client.get(`shared/${token}`).json<{ session: SharedSession }>(),
    createSession: (teamId: string, player?: string) =>
        client
            .post(`teams/${teamId}/sessions`, { json: { player } })
            .json<{ session: Session }>(),
    deleteSession: (teamId: string, id: string) =>
        client.delete(`teams/${teamId}/sessions/${id}`),
    pinSession: (teamId: string, id: string, retained: boolean) =>
        client
            .put(`teams/${teamId}/sessions/${id}/pin`, { json: { retained } })
            .json<{ session: Session }>(),
    players: (teamId: string, offset: number, filters: PlayerFilters) =>
        client
            .get(`teams/${teamId}/players`, {
                searchParams: { limit: PAGE_SIZE, offset, ...filters },
            })
            .json<{ players: Player[] }>(),
    player: (teamId: string, id: string) =>
        client
            .get(`teams/${teamId}/players/${id}`)
            .json<{ player: Player; linked: LinkedAccount[] }>(),
    setPlayerStatus: (teamId: string, id: string, status: PlayerStatus) =>
        client.put(`teams/${teamId}/players/${id}/status`, {
            json: { status },
        }),
    billing: (teamId: string) =>
        client.get(`teams/${teamId}/billing`).json<{ billing: Billing }>(),
    checkout: (teamId: string, plan: PaidPlan, interval: BillingInterval) =>
        client
            .post(`teams/${teamId}/billing/checkout`, {
                json: { plan, interval },
            })
            .json<{ url: string }>(),
    billingPortal: (teamId: string) =>
        client.post(`teams/${teamId}/billing/portal`).json<{ url: string }>(),
    syncBilling: (teamId: string) =>
        client.post(`teams/${teamId}/billing/sync`),
    invitation: (code: string) =>
        client.get(`invitations/${code}`).json<{ invitation: Invitation }>(),
}
