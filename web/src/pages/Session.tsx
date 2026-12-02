import { useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon } from "lucide-react"
import { Link, useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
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

    return (
        <div className="flex flex-1 flex-col gap-6">
            <Link
                className="flex items-center gap-1.5 self-start text-muted-foreground text-sm hover:text-foreground"
                to={`/teams/${team.id}`}
            >
                <ArrowLeftIcon className="size-4" />
                Sessions
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex min-w-0 items-center gap-3">
                        <h1 className="truncate font-heading font-semibold text-2xl tracking-tight">
                            {session.player ?? "Unnamed player"}
                        </h1>
                        <SessionBadge session={session} />
                    </div>
                    <p className="text-muted-foreground text-sm">
                        Created {formatTime(session.created_at)} by{" "}
                        {session.created_by_name}
                        {session.player_id && (
                            <>
                                {" · "}
                                <Link
                                    className="underline underline-offset-4 hover:text-foreground"
                                    to={`/teams/${team.id}/players/${session.player_id}`}
                                >
                                    Player profile
                                </Link>
                            </>
                        )}
                    </p>
                </div>
                {manageable && (
                    <div className="flex gap-2">
                        {session.status === "complete" && (
                            <PinSession session={session} />
                        )}
                        <DeleteSession id={session.id} teamId={team.id} />
                    </div>
                )}
            </div>
            {session.status === "waiting" && <ShareLink code={session.code} />}
            {session.status === "running" && (
                <div className="flex flex-col">
                    <Loading />
                    <p className="text-center text-muted-foreground text-sm">
                        The player is being scanned. The report opens here when
                        it arrives.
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
            <SessionNote key={session.note} session={session} />
            {session.status === "complete" && manageable && (
                <ShareReport session={session} />
            )}
            {session.status === "complete" && (
                <ReportView
                    path={`teams/${team.id}/sessions/${session.id}/report`}
                    session={session}
                />
            )}
        </div>
    )
}
