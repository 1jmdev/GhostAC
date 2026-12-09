import { z } from "zod"
import { account } from "./player"

export const severity = z.enum([
    "informational",
    "low",
    "medium",
    "high",
    "critical",
])

export const inspectionModule = z.enum([
    "memory",
    "launch_arguments",
    "processes",
    "mods",
    "logs",
    "files",
    "artifacts",
    "network",
    "bypass",
])

const unsigned = z.number().nonnegative()

const evidence = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("file"),
        path: z.string(),
        detail: z.string().nullable(),
        timestamp: unsigned.nullish(),
    }),
    z.object({
        kind: z.literal("memory"),
        pid: unsigned,
        address: unsigned,
        excerpt: z.string(),
    }),
    z.object({
        kind: z.literal("process"),
        pid: unsigned,
        name: z.string(),
        detail: z.string().nullable(),
    }),
    z.object({
        kind: z.literal("registry"),
        key: z.string(),
        value: z.string().nullable(),
    }),
    z.object({
        kind: z.literal("event"),
        log: z.string(),
        id: unsigned,
        record: z.string(),
    }),
    z.object({
        kind: z.literal("domain"),
        name: z.string(),
        address: z.string().nullable(),
    }),
    z.object({
        kind: z.literal("modules"),
        names: z.array(z.string()),
    }),
    z.object({
        kind: z.literal("matches"),
        labels: z.array(z.string()),
    }),
    z.object({
        kind: z.literal("line"),
        text: z.string(),
    }),
    z.object({
        kind: z.literal("error"),
        message: z.string(),
    }),
    // Reports produced by scanners before 0.5 carry free-form text evidence.
    z.object({
        kind: z.literal("text"),
        detail: z.string(),
    }),
])

const finding = z.object({
    module: inspectionModule,
    severity,
    title: z.string(),
    client: z.string().nullable(),
    target: z.string().nullable(),
    evidence: z.array(evidence),
    timestamp: unsigned.nullable(),
})

const verdict = z.enum(["clean", "suspicious", "detected"])

// An incomplete inspection that found nothing must not be presented as clean.
export const sessionVerdict = z.enum([...verdict.options, "incomplete"])

export const host = z.object({
    os: z.string(),
    host: z.string(),
    boot_time: unsigned,
    elevated: z.boolean(),
    game_processes: unsigned,
})

// Identity fields are absent in reports from scanners before 0.5.
const identifiedHost = host.extend({
    device: z.string().max(64).nullish(),
    player: account.nullish(),
    accounts: z.array(account).max(64).default([]),
})

const installedMod = z.object({
    file_name: z.string(),
    path: z.string(),
    size: unsigned,
    sha1: z.string(),
    enabled: z.boolean(),
    changed: unsigned.nullish(),
    disabled_in_session: z.boolean().default(false),
    loaded: z.boolean().nullish(),
    release: z
        .object({
            project_id: z.string(),
            version_id: z.string(),
            version_number: z.string(),
            title: z.string().nullable(),
            slug: z.string().nullable(),
        })
        .nullable(),
})

// Reports produced by older scanners carry no game session.
const gameSession = z.object({
    pid: unsigned,
    game_directory: z.string(),
    mods: z.array(installedMod),
    verified: z.boolean(),
})

export const findingCounts = z.partialRecord(severity, z.number())

export const report = z.object({
    verdict,
    host: identifiedHost,
    modules: z.array(inspectionModule),
    started: unsigned,
    finished: unsigned,
    session: gameSession.nullish(),
    findings: z.array(finding),
})

export type Host = z.infer<typeof host>
export type FindingCounts = z.infer<typeof findingCounts>
export type Severity = z.infer<typeof severity>
export type InspectionModule = z.infer<typeof inspectionModule>
export type SessionVerdict = z.infer<typeof sessionVerdict>
export type Finding = z.infer<typeof finding>
export type Evidence = z.infer<typeof evidence>
export type InstalledMod = z.infer<typeof installedMod>
export type GameSession = z.infer<typeof gameSession>
export type Report = z.infer<typeof report>
