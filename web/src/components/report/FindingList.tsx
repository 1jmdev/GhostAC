import type { Finding, InspectionModule, Severity } from "@schemas/report"
import { useDeferredValue, useState } from "react"
import { Message } from "@/components/layout/States"
import { FilterSelect } from "@/components/report/FilterSelect"
import { FindingItem } from "@/components/report/FindingItem"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MODULES, SEVERITIES, SEVERITY_LEVELS } from "@/lib/presentation"

const PAGE_SIZE = 100

const SEVERITY_OPTIONS = SEVERITY_LEVELS.map((value) => ({
    value,
    label: SEVERITIES[value].label,
}))

export function FindingList({
    findings,
    modules,
}: {
    findings: Finding[]
    modules: InspectionModule[]
}) {
    const [search, setSearch] = useState("")
    const [severity, setSeverity] = useState<Severity | null>(null)
    const [module, setModule] = useState<InspectionModule | null>(null)
    const [limit, setLimit] = useState(PAGE_SIZE)
    const term = useDeferredValue(search.trim().toLowerCase())

    const matches = findings.filter(
        (finding) =>
            (!severity || finding.severity === severity) &&
            (!module || finding.module === module) &&
            (!term ||
                [
                    finding.title,
                    finding.client,
                    finding.target,
                    ...finding.evidence.flatMap(Object.values),
                ].some((text) => String(text).toLowerCase().includes(term)))
    )

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
                <h2 className="me-auto font-semibold text-lg max-sm:w-full">
                    Findings
                </h2>
                <Input
                    aria-label="Search findings"
                    className="sm:w-56"
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search"
                    type="search"
                    value={search}
                />
                <FilterSelect
                    label="All severities"
                    onChange={setSeverity}
                    options={SEVERITY_OPTIONS}
                    value={severity}
                />
                <FilterSelect
                    label="All modules"
                    onChange={setModule}
                    options={modules.map((value) => ({
                        value,
                        label: MODULES[value],
                    }))}
                    value={module}
                />
            </div>
            {matches.length > 0 ? (
                <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                    {matches.slice(0, limit).map((finding) => (
                        <FindingItem
                            finding={finding}
                            key={findings.indexOf(finding)}
                        />
                    ))}
                </ul>
            ) : (
                <Message
                    description={
                        findings.length > 0
                            ? "Change the search or the filters."
                            : "The scanner reported nothing."
                    }
                    title="No findings"
                />
            )}
            {matches.length > limit && (
                <Button
                    className="self-center"
                    onClick={() => setLimit(limit + PAGE_SIZE)}
                    variant="outline"
                >
                    Show more ({matches.length - limit})
                </Button>
            )}
        </section>
    )
}
