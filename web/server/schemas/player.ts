import { z } from "zod"

export const playerStatus = z.enum(["none", "watched", "banned", "cleared"])

export const account = z.object({
    uuid: z.string().regex(/^[0-9a-f]{32}$/),
    name: z.string().min(1).max(16),
})

export const player = z.object({
    id: z.string(),
    minecraft_uuid: z.string(),
    name: z.string(),
    status: playerStatus,
    first_seen_at: z.number(),
    last_seen_at: z.number(),
    sessions: z.number(),
})

export const linkedAccount = z.object({
    minecraft_uuid: z.string(),
    name: z.string(),
    shared_devices: z.number(),
    last_seen_at: z.number(),
    player_id: z.string().nullable(),
    status: playerStatus.nullable(),
})

export const listPlayersQuery = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    search: z.string().trim().max(32).optional(),
    status: playerStatus.optional(),
})

export const playerParameters = z.object({
    teamId: z.nanoid(),
    id: z.nanoid(),
})

export const playerStatusBody = z.object({ status: playerStatus })

export type PlayerStatus = z.infer<typeof playerStatus>
export type Account = z.infer<typeof account>
export type Player = z.infer<typeof player>
export type LinkedAccount = z.infer<typeof linkedAccount>
