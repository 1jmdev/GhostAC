import { useQuery } from "@tanstack/react-query"
import { useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { ReportView } from "@/components/report/ReportView"
import { SessionBadge } from "@/components/sessions/SessionBadge"
import { api, hasStatus } from "@/lib/api"
import { formatTime } from "@/lib/presentation"

export function SharedReport() {
    const { token = "" } = useParams()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["shared", token],
        queryFn: () => api.shared(token),
    })

    if (isPending) {
        return <Loading />
    }

    if (hasStatus(error, 400) || hasStatus(error, 404)) {
        return (
            <Message
                description="The link is wrong, sharing was stopped, or the report was deleted after 7 days."
                title="This report is not available"
            />
        )
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const { session } = data

    return (
        <div className="flex flex-1 flex-col gap-6">
            <div className="flex min-w-0 flex-col gap-1">
                <p className="font-mono text-muted-foreground text-xs uppercase tracking-widest">
                    Shared report
                </p>
                <div className="flex min-w-0 items-center gap-3">
                    <h1 className="truncate font-heading font-semibold text-2xl tracking-tight">
                        {session.player ?? "Unnamed player"}
                    </h1>
                    <SessionBadge session={session} />
                </div>
                <p className="text-muted-foreground text-sm">
                    Requested by {session.created_by_name},{" "}
                    {formatTime(session.created_at)}
                </p>
            </div>
            <ReportView path={`shared/${token}/report`} session={session} />
        </div>
    )
}
