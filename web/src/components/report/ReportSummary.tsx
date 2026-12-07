import type { SharedSession } from "@schemas/session"
import { useReport } from "@/components/report/ReportView"
import { formatTime } from "@/lib/presentation"

export function ReportSummary({
    path,
    session,
}: {
    path: string
    session: SharedSession
}) {
    const { data: report } = useReport(path)

    if (!report) {
        return null
    }

    const details = {
        Computer: report.host.host,
        System: report.host.os,
        "Started up": formatTime(report.host.boot_time),
        Administrator: report.host.elevated ? "Yes" : "No",
        "Game processes": report.host.game_processes,
        "Scan duration": `${report.finished - report.started} s`,
        Finished: formatTime(report.finished),
        Scanner: session.scanner_version,
        Rules: session.rules_version,
    }

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
                Computer
            </h2>
            <dl className="flex flex-col gap-2 text-sm">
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
