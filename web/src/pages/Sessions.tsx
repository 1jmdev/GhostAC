import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query"
import { pickBy } from "es-toolkit"
import { useDeferredValue, useState } from "react"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { CreateSession } from "@/components/sessions/CreateSession"
import { SessionFilterBar } from "@/components/sessions/SessionFilterBar"
import { SessionTable } from "@/components/sessions/SessionTable"
import { useTeam } from "@/components/teams/TeamLayout"
import { Button } from "@/components/ui/button"
import { api, PAGE_SIZE, type SessionFilters } from "@/lib/api"

export function Sessions() {
    const team = useTeam()
    const [filters, setFilters] = useState<SessionFilters>({})
    const applied = pickBy(useDeferredValue(filters), (value) =>
        Boolean(value?.trim())
    )
    const filtered = Object.keys(applied).length > 0
    const { data, isPending, refetch, ...query } = useInfiniteQuery({
        queryKey: ["sessions", team.id, applied],
        queryFn: ({ pageParam }) => api.sessions(team.id, pageParam, applied),
        initialPageParam: 0,
        getNextPageParam: ({ sessions }, pages) =>
            sessions.length === PAGE_SIZE
                ? pages.length * PAGE_SIZE
                : undefined,
        refetchInterval: 5000,
        placeholderData: keepPreviousData,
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
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h1 className="font-heading font-semibold text-3xl tracking-tight">
                        Sessions
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        Every scan requested by your team, newest first.
                    </p>
                </div>
                <CreateSession teamId={team.id} />
            </div>
            <SessionFilterBar
                filters={filters}
                onChange={setFilters}
                teamId={team.id}
            />
            {sessions.length > 0 ? (
                <SessionTable sessions={sessions} />
            ) : filtered ? (
                <Message
                    description="Try another name, result or requester."
                    title="No matching sessions"
                />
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
