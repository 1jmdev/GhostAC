import { type PlayerStatus, playerStatus } from "@schemas/player"
import { useMutation, useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon, TriangleAlertIcon } from "lucide-react"
import { Link, useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { PlayerStatusBadge } from "@/components/players/PlayerStatusBadge"
import { UpgradeNotice } from "@/components/players/UpgradeNotice"
import { SessionTable } from "@/components/sessions/SessionTable"
import { useTeam } from "@/components/teams/TeamLayout"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { toastManager } from "@/components/ui/toast"
import { api, hasStatus } from "@/lib/api"
import {
    countOf,
    formatAge,
    formatTime,
    PLAYER_STATUSES,
} from "@/lib/presentation"
import { queryClient } from "@/lib/query"
import { NotFound } from "@/pages/NotFound"

const STATUS_ITEMS = playerStatus.options.map((value) => ({
    value,
    label: PLAYER_STATUSES[value].label,
}))

export function PlayerProfile() {
    const { id = "" } = useParams()
    const team = useTeam()
    const profile = useQuery({
        queryKey: ["player", team.id, id],
        queryFn: () => api.player(team.id, id),
    })
    const sessions = useQuery({
        queryKey: ["sessions", team.id, { player: id }],
        queryFn: () => api.sessions(team.id, 0, { player: id }),
    })
    const change = useMutation({
        mutationFn: (status: PlayerStatus) =>
            api.setPlayerStatus(team.id, id, status),
        onSuccess: () =>
            queryClient.invalidateQueries({ queryKey: ["player", team.id] }),
        onError: () =>
            toastManager.add({
                title: "Could not change the status",
                type: "error",
            }),
    })

    if (hasStatus(profile.error, 402)) {
        return (
            <UpgradeNotice
                description="Player profiles and alt linking are part of Pro."
                teamId={team.id}
                title="Upgrade to see this player"
            />
        )
    }

    if (hasStatus(profile.error, 400) || hasStatus(profile.error, 404)) {
        return <NotFound />
    }

    if (profile.isPending) {
        return <Loading />
    }

    if (!profile.data) {
        return <ErrorState onRetry={profile.refetch} />
    }

    const { player, linked } = profile.data
    const banned = linked.filter(({ status }) => status === "banned")

    return (
        <div className="flex flex-1 flex-col gap-6">
            <Link
                className="flex items-center gap-1.5 self-start text-muted-foreground text-sm hover:text-foreground"
                to={`/teams/${team.id}/players`}
            >
                <ArrowLeftIcon className="size-4" />
                Players
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                    <img
                        alt=""
                        className="size-14 rounded-lg"
                        src={`https://mc-heads.net/avatar/${player.minecraft_uuid}/56`}
                    />
                    <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex items-center gap-3">
                            <h1 className="truncate font-heading font-semibold text-2xl tracking-tight">
                                {player.name}
                            </h1>
                            <PlayerStatusBadge status={player.status} />
                        </div>
                        <p className="font-mono text-muted-foreground text-xs">
                            {player.minecraft_uuid}
                        </p>
                        <p className="text-muted-foreground text-sm">
                            First scanned {formatTime(player.first_seen_at)},
                            last {formatAge(player.last_seen_at)}
                        </p>
                    </div>
                </div>
                <Select
                    items={STATUS_ITEMS}
                    onValueChange={(next) => next && change.mutate(next)}
                    value={player.status}
                >
                    <SelectTrigger aria-label="Player status" className="w-40">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                        {STATUS_ITEMS.map(({ value, label }) => (
                            <SelectItem key={value} value={value}>
                                {label}
                            </SelectItem>
                        ))}
                    </SelectPopup>
                </Select>
            </div>
            {banned.length > 0 && (
                <Alert variant="error">
                    <TriangleAlertIcon />
                    <AlertTitle>
                        Shares a computer with a banned player
                    </AlertTitle>
                    <AlertDescription>
                        {banned.map(({ name }) => name).join(", ")}
                    </AlertDescription>
                </Alert>
            )}
            <section className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                    <h2 className="font-heading font-semibold text-xl tracking-tight">
                        Linked accounts
                    </h2>
                    <p className="text-muted-foreground text-sm">
                        Other Minecraft accounts saved on a computer this player
                        was scanned on.
                    </p>
                </div>
                {linked.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="ps-4">
                                        Account
                                    </TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="max-sm:hidden">
                                        Shared computers
                                    </TableHead>
                                    <TableHead className="pe-4 text-right max-sm:hidden">
                                        Last seen
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {linked.map((account) => (
                                    <TableRow
                                        className="relative"
                                        key={account.minecraft_uuid}
                                    >
                                        <TableCell className="max-w-40 truncate ps-4 font-medium">
                                            {account.player_id ? (
                                                <Link
                                                    className="after:absolute after:inset-0"
                                                    to={`/teams/${team.id}/players/${account.player_id}`}
                                                >
                                                    {account.name}
                                                </Link>
                                            ) : (
                                                account.name
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            {account.status ? (
                                                <PlayerStatusBadge
                                                    status={account.status}
                                                />
                                            ) : (
                                                <span className="text-muted-foreground text-sm">
                                                    Never scanned
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground max-sm:hidden">
                                            {account.shared_devices}
                                        </TableCell>
                                        <TableCell className="pe-4 text-right text-muted-foreground max-sm:hidden">
                                            {formatAge(account.last_seen_at)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                ) : (
                    <Message
                        description="No other accounts were found on this player's computers."
                        title="No linked accounts"
                    />
                )}
            </section>
            <section className="flex flex-col gap-3">
                <h2 className="font-heading font-semibold text-xl tracking-tight">
                    {countOf(player.sessions, "session")}
                </h2>
                {sessions.data && sessions.data.sessions.length > 0 && (
                    <SessionTable sessions={sessions.data.sessions} />
                )}
            </section>
        </div>
    )
}
