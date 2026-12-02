import type { Evidence } from "@schemas/report"
import {
    CircleAlertIcon,
    CpuIcon,
    DatabaseIcon,
    FileIcon,
    GlobeIcon,
    type LucideIcon,
    ScrollTextIcon,
    TagsIcon,
    TerminalIcon,
} from "lucide-react"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { formatTime } from "@/lib/presentation"

const ICONS: Record<Evidence["kind"], LucideIcon> = {
    file: FileIcon,
    memory: CpuIcon,
    process: CpuIcon,
    registry: DatabaseIcon,
    event: ScrollTextIcon,
    domain: GlobeIcon,
    modules: TagsIcon,
    matches: TagsIcon,
    line: TerminalIcon,
    error: CircleAlertIcon,
    text: FileIcon,
}

const Code = ({ children }: { children: ReactNode }) => (
    <code className="wrap-anywhere whitespace-pre-wrap font-mono text-muted-foreground text-xs">
        {children}
    </code>
)

const Labels = ({ title, labels }: { title: string; labels: string[] }) => (
    <>
        <span className="text-muted-foreground">{title}</span>
        <span className="flex flex-wrap gap-1.5">
            {labels.map((label) => (
                <Badge key={label} variant="outline">
                    {label}
                </Badge>
            ))}
        </span>
    </>
)

function present(evidence: Evidence): ReactNode {
    switch (evidence.kind) {
        case "file": {
            const name = evidence.path.split(/[\\/]/).pop() ?? ""
            return (
                <>
                    <span className="wrap-anywhere font-medium">{name}</span>
                    {name !== evidence.path && (
                        <Code>{evidence.path.slice(0, -name.length)}</Code>
                    )}
                    {evidence.detail && <Code>{evidence.detail}</Code>}
                </>
            )
        }
        case "memory":
            return (
                <>
                    <span className="text-muted-foreground">
                        Process {evidence.pid} at 0x
                        {evidence.address.toString(16)}
                    </span>
                    <Code>{evidence.excerpt}</Code>
                </>
            )
        case "process":
            return (
                <>
                    <span className="font-medium">
                        {evidence.name}{" "}
                        <span className="font-normal text-muted-foreground">
                            PID {evidence.pid}
                        </span>
                    </span>
                    {evidence.detail && <Code>{evidence.detail}</Code>}
                </>
            )
        case "registry":
            return (
                <>
                    <Code>{evidence.key}</Code>
                    {evidence.value && <span>{evidence.value}</span>}
                </>
            )
        case "event":
            return (
                <>
                    <span className="font-medium">
                        {evidence.log}, event {evidence.id}
                    </span>
                    <Code>{evidence.record}</Code>
                </>
            )
        case "domain":
            return (
                <span className="wrap-anywhere font-medium font-mono text-xs">
                    {evidence.name}
                    {evidence.address && (
                        <span className="text-muted-foreground">
                            {" → "}
                            {evidence.address}
                        </span>
                    )}
                </span>
            )
        case "modules":
            return <Labels labels={evidence.names} title="Cheat modules" />
        case "matches":
            return (
                <Labels labels={evidence.labels} title="Matched signatures" />
            )
        case "line":
            return <Code>{evidence.text}</Code>
        case "error":
            return (
                <span className="text-destructive-foreground">
                    {evidence.message}
                </span>
            )
        case "text":
            return <Code>{evidence.detail}</Code>
    }
}

export function EvidenceItem({ evidence }: { evidence: Evidence }) {
    const Icon = ICONS[evidence.kind]

    return (
        <li className="flex items-start gap-3 px-4 py-2.5">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                {present(evidence)}
            </div>
            {evidence.kind === "file" && evidence.timestamp && (
                <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                    {formatTime(evidence.timestamp)}
                </span>
            )}
        </li>
    )
}
