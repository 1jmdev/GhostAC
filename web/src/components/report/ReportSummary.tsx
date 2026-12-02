import type { Report } from "@schemas/report"
import type { SharedSession } from "@schemas/session"
import { formatTime, SEVERITIES, SEVERITY_LEVELS } from "@/lib/presentation"

export function ReportSummary({
    report,
    session,
}: {
    report: Report
    session: SharedSession
}) {
    const details = {
        Computer: report.host.host,
        System: report.host.os,
        "Started up": formatTime(report.host.boot_time),
        Administrator: report.host.elevated ? "Yes" : "No",
        "Minecraft processes": report.host.game_processes,
        "Scan duration": `${report.finished - report.started} s`,
        Finished: formatTime(report.finished),
        Versions: `Scanner ${session.scanner_version}, rules ${session.rules_version}`,
    }

    return (
        <section className="overflow-hidden rounded-xl border bg-card">
            <dl className="grid grid-cols-2 border-b sm:grid-cols-5">
                {SEVERITY_LEVELS.map((level) => (
                    <div className="flex flex-col gap-1 px-5 py-4" key={level}>
                        <dt className="text-muted-foreground text-sm">
                            {SEVERITIES[level].label}
                        </dt>
                        <dd className="font-semibold text-2xl tabular-nums">
                            {session.finding_counts?.[level] ?? 0}
                        </dd>
                    </div>
                ))}
            </dl>
            <dl className="grid gap-x-8 gap-y-2.5 p-5 text-sm sm:grid-cols-2">
                {Object.entries(details).map(([label, value]) => (
                    <div className="flex justify-between gap-4" key={label}>
                        <dt className="shrink-0 text-muted-foreground">
                            {label}
                        </dt>
                        <dd className="wrap-anywhere text-right">{value}</dd>
                    </div>
                ))}
            </dl>
        </section>
    )
}
