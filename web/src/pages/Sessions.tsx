import { useInfiniteQuery } from "@tanstack/react-query"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { CreateSession } from "@/components/sessions/CreateSession"
import { SessionTable } from "@/components/sessions/SessionTable"
import { useTeam } from "@/components/teams/TeamLayout"
import { Button } from "@/components/ui/button"
import { api, PAGE_SIZE } from "@/lib/api"

export function Sessions() {
    const team = useTeam()
    const { data, isPending, refetch, ...query } = useInfiniteQuery({
        queryKey: ["sessions", team.id],
        queryFn: ({ pageParam }) => api.sessions(team.id, pageParam),
        initialPageParam: 0,
        getNextPageParam: ({ sessions }, pages) =>
            sessions.length === PAGE_SIZE
                ? pages.length * PAGE_SIZE
                : undefined,
        refetchInterval: 5000,
    })

    if (isPending) {
        return <Loading />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const sessions = data.pages.flatMap((page) => page.sessions)

    return (
        <div className="flex flex-1 flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
                <h1 className="font-heading font-semibold text-2xl tracking-tight">
                    Sessions
                </h1>
                <CreateSession teamId={team.id} />
            </div>
            {sessions.length > 0 ? (
                <SessionTable sessions={sessions} />
            ) : (
                <Message
                    description="Create a session and send its link to the player. Everyone in the team sees it."
                    title="No sessions yet"
                />
            )}
            {query.hasNextPage && (
                <Button
                    className="self-center"
                    loading={query.isFetchingNextPage}
                    onClick={() => query.fetchNextPage()}
                    variant="outline"
                >
                    Show more
                </Button>
            )}
        </div>
    )
}
