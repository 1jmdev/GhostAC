import type { Finding } from "@schemas/report"
import { groupBy } from "es-toolkit"
import { useState } from "react"
import { FindingItem } from "@/components/report/FindingItem"
import { Badge } from "@/components/ui/badge"
import {
    Dialog,
    DialogDescription,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from "@/components/ui/dialog"
import { countOf, SEVERITIES, SEVERITY_LEVELS } from "@/lib/presentation"

type Detection = { name: string; kind: string; findings: Finding[] }

const collect = (findings: Finding[]): Detection[] => [
    ...Object.entries(
        groupBy(
            findings.filter((finding) => finding.client),
            (finding) => finding.client as string
        )
    ).map(([name, findings]) => ({ name, kind: "Client", findings })),
    ...Object.entries(
        groupBy(
            findings.flatMap((finding) =>
                finding.evidence.flatMap((evidence) =>
                    evidence.kind === "modules"
                        ? evidence.names.map((name) => ({ name, finding }))
                        : []
                )
            ),
            ({ name }) => name
        )
    ).map(([name, entries]) => ({
        name,
        kind: "Cheat module",
        findings: [...new Set(entries.map(({ finding }) => finding))],
    })),
]

const highest = (findings: Finding[]) =>
    SEVERITY_LEVELS.find((level) =>
        findings.some((finding) => finding.severity === level)
    ) ?? "informational"

export function DetectionOverview({ findings }: { findings: Finding[] }) {
    const [selected, setSelected] = useState<Detection | null>(null)
    const detections = collect(findings)

    if (detections.length === 0) {
        return null
    }

    return (
        <section className="flex flex-col gap-4">
            <h2 className="font-semibold text-lg">
                Detected clients and modules
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {detections.map((detection) => {
                    const { label, variant } =
                        SEVERITIES[highest(detection.findings)]
                    return (
                        <li key={`${detection.kind}:${detection.name}`}>
                            <button
                                className="flex w-full cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left outline-none hover:bg-accent focus-visible:bg-accent"
                                onClick={() => setSelected(detection)}
                                type="button"
                            >
                                <span className="flex min-w-0 flex-1 flex-col">
                                    <span className="truncate font-medium">
                                        {detection.name}
                                    </span>
                                    <span className="text-muted-foreground text-sm">
                                        {detection.kind},{" "}
                                        {countOf(
                                            detection.findings.length,
                                            "finding"
                                        )}
                                    </span>
                                </span>
                                <Badge variant={variant}>{label}</Badge>
                            </button>
                        </li>
                    )
                })}
            </ul>
            <Dialog
                onOpenChange={(open) => !open && setSelected(null)}
                open={selected !== null}
            >
                <DialogPopup className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>{selected?.name}</DialogTitle>
                        <DialogDescription>
                            {selected?.kind}, evidence from{" "}
                            {countOf(selected?.findings.length ?? 0, "finding")}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogPanel>
                        <ul className="divide-y overflow-hidden rounded-xl border">
                            {selected?.findings.map((finding) => (
                                <FindingItem
                                    finding={finding}
                                    key={findings.indexOf(finding)}
                                    open
                                />
                            ))}
                        </ul>
                    </DialogPanel>
                </DialogPopup>
            </Dialog>
        </section>
    )
}
