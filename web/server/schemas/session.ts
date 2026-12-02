import { z } from "zod"
import { shareLifetime } from "./plan"
import { findingCounts, host, sessionVerdict } from "./report"

const decodeJson = (value: unknown) =>
    typeof value === "string" ? JSON.parse(value) : value

export const session = z.object({
    id: z.string(),
    team_id: z.string(),
    created_by: z.string(),
    created_by_name: z.string(),
    code: z.string(),
    player: z.string().nullable(),
    status: z.enum(["waiting", "running", "complete", "expired"]),
    verdict: sessionVerdict.nullable(),
    host: z.preprocess(decodeJson, host.nullable()),
    finding_counts: z.preprocess(decodeJson, findingCounts.nullable()),
    scanner_version: z.string().nullable(),
    rules_version: z.string().nullable(),
    created_at: z.number(),
    started_at: z.number().nullable(),
    finished_at: z.number().nullable(),
    share_token: z.string().nullable(),
    share_expires_at: z.number().nullable(),
    note: z.string().nullable(),
    player_id: z.string().nullable(),
    retained: z.coerce.boolean(),
})

export const sharedSession = session.omit({
    team_id: true,
    created_by: true,
    code: true,
    share_token: true,
    share_expires_at: true,
    note: true,
    player_id: true,
    retained: true,
})

export const createSessionBody = z.object({
    player: z.string().trim().min(1).max(32).optional(),
})

export const listSessionsQuery = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    search: z.string().trim().max(32).optional(),
    verdict: sessionVerdict.optional(),
    requester: z.string().regex(/^\d+$/).optional(),
    player: z.nanoid().optional(),
})

export const noteBody = z.object({
    note: z.string().trim().max(2000),
})

export const pinBody = z.object({
    retained: z.boolean(),
})

export const shareBody = z.object({
    expires_in: shareLifetime,
})

export const sessionParameters = z.object({
    teamId: z.nanoid(),
    id: z.nanoid(),
})

export const shareParameters = z.object({
    token: z.string().regex(/^[\w-]{32}$/),
})

export type Session = z.infer<typeof session>
export type SharedSession = z.infer<typeof sharedSession>
