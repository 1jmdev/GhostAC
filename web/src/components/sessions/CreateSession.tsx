import { useMutation } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { useNavigate } from "react-router-dom"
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
import { api, hasStatus } from "@/lib/api"
import { queryClient } from "@/lib/query"

export function CreateSession({ teamId }: { teamId: string }) {
    const [player, setPlayer] = useState("")
    const navigate = useNavigate()
    const create = useMutation({
        mutationFn: () => api.createSession(teamId, player.trim() || undefined),
        onSuccess: ({ session }) => {
            queryClient.invalidateQueries({ queryKey: ["sessions", teamId] })
            navigate(`/teams/${teamId}/sessions/${session.id}`)
        },
        onError: (error) =>
            toastManager.add(
                hasStatus(error, 402)
                    ? {
                          title: "Monthly scan limit reached",
                          description: "Upgrade the team plan in Billing.",
                          type: "error",
                      }
                    : { title: "Could not create the session", type: "error" }
            ),
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        create.mutate()
    }

    return (
        <Dialog>
            <DialogTrigger render={<Button />}>
                <PlusIcon />
                New session
            </DialogTrigger>
            <DialogPopup className="max-w-sm">
                <form className="contents" onSubmit={submit}>
                    <DialogHeader>
                        <DialogTitle>New session</DialogTitle>
                        <DialogDescription>
                            The link works once and expires after 30 minutes.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogPanel className="flex flex-col gap-2">
                        <label className="font-medium text-sm" htmlFor="player">
                            Player name (optional)
                        </label>
                        <Input
                            autoComplete="off"
                            id="player"
                            maxLength={32}
                            onChange={(event) => setPlayer(event.target.value)}
                            value={player}
                        />
                    </DialogPanel>
                    <DialogFooter>
                        <Button loading={create.isPending} type="submit">
                            Create session
                        </Button>
                    </DialogFooter>
                </form>
            </DialogPopup>
        </Dialog>
    )
}
