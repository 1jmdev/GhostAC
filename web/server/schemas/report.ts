import { z } from "zod"

const severity = z.enum(["informational", "low", "medium", "high", "critical"])

const inspectionModule = z.enum([
    "memory",
    "launch_arguments",
    "processes",
    "mods",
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

export const verdict = z.enum(["clean", "suspicious", "detected"])

export const host = z.object({
    os: z.string(),
    host: z.string(),
    boot_time: unsigned,
    elevated: z.boolean(),
    game_processes: unsigned,
})

export const findingCounts = z.partialRecord(severity, z.number())

export const report = z.object({
    verdict,
    host,
    modules: z.array(inspectionModule),
    started: unsigned,
    finished: unsigned,
    findings: z.array(finding),
})

export type FindingCounts = z.infer<typeof findingCounts>
export type Report = z.infer<typeof report>
