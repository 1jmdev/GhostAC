import { useQuery } from "@tanstack/react-query"
import { ChevronRightIcon } from "lucide-react"
import { Link, useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { ReportSummary } from "@/components/report/ReportSummary"
import { ReportView } from "@/components/report/ReportView"
import { DeleteSession } from "@/components/sessions/DeleteSession"
import { PinSession } from "@/components/sessions/PinSession"
import { SessionBadge } from "@/components/sessions/SessionBadge"
import { SessionNote } from "@/components/sessions/SessionNote"
import { ShareLink } from "@/components/sessions/ShareLink"
import { ShareReport } from "@/components/sessions/ShareReport"
import { useTeam } from "@/components/teams/TeamLayout"
import { useUser } from "@/hooks/use-user"
import { api, hasStatus } from "@/lib/api"
import { formatTime, isActive } from "@/lib/presentation"
import { NotFound } from "@/pages/NotFound"

export function Session() {
    const { id = "" } = useParams()
    const team = useTeam()
    const { data: user } = useUser()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["session", team.id, id],
        queryFn: () => api.session(team.id, id),
        refetchInterval: ({ state }) =>
            state.data && isActive(state.data.session) ? 2000 : false,
    })

    if (isPending) {
        return <Loading />
    }

    if (hasStatus(error, 400) || hasStatus(error, 404)) {
        return <NotFound />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const { session } = data
    const manageable =
        team.role !== "screensharer" || session.created_by === user?.id
    const path = `teams/${team.id}/sessions/${session.id}/report`

    return (
        <div className="flex flex-1 flex-col gap-8">
            <div className="flex flex-col gap-2">
                <nav className="flex items-center gap-1 text-muted-foreground text-sm">
                    <Link
                        className="hover:text-foreground"
                        to={`/teams/${team.id}`}
                    >
                        Sessions
                    </Link>
                    <ChevronRightIcon className="size-3.5" />
                    <span className="font-mono">{session.code}</span>
                </nav>
                <div className="flex min-w-0 items-center gap-3">
                    <h1 className="truncate font-heading font-semibold text-3xl tracking-tight">
                        {session.player ?? "Unnamed player"}
                    </h1>
                    <SessionBadge session={session} />
                </div>
            </div>
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
                <div className="flex min-w-0 flex-col gap-6">
                    {session.status === "waiting" && (
                        <ShareLink code={session.code} />
                    )}
                    {session.status === "running" && (
                        <div className="flex flex-col rounded-2xl border bg-card py-6">
                            <Loading />
                            <p className="text-center text-muted-foreground text-sm">
                                The player is being scanned. The report opens
                                here when it arrives.
                            </p>
                        </div>
                    )}
                    {session.status === "expired" && (
                        <Message
                            description={
                                session.started_at
                                    ? "The scan started but no report arrived in time. Do not treat this as a clean result."
                                    : "The player did not start the scan within 30 minutes. Create a new session to try again."
                            }
                            title="This session expired"
                        />
                    )}
                    {session.status === "complete" && (
                        <ReportView path={path} session={session} />
                    )}
                </div>
                <aside className="flex flex-col gap-6 divide-y rounded-2xl border bg-card p-5 *:pb-6 *:last:pb-0 lg:sticky lg:top-8">
                    <section className="flex flex-col gap-3">
                        <h2 className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
                            Session
                        </h2>
                        <dl className="flex flex-col gap-2 text-sm">
                            {Object.entries({
                                "Requested by": session.created_by_name,
                                Created: formatTime(session.created_at),
                                Code: session.code,
                            }).map(([label, value]) => (
                                <div
                                    className="flex justify-between gap-4"
                                    key={label}
                                >
                                    <dt className="text-muted-foreground">
                                        {label}
                                    </dt>
                                    <dd className="wrap-anywhere text-right">
                                        {value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        {session.player_id && (
                            <Link
                                className="text-sm underline underline-offset-4 hover:text-foreground"
                                to={`/teams/${team.id}/players/${session.player_id}`}
                            >
                                Open player profile
                            </Link>
                        )}
                        {manageable && (
                            <div className="flex flex-wrap gap-2">
                                {session.status === "complete" && (
                                    <PinSession session={session} />
                                )}
                                <DeleteSession
                                    id={session.id}
                                    teamId={team.id}
                                />
                            </div>
                        )}
                    </section>
                    <SessionNote key={session.note} session={session} />
                    {session.status === "complete" && manageable && (
                        <ShareReport session={session} />
                    )}
                    {session.status === "complete" && (
                        <ReportSummary path={path} session={session} />
                    )}
                </aside>
            </div>
        </div>
    )
}
