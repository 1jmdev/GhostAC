import { useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon } from "lucide-react"
import { Link, useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { ReportView } from "@/components/report/ReportView"
import { DeleteSession } from "@/components/sessions/DeleteSession"
import { SessionBadge } from "@/components/sessions/SessionBadge"
import { ShareLink } from "@/components/sessions/ShareLink"
import { api, hasStatus } from "@/lib/api"
import { formatTime, isActive } from "@/lib/presentation"
import { NotFound } from "@/pages/NotFound"

export function Session() {
    const { id = "" } = useParams()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["session", id],
        queryFn: () => api.session(id),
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

    return (
        <div className="flex flex-1 flex-col gap-6">
            <Link
                className="flex items-center gap-1.5 self-start text-muted-foreground text-sm hover:text-foreground"
                to="/sessions"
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
                        Created {formatTime(session.created_at)}
                    </p>
                </div>
                <DeleteSession id={session.id} />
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
            {session.status === "complete" && <ReportView session={session} />}
        </div>
    )
}
