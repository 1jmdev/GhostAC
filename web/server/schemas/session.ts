import { z } from "zod"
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
})

export const createSessionBody = z.object({
    player: z.string().trim().min(1).max(32).optional(),
})

export const listSessionsQuery = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
})

export const sessionParameters = z.object({
    teamId: z.nanoid(),
    id: z.nanoid(),
})

export type Session = z.infer<typeof session>
