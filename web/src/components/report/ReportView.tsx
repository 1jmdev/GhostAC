import type { Finding, SessionVerdict } from "@schemas/report"
import type { SharedSession } from "@schemas/session"
import { useQuery } from "@tanstack/react-query"
import {
    ChevronDownIcon,
    CircleCheckIcon,
    OctagonAlertIcon,
    TriangleAlertIcon,
} from "lucide-react"
import { ErrorState, Loading } from "@/components/layout/States"
import { FindingItem } from "@/components/report/FindingItem"
import { FindingList } from "@/components/report/FindingList"
import { ModList } from "@/components/report/ModList"
import {
    Collapsible,
    CollapsiblePanel,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { api } from "@/lib/api"
import {
    countOf,
    SEVERITIES,
    SEVERITY_LEVELS,
    VERDICTS,
} from "@/lib/presentation"

const RUNTIME_MODULES = new Set([
    "memory",
    "launch_arguments",
    "processes",
    "logs",
    "network",
    "bypass",
])

const TONES: Record<SessionVerdict, string> = {
    detected:
        "border-destructive/40 bg-destructive/8 text-destructive-foreground",
    suspicious: "border-warning/40 bg-warning/8 text-warning-foreground",
    incomplete: "border-warning/40 bg-warning/8 text-warning-foreground",
    clean: "border-success/40 bg-success/8 text-success-foreground",
}

const ICONS = {
    detected: OctagonAlertIcon,
    suspicious: TriangleAlertIcon,
    incomplete: TriangleAlertIcon,
    clean: CircleCheckIcon,
}

const SUMMARIES: Record<SessionVerdict, string> = {
    detected: "Cheating software was identified on this computer.",
    suspicious: "Some findings need a manual review before a decision.",
    incomplete:
        "Nothing serious was found, but some checks could not run. Do not treat this as a clean result.",
    clean: "No cheating software was found.",
}

export const useReport = (path: string) =>
    useQuery({
        queryKey: ["report", path],
        queryFn: () => api.report(path),
        staleTime: Number.POSITIVE_INFINITY,
    })

export function ReportView({
    session,
    path,
}: {
    session: SharedSession
    path: string
}) {
    const { data: report, isPending, refetch } = useReport(path)

    if (isPending) {
        return <Loading />
    }

    if (!report) {
        return <ErrorState onRetry={refetch} />
    }

    const verdict = session.verdict ?? report.verdict
    const Icon = ICONS[verdict]
    const flagged = report.findings.filter(
        (finding) => finding.severity !== "informational"
    )
    const loaded = new Set(
        report.session?.mods
            .filter(
                (mod) => mod.enabled || mod.loaded || mod.disabled_in_session
            )
            .map(({ path }) => path)
    )
    const inGame = (finding: Finding) =>
        RUNTIME_MODULES.has(finding.module) || loaded.has(finding.target ?? "")
    const running = flagged.filter(inGame)
    const stored = flagged.filter((finding) => !inGame(finding))
    const logs = flagged.filter((finding) => finding.module === "logs")
    const notes = report.findings.filter(
        (finding) => finding.severity === "informational"
    )

    return (
        <div className="flex flex-col gap-10">
            <section
                className={`flex flex-col gap-4 rounded-2xl border p-6 ${TONES[verdict]}`}
            >
                <div className="flex items-start gap-4">
                    <Icon className="mt-1 size-7 shrink-0" />
                    <div className="flex flex-col gap-1">
                        <h2 className="font-semibold text-2xl tracking-tight">
                            {VERDICTS[verdict].label}
                        </h2>
                        <p className="text-foreground/80">
                            {SUMMARIES[verdict]}
                        </p>
                    </div>
                </div>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-foreground sm:grid-cols-4">
                    {[
                        ["In-game findings", running.length],
                        ["File findings", stored.length],
                        ...SEVERITY_LEVELS.slice(0, 2).map((level) => [
                            SEVERITIES[level].label,
                            session.finding_counts?.[level] ?? 0,
                        ]),
                    ].map(([label, value]) => (
                        <div
                            className="flex flex-col gap-0.5 bg-card px-4 py-3"
                            key={label}
                        >
                            <dt className="text-muted-foreground text-xs">
                                {label}
                            </dt>
                            <dd className="font-semibold text-xl tabular-nums">
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>
            </section>
            <Tabs className="gap-6" defaultValue="game">
                <TabsList className="w-full">
                    <TabsTab value="game">In-game ({running.length})</TabsTab>
                    <TabsTab value="files">Files ({stored.length})</TabsTab>
                    <TabsTab value="mods">
                        Mods ({report.session?.mods.length ?? 0})
                    </TabsTab>
                    <TabsTab value="logs">Logs ({logs.length})</TabsTab>
                </TabsList>
                <TabsPanel value="game">
                    <FindingList
                        description="Loaded into the game while it was running: injected code, cheat processes, launch arguments, network activity, game logs and the mods of the running instance."
                        emphasis
                        findings={running}
                        title="In-game findings"
                    />
                </TabsPanel>
                <TabsPanel value="files">
                    <FindingList
                        description="Present on disk but not necessarily in use: mods in other profiles, downloaded clients and traces of past execution."
                        emphasis
                        findings={stored}
                        title="File findings"
                    />
                </TabsPanel>
                <TabsPanel value="mods">
                    <ModList findings={flagged} session={report.session} />
                </TabsPanel>
                <TabsPanel value="logs">
                    <FindingList
                        description="Game logs checked for cheat signatures and for signs of editing: timestamps out of order, a rewritten or replaced file, entries missing from the mod list, and lines that only survive in debug.log or the original file the game still holds open."
                        emphasis
                        findings={logs}
                        title="Game logs"
                    />
                </TabsPanel>
            </Tabs>
            {notes.length > 0 && (
                <Collapsible className="flex flex-col gap-3">
                    <CollapsibleTrigger className="group flex cursor-pointer items-center gap-2 self-start text-muted-foreground text-sm hover:text-foreground">
                        <ChevronDownIcon className="size-4 transition-transform group-data-panel-open:rotate-180" />
                        {countOf(notes.length, "scan note")}
                    </CollapsibleTrigger>
                    <CollapsiblePanel>
                        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                            {notes.map((finding, index) => (
                                <FindingItem
                                    finding={finding}
                                    // biome-ignore lint/suspicious/noArrayIndexKey: The finding list never changes.
                                    key={index}
                                />
                            ))}
                        </ul>
                    </CollapsiblePanel>
                </Collapsible>
            )}
        </div>
    )
}
