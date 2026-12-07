import type { Finding } from "@schemas/report"
import { sortBy } from "es-toolkit"
import { DetectionOverview } from "@/components/report/DetectionOverview"
import { FindingItem } from "@/components/report/FindingItem"
import { Badge } from "@/components/ui/badge"
import { SEVERITY_LEVELS } from "@/lib/presentation"

export function FindingList({
    title,
    description,
    findings,
    emphasis = false,
}: {
    title: string
    description: string
    findings: Finding[]
    emphasis?: boolean
}) {
    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                    <h2
                        className={
                            emphasis
                                ? "font-semibold text-xl tracking-tight"
                                : "font-semibold text-lg tracking-tight"
                        }
                    >
                        {title}
                    </h2>
                    <Badge
                        variant={findings.length > 0 ? "outline" : "success"}
                    >
                        {findings.length > 0 ? findings.length : "Clear"}
                    </Badge>
                </div>
                <p className="text-muted-foreground text-sm">{description}</p>
            </div>
            <DetectionOverview findings={findings} />
            {findings.length > 0 && (
                <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                    {sortBy(findings, [
                        (finding) => SEVERITY_LEVELS.indexOf(finding.severity),
                    ]).map((finding, index) => (
                        <FindingItem
                            finding={finding}
                            // biome-ignore lint/suspicious/noArrayIndexKey: The finding list never changes.
                            key={index}
                        />
                    ))}
                </ul>
            )}
        </section>
    )
}
