import type { Finding, GameSession } from "@schemas/report"
import { sortBy } from "es-toolkit"
import { FindingItem } from "@/components/report/FindingItem"
import { Badge } from "@/components/ui/badge"
import { countOf, SEVERITY_LEVELS } from "@/lib/presentation"

export function ModList({
    session,
    findings,
}: {
    session: GameSession | null | undefined
    findings: Finding[]
}) {
    if (!session) {
        return (
            <p className="text-muted-foreground text-sm">
                No running game was found, or the report comes from an older
                scanner.
            </p>
        )
    }

    const unmatched = session.mods.filter((mod) => !mod.release).length
    const issues = (path: string) =>
        sortBy(
            findings.filter((finding) => finding.target === path),
            [(finding) => SEVERITY_LEVELS.indexOf(finding.severity)]
        )

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-xl tracking-tight">
                        Mods
                    </h2>
                    <Badge variant={unmatched > 0 ? "warning" : "success"}>
                        {session.verified
                            ? `${unmatched} not on Modrinth`
                            : "Not verified"}
                    </Badge>
                </div>
                <p className="text-muted-foreground text-sm">
                    {countOf(session.mods.length, "mod")} in{" "}
                    <span className="break-all font-mono">
                        {session.game_directory}
                    </span>
                    , compared by SHA-1 against files published on Modrinth.
                </p>
            </div>
            {session.mods.length > 0 && (
                <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                    {sortBy(session.mods, [
                        (mod) => issues(mod.path).length === 0,
                        (mod) => Boolean(mod.release),
                        (mod) => mod.file_name.toLowerCase(),
                    ]).map((mod) => (
                        <li key={mod.path}>
                            <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                <div className="flex min-w-0 flex-col gap-0.5">
                                    <div className="flex items-center gap-2">
                                        <span className="truncate font-medium">
                                            {mod.file_name}
                                        </span>
                                        {!mod.enabled && (
                                            <Badge variant="secondary">
                                                Disabled
                                            </Badge>
                                        )}
                                    </div>
                                    <span className="truncate font-mono text-muted-foreground text-xs">
                                        {mod.sha1}
                                    </span>
                                </div>
                                {mod.release ? (
                                    <a
                                        className="shrink-0 text-sm hover:underline"
                                        href={`https://modrinth.com/mod/${mod.release.slug ?? mod.release.project_id}/version/${mod.release.version_id}`}
                                        rel="noreferrer"
                                        target="_blank"
                                    >
                                        {mod.release.title ??
                                            mod.release.project_id}{" "}
                                        <span className="text-muted-foreground">
                                            {mod.release.version_number}
                                        </span>
                                    </a>
                                ) : (
                                    <Badge
                                        className="shrink-0"
                                        variant={
                                            session.verified
                                                ? "warning"
                                                : "outline"
                                        }
                                    >
                                        {session.verified
                                            ? "Not on Modrinth"
                                            : "Unverified"}
                                    </Badge>
                                )}
                            </div>
                            {issues(mod.path).length > 0 && (
                                <ul className="divide-y border-t bg-muted/40">
                                    {issues(mod.path).map((finding, index) => (
                                        <FindingItem
                                            finding={finding}
                                            // biome-ignore lint/suspicious/noArrayIndexKey: The finding list never changes.
                                            key={index}
                                        />
                                    ))}
                                </ul>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}
