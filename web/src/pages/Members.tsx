import { type Member, type Role, rank, role } from "@schemas/team"
import { useMutation, useQuery } from "@tanstack/react-query"
import { CopyIcon, LinkIcon, Trash2Icon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ErrorState, Loading } from "@/components/layout/States"
import { ROLE_LABELS, RoleBadge } from "@/components/teams/RoleBadge"
import { useTeam } from "@/components/teams/TeamLayout"
import {
    AlertDialog,
    AlertDialogClose,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogPopup,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { toastManager } from "@/components/ui/toast"
import { useUser } from "@/hooks/use-user"
import { api } from "@/lib/api"
import { formatAge } from "@/lib/presentation"
import { queryClient } from "@/lib/query"

const assignable = (actor: Role) =>
    role.options.filter((option) => rank(option) < rank(actor))

const failure = (title: string) => () =>
    toastManager.add({ title, type: "error" })

function RoleSelect({
    actor,
    value,
    onChange,
}: {
    actor: Role
    value: Role
    onChange: (value: Role) => void
}) {
    return (
        <Select
            items={assignable(actor).map((option) => ({
                value: option,
                label: ROLE_LABELS[option],
            }))}
            onValueChange={(next) => next && onChange(next)}
            value={value}
        >
            <SelectTrigger className="w-36" size="sm">
                <SelectValue />
            </SelectTrigger>
            <SelectPopup>
                {assignable(actor).map((option) => (
                    <SelectItem key={option} value={option}>
                        {ROLE_LABELS[option]}
                    </SelectItem>
                ))}
            </SelectPopup>
        </Select>
    )
}

export function Members() {
    const team = useTeam()
    const { data, isPending, refetch } = useQuery({
        queryKey: ["members", team.id],
        queryFn: () => api.members(team.id),
    })

    if (isPending) {
        return <Loading />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    return (
        <div className="flex max-w-3xl flex-col gap-10">
            <div className="flex flex-col gap-1">
                <h1 className="font-heading font-semibold text-3xl tracking-tight">
                    Members
                </h1>
                <p className="text-muted-foreground text-sm">
                    Staff who can run sessions and read reports for this team.
                </p>
            </div>
            <section className="flex flex-col gap-4">
                <ul className="flex flex-col overflow-hidden rounded-xl border">
                    {data.members.map((member) => (
                        <MemberRow key={member.id} member={member} />
                    ))}
                </ul>
            </section>
            {team.role !== "screensharer" && <Invitations />}
            <Settings />
            {team.role === "owner" && data.members.length > 1 && (
                <TransferOwnership members={data.members} />
            )}
        </div>
    )
}

function MemberRow({ member }: { member: Member }) {
    const team = useTeam()
    const { data: user } = useUser()
    const navigate = useNavigate()
    const self = member.id === user?.id
    const manageable = rank(team.role) > rank(member.role)
    const refresh = () =>
        queryClient.invalidateQueries({ queryKey: ["members", team.id] })
    const change = useMutation({
        mutationFn: (next: Role) => api.changeRole(team.id, member.id, next),
        onSuccess: refresh,
        onError: failure("Could not change the role"),
    })
    const remove = useMutation({
        mutationFn: () => api.removeMember(team.id, member.id),
        onSuccess: () => {
            if (self) {
                queryClient.invalidateQueries({ queryKey: ["teams"] })
                navigate("/teams")
            } else {
                refresh()
            }
        },
        onError: failure("Could not remove the member"),
    })

    return (
        <li className="flex items-center gap-3 border-b px-4 py-3 last:border-0">
            <Avatar className="size-8">
                {member.avatar && (
                    <AvatarImage
                        alt=""
                        src={`https://cdn.discordapp.com/avatars/${member.id}/${member.avatar}.png?size=64`}
                    />
                )}
                <AvatarFallback>{member.name[0]}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium text-sm">
                    {member.name}
                    {self && (
                        <span className="text-muted-foreground"> (you)</span>
                    )}
                </span>
                <span className="text-muted-foreground text-xs">
                    Joined {formatAge(member.joined_at)}
                </span>
            </div>
            {manageable ? (
                <RoleSelect
                    actor={team.role}
                    onChange={(next) => change.mutate(next)}
                    value={member.role}
                />
            ) : (
                <RoleBadge role={member.role} />
            )}
            {(manageable || (self && member.role !== "owner")) && (
                <AlertDialog>
                    <AlertDialogTrigger
                        render={
                            <Button
                                aria-label={self ? "Leave team" : "Remove"}
                                size="icon-sm"
                                variant="ghost"
                            />
                        }
                    >
                        <Trash2Icon />
                    </AlertDialogTrigger>
                    <AlertDialogPopup>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                {self
                                    ? `Leave ${team.name}?`
                                    : `Remove ${member.name}?`}
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                                {self
                                    ? "You lose access to its sessions until you are invited again."
                                    : "They lose access to the team's sessions. Sessions they created stay."}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogClose
                                render={<Button variant="ghost" />}
                            >
                                Cancel
                            </AlertDialogClose>
                            <Button
                                loading={remove.isPending}
                                onClick={() => remove.mutate()}
                                variant="destructive"
                            >
                                {self ? "Leave team" : "Remove member"}
                            </Button>
                        </AlertDialogFooter>
                    </AlertDialogPopup>
                </AlertDialog>
            )}
        </li>
    )
}

function Invitations() {
    const team = useTeam()
    const [invitedRole, setInvitedRole] = useState<Role>("screensharer")
    const { data } = useQuery({
        queryKey: ["team-invitations", team.id],
        queryFn: () => api.teamInvitations(team.id),
    })
    const refresh = () =>
        queryClient.invalidateQueries({
            queryKey: ["team-invitations", team.id],
        })
    const create = useMutation({
        mutationFn: () => api.createTeamInvitation(team.id, invitedRole),
        onSuccess: refresh,
        onError: failure("Could not create the link"),
    })
    const revoke = useMutation({
        mutationFn: (code: string) => api.revokeTeamInvitation(team.id, code),
        onSuccess: refresh,
        onError: failure("Could not revoke the link"),
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        create.mutate()
    }

    const copy = async (link: string) => {
        await navigator.clipboard.writeText(link)
        toastManager.add({ title: "Link copied", type: "success" })
    }

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <h2 className="font-heading font-semibold text-xl tracking-tight">
                    Invitation links
                </h2>
                <p className="text-muted-foreground text-sm">
                    Anyone with a link can join with its role until it is
                    revoked or expires after 7 days.
                </p>
            </div>
            <form className="flex gap-2" onSubmit={submit}>
                <RoleSelect
                    actor={team.role}
                    onChange={setInvitedRole}
                    value={invitedRole}
                />
                <Button loading={create.isPending} size="sm" type="submit">
                    <LinkIcon />
                    Create link
                </Button>
            </form>
            {data && data.invitations.length > 0 && (
                <ul className="flex flex-col overflow-hidden rounded-xl border">
                    {data.invitations.map((invitation) => {
                        const link = `${location.origin}/join/${invitation.code}`

                        return (
                            <li
                                className="flex items-center gap-2 border-b px-4 py-3 last:border-0"
                                key={invitation.code}
                            >
                                <Input
                                    aria-label="Invitation link"
                                    className="flex-1 font-mono"
                                    onFocus={(event) => event.target.select()}
                                    readOnly
                                    size="sm"
                                    value={link}
                                />
                                <RoleBadge role={invitation.role} />
                                <Button
                                    aria-label="Copy"
                                    onClick={() => copy(link)}
                                    size="icon-sm"
                                    variant="ghost"
                                >
                                    <CopyIcon />
                                </Button>
                                <Button
                                    aria-label="Revoke"
                                    onClick={() =>
                                        revoke.mutate(invitation.code)
                                    }
                                    size="icon-sm"
                                    variant="ghost"
                                >
                                    <Trash2Icon />
                                </Button>
                            </li>
                        )
                    })}
                </ul>
            )}
        </section>
    )
}

function Settings() {
    const team = useTeam()
    const navigate = useNavigate()
    const [name, setName] = useState(team.name)
    const rename = useMutation({
        mutationFn: () => api.renameTeam(team.id, name.trim()),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["team", team.id] })
            toastManager.add({ title: "Team renamed", type: "success" })
        },
        onError: failure("Could not rename the team"),
    })
    const remove = useMutation({
        mutationFn: () => api.deleteTeam(team.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["teams"] })
            navigate("/teams")
        },
        onError: failure("Could not delete the team"),
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        rename.mutate()
    }

    if (team.role === "screensharer") {
        return null
    }

    return (
        <section className="flex flex-col gap-4">
            <h2 className="font-heading font-semibold text-xl tracking-tight">
                Settings
            </h2>
            <form className="flex max-w-md gap-2" onSubmit={submit}>
                <Input
                    aria-label="Team name"
                    maxLength={48}
                    onChange={(event) => setName(event.target.value)}
                    required
                    value={name}
                />
                <Button
                    loading={rename.isPending}
                    type="submit"
                    variant="outline"
                >
                    Rename
                </Button>
            </form>
            {team.role === "owner" && (
                <AlertDialog>
                    <AlertDialogTrigger
                        render={
                            <Button
                                className="self-start"
                                variant="destructive-outline"
                            />
                        }
                    >
                        <Trash2Icon />
                        Delete team
                    </AlertDialogTrigger>
                    <AlertDialogPopup>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                Delete {team.name}?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                                All sessions, reports, members and invitation
                                links of this team are removed permanently.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogClose
                                render={<Button variant="ghost" />}
                            >
                                Cancel
                            </AlertDialogClose>
                            <Button
                                loading={remove.isPending}
                                onClick={() => remove.mutate()}
                                variant="destructive"
                            >
                                Delete team
                            </Button>
                        </AlertDialogFooter>
                    </AlertDialogPopup>
                </AlertDialog>
            )}
        </section>
    )
}

function TransferOwnership({ members }: { members: Member[] }) {
    const team = useTeam()
    const candidates = members.filter((member) => member.role !== "owner")
    const [userId, setUserId] = useState(candidates[0].id)
    const transfer = useMutation({
        mutationFn: () => api.transferOwnership(team.id, userId),
        onSuccess: () =>
            Promise.all(
                [["team", team.id], ["members", team.id], ["teams"]].map(
                    (queryKey) => queryClient.invalidateQueries({ queryKey })
                )
            ),
        onError: failure("Could not transfer ownership"),
    })
    const recipient = candidates.find((member) => member.id === userId)

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <h2 className="font-heading font-semibold text-xl tracking-tight">
                    Transfer ownership
                </h2>
                <p className="text-muted-foreground text-sm">
                    The new owner gets full control of the team. You become an
                    admin.
                </p>
            </div>
            <div className="flex max-w-md gap-2">
                <Select
                    items={candidates.map((member) => ({
                        value: member.id,
                        label: member.name,
                    }))}
                    onValueChange={(next) => next && setUserId(next)}
                    value={userId}
                >
                    <SelectTrigger className="flex-1">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                        {candidates.map((member) => (
                            <SelectItem key={member.id} value={member.id}>
                                {member.name}
                            </SelectItem>
                        ))}
                    </SelectPopup>
                </Select>
                <AlertDialog>
                    <AlertDialogTrigger
                        render={<Button variant="destructive-outline" />}
                    >
                        Transfer
                    </AlertDialogTrigger>
                    <AlertDialogPopup>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                Make {recipient?.name} the owner?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                                You become an admin and cannot undo this
                                yourself. Only the new owner can give ownership
                                back.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogClose
                                render={<Button variant="ghost" />}
                            >
                                Cancel
                            </AlertDialogClose>
                            <Button
                                loading={transfer.isPending}
                                onClick={() => transfer.mutate()}
                                variant="destructive"
                            >
                                Transfer ownership
                            </Button>
                        </AlertDialogFooter>
                    </AlertDialogPopup>
                </AlertDialog>
            </div>
        </section>
    )
}
