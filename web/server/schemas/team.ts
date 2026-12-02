import { z } from "zod"
import { plan } from "./plan"

export const role = z.enum(["screensharer", "admin", "owner"])
export const invitedRole = role.exclude(["owner"])

export const rank = (value: Role) => role.options.indexOf(value)

export const team = z.object({
    id: z.string(),
    name: z.string(),
    role,
    plan,
    created_at: z.number(),
})

export const member = z.object({
    id: z.string(),
    name: z.string(),
    avatar: z.string().nullable(),
    role,
    joined_at: z.number(),
})

export const teamInvitation = z.object({
    code: z.string(),
    role: invitedRole,
    created_by: z.string(),
    created_at: z.number(),
    expires_at: z.number(),
})

const name = z.string().trim().min(1).max(48)

export const teamBody = z.object({ name })

export const teamParameters = z.object({ teamId: z.nanoid() })

export const memberParameters = teamParameters.extend({
    userId: z.string().regex(/^\d+$/),
})

export const memberBody = z.object({ role: invitedRole })

export const teamInvitationBody = z.object({ role: invitedRole })

export const teamInvitationParameters = teamParameters.extend({
    code: z.nanoid(),
})

export const joinParameters = z.object({ code: z.nanoid() })

export type Role = z.infer<typeof role>
export type Team = z.infer<typeof team>
export type Member = z.infer<typeof member>
export type TeamInvitation = z.infer<typeof teamInvitation>
