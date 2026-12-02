import type { Finding } from "@schemas/report"
import { ChevronDownIcon } from "lucide-react"
import { EvidenceItem } from "@/components/report/EvidenceItem"
import { Badge } from "@/components/ui/badge"
import {
    Collapsible,
    CollapsiblePanel,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { formatTime, MODULES, SEVERITIES } from "@/lib/presentation"

export function FindingItem({
    finding,
    open = false,
}: {
    finding: Finding
    open?: boolean
}) {
    const { label, variant } = SEVERITIES[finding.severity]
    const details = [MODULES[finding.module], finding.client, finding.target]
        .filter(Boolean)
        .join(", ")

    return (
        <li>
            <Collapsible defaultOpen={open}>
                <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-4 px-5 py-3.5 text-left outline-none hover:bg-accent focus-visible:bg-accent">
                    <span className="w-24 shrink-0">
                        <Badge variant={variant}>{label}</Badge>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className="wrap-anywhere font-medium text-sm">
                            {finding.title}
                        </span>
                        <span className="truncate text-muted-foreground text-sm">
                            {details}
                        </span>
                    </span>
                    <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-180" />
                </CollapsibleTrigger>
                <CollapsiblePanel>
                    <div className="flex flex-col gap-3 px-5 pt-1 pb-5 text-sm">
                        {finding.timestamp !== null && (
                            <p className="text-muted-foreground">
                                Occurred {formatTime(finding.timestamp)}
                            </p>
                        )}
                        {finding.evidence.length > 0 ? (
                            <ul className="divide-y rounded-lg border bg-muted/40">
                                {finding.evidence.map((evidence, index) => (
                                    <EvidenceItem
                                        evidence={evidence}
                                        // biome-ignore lint/suspicious/noArrayIndexKey: The evidence list never changes.
                                        key={index}
                                    />
                                ))}
                            </ul>
                        ) : (
                            <p className="text-muted-foreground">
                                No further evidence was recorded.
                            </p>
                        )}
                    </div>
                </CollapsiblePanel>
            </Collapsible>
        </li>
    )
}
