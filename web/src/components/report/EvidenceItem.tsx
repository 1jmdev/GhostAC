import type { Evidence } from "@schemas/report"
import { upperFirst } from "es-toolkit"

const formatValue = (name: string, value: string | number | null) =>
    name === "address" && value !== null ? `0x${value.toString(16)}` : value

export function EvidenceItem({
    evidence: { kind, ...fields },
}: {
    evidence: Evidence
}) {
    return (
        <dl className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-muted px-4 py-3">
            <dt className="col-span-2 font-medium">{upperFirst(kind)}</dt>
            {Object.entries(fields)
                .filter(([, value]) => value !== null)
                .map(([name, value]) => (
                    <div className="contents" key={name}>
                        <dt className="text-muted-foreground">
                            {upperFirst(name)}
                        </dt>
                        <dd className="wrap-anywhere whitespace-pre-wrap font-mono text-xs leading-5">
                            {formatValue(name, value)}
                        </dd>
                    </div>
                ))}
        </dl>
    )
}
