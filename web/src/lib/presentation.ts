import type { PlayerStatus } from "@schemas/player"
import type {
    InspectionModule,
    SessionVerdict,
    Severity,
} from "@schemas/report"
import type { SharedSession } from "@schemas/session"
import { format, formatDistanceToNow, fromUnixTime } from "date-fns"
import type { BadgeProps } from "@/components/ui/badge"

type Presentation = { label: string; variant: BadgeProps["variant"] }

export const SEVERITIES: Record<Severity, Presentation> = {
    critical: { label: "Critical", variant: "destructive" },
    high: { label: "High", variant: "error" },
    medium: { label: "Medium", variant: "warning" },
    low: { label: "Low", variant: "info" },
    informational: { label: "Informational", variant: "secondary" },
}

export const SEVERITY_LEVELS = Object.keys(SEVERITIES) as Severity[]

export const MODULES: Record<InspectionModule, string> = {
    memory: "Memory",
    launch_arguments: "Launch arguments",
    processes: "Processes",
    mods: "Mods",
    logs: "Game logs",
    files: "Files",
    artifacts: "Artifacts",
    network: "Network",
    bypass: "Bypass",
}

export const VERDICTS: Record<SessionVerdict, Presentation> = {
    clean: { label: "Clean", variant: "success" },
    suspicious: { label: "Suspicious", variant: "warning" },
    detected: { label: "Detected", variant: "destructive" },
    incomplete: { label: "Incomplete", variant: "warning" },
}

export const PLAYER_STATUSES: Record<PlayerStatus, Presentation> = {
    none: { label: "No status", variant: "outline" },
    watched: { label: "Watched", variant: "warning" },
    banned: { label: "Banned", variant: "destructive" },
    cleared: { label: "Cleared", variant: "success" },
}

const STATUSES: Record<SharedSession["status"], Presentation> = {
    waiting: { label: "Waiting", variant: "secondary" },
    running: { label: "Scanning", variant: "info" },
    complete: { label: "Complete", variant: "success" },
    expired: { label: "Expired", variant: "outline" },
}

export const presentSession = ({ status, verdict }: SharedSession) =>
    verdict ? VERDICTS[verdict] : STATUSES[status]

export const isActive = ({ status }: SharedSession) =>
    status === "waiting" || status === "running"

export const formatTime = (timestamp: number) =>
    format(fromUnixTime(timestamp), "d MMM yyyy, HH:mm:ss")

export const formatAge = (timestamp: number) =>
    formatDistanceToNow(fromUnixTime(timestamp), { addSuffix: true })

export const countOf = (count: number, noun: string) =>
    `${count} ${noun}${count === 1 ? "" : "s"}`
