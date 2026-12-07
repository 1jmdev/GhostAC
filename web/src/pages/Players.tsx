import { PLANS } from "@schemas/plan"
import { type PlayerStatus, playerStatus } from "@schemas/player"
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query"
import { pickBy } from "es-toolkit"
import { SearchIcon } from "lucide-react"
import { useDeferredValue, useState } from "react"
import { Link } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { PlayerStatusBadge } from "@/components/players/PlayerStatusBadge"
import { UpgradeNotice } from "@/components/players/UpgradeNotice"
import { FilterSelect } from "@/components/report/FilterSelect"
import { useTeam } from "@/components/teams/TeamLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { api, PAGE_SIZE, type PlayerFilters } from "@/lib/api"
import { formatAge, PLAYER_STATUSES } from "@/lib/presentation"

export function Players() {
    const team = useTeam()

    if (!PLANS[team.plan].players) {
        return (
            <UpgradeNotice
                description="Pro teams get a profile for every scanned player, with session history and alt accounts found on the same computer."
                teamId={team.id}
                title="Player profiles are part of Pro"
            />
        )
    }

    return <PlayerDirectory />
}

function PlayerDirectory() {
    const team = useTeam()
    const [filters, setFilters] = useState<PlayerFilters>({})
    const applied = pickBy(useDeferredValue(filters), (value) =>
        Boolean(value?.trim())
    )
    const { data, isPending, refetch, ...query } = useInfiniteQuery({
        queryKey: ["players", team.id, applied],
        queryFn: ({ pageParam }) => api.players(team.id, pageParam, applied),
        initialPageParam: 0,
        getNextPageParam: ({ players }, pages) =>
            players.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined,
        placeholderData: keepPreviousData,
    })

    if (isPending) {
        return <Loading />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const players = data.pages.flatMap((page) => page.players)

    return (
        <div className="flex flex-1 flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h1 className="font-heading font-semibold text-3xl tracking-tight">
                    Players
                </h1>
                <p className="text-muted-foreground text-sm">
                    Everyone your team has scanned, with their status and
                    history.
                </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                    <SearchIcon className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 z-10 size-4 text-muted-foreground" />
                    <Input
                        aria-label="Search players"
                        className="*:data-[slot=input]:ps-9"
                        maxLength={36}
                        onChange={(event) =>
                            setFilters({
                                ...filters,
                                search: event.target.value,
                            })
                        }
                        placeholder="Search by name or UUID"
                        type="search"
                        value={filters.search ?? ""}
                    />
                </div>
                <FilterSelect<PlayerStatus>
                    label="Any status"
                    onChange={(status) =>
                        setFilters({ ...filters, status: status ?? undefined })
                    }
                    options={playerStatus.options.map((value) => ({
                        value,
                        label: PLAYER_STATUSES[value].label,
                    }))}
                    value={playerStatus.safeParse(filters.status).data ?? null}
                />
            </div>
            {players.length > 0 ? (
                <div className="overflow-hidden rounded-xl border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="ps-4">Player</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="max-sm:hidden">
                                    Sessions
                                </TableHead>
                                <TableHead className="pe-4 text-right max-sm:hidden">
                                    Last scanned
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {players.map((player) => (
                                <TableRow className="relative" key={player.id}>
                                    <TableCell className="max-w-40 truncate ps-4 font-medium">
                                        <Link
                                            className="after:absolute after:inset-0"
                                            to={`/teams/${team.id}/players/${player.id}`}
                                        >
                                            {player.name}
                                        </Link>
                                    </TableCell>
                                    <TableCell>
                                        <PlayerStatusBadge
                                            status={player.status}
                                        />
                                    </TableCell>
                                    <TableCell className="text-muted-foreground max-sm:hidden">
                                        {player.sessions}
                                    </TableCell>
                                    <TableCell className="pe-4 text-right text-muted-foreground max-sm:hidden">
                                        {formatAge(player.last_seen_at)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            ) : (
                <Message
                    description="Players appear here after their first completed scan, identified by their Minecraft account."
                    title="No players yet"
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
