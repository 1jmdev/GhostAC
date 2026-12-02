import type { SharedSession } from "@schemas/session"
import { useQuery } from "@tanstack/react-query"
import { TriangleAlertIcon } from "lucide-react"
import { ErrorState, Loading } from "@/components/layout/States"
import { DetectionOverview } from "@/components/report/DetectionOverview"
import { FindingList } from "@/components/report/FindingList"
import { ReportSummary } from "@/components/report/ReportSummary"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { api } from "@/lib/api"

export function ReportView({
    session,
    path,
}: {
    session: SharedSession
    path: string
}) {
    const {
        data: report,
        isPending,
        refetch,
    } = useQuery({
        queryKey: ["report", path],
        queryFn: () => api.report(path),
        staleTime: Number.POSITIVE_INFINITY,
    })

    if (isPending) {
        return <Loading />
    }

    if (!report) {
        return <ErrorState onRetry={refetch} />
    }

    return (
        <>
            {session.verdict === "incomplete" && (
                <Alert variant="warning">
                    <TriangleAlertIcon />
                    <AlertTitle>The inspection was incomplete</AlertTitle>
                    <AlertDescription>
                        Nothing serious was found, but some checks could not
                        run. Do not treat this as a clean result.
                    </AlertDescription>
                </Alert>
            )}
            <ReportSummary report={report} session={session} />
            <DetectionOverview findings={report.findings} />
            <FindingList findings={report.findings} modules={report.modules} />
        </>
    )
}
