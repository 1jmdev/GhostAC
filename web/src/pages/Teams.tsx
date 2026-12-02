import { useMutation, useQuery } from "@tanstack/react-query"
import { ChevronRightIcon, PlusIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { Link, Navigate, useNavigate } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { RoleBadge } from "@/components/teams/RoleBadge"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { toastManager } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { PENDING_JOIN_KEY } from "@/pages/Join"

export function Teams() {
    const { data, isPending, refetch } = useQuery({
        queryKey: ["teams"],
        queryFn: api.teams,
    })
    const pendingJoin = sessionStorage.getItem(PENDING_JOIN_KEY)

    if (pendingJoin) {
        sessionStorage.removeItem(PENDING_JOIN_KEY)

        return <Navigate replace to={`/join/${pendingJoin}`} />
    }

    if (isPending) {
        return <Loading />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
                <h1 className="font-heading font-semibold text-2xl tracking-tight">
                    Teams
                </h1>
                <CreateTeam />
            </div>
            {data.teams.length > 0 ? (
                <ul className="flex flex-col overflow-hidden rounded-xl border">
                    {data.teams.map((team) => (
                        <li className="border-b last:border-0" key={team.id}>
                            <Link
                                className="flex items-center gap-3 px-4 py-4 transition-colors hover:bg-accent"
                                to={`/teams/${team.id}`}
                            >
                                <span className="flex-1 truncate font-medium">
                                    {team.name}
                                </span>
                                <RoleBadge role={team.role} />
                                <ChevronRightIcon className="size-4 text-muted-foreground" />
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <Message
                    description="Create a team for your server, or ask its owner or an admin for an invitation link."
                    title="You are not in a team yet"
                />
            )}
        </div>
    )
}

function CreateTeam() {
    const [name, setName] = useState("")
    const navigate = useNavigate()
    const create = useMutation({
        mutationFn: () => api.createTeam(name.trim()),
        onSuccess: ({ team }) => navigate(`/teams/${team.id}`),
        onError: () =>
            toastManager.add({
                title: "Could not create the team",
                type: "error",
            }),
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        create.mutate()
    }

    return (
        <Dialog>
            <DialogTrigger render={<Button />}>
                <PlusIcon />
                New team
            </DialogTrigger>
            <DialogPopup className="max-w-sm">
                <form className="contents" onSubmit={submit}>
                    <DialogHeader>
                        <DialogTitle>New team</DialogTitle>
                        <DialogDescription>
                            A team shares sessions between the staff of one
                            server. You become its owner.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogPanel className="flex flex-col gap-2">
                        <label className="font-medium text-sm" htmlFor="team">
                            Server name
                        </label>
                        <Input
                            autoComplete="off"
                            id="team"
                            maxLength={48}
                            onChange={(event) => setName(event.target.value)}
                            required
                            value={name}
                        />
                    </DialogPanel>
                    <DialogFooter>
                        <Button loading={create.isPending} type="submit">
                            Create team
                        </Button>
                    </DialogFooter>
                </form>
            </DialogPopup>
        </Dialog>
    )
}
