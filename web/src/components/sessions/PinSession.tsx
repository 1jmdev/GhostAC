import { PLANS } from "@schemas/plan"
import type { Session } from "@schemas/session"
import { useMutation } from "@tanstack/react-query"
import { PinIcon, PinOffIcon } from "lucide-react"
import { useTeam } from "@/components/teams/TeamLayout"
import { Button } from "@/components/ui/button"
import { toastManager } from "@/components/ui/toast"
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip"
import { api } from "@/lib/api"
import { queryClient } from "@/lib/query"

export function PinSession({ session }: { session: Session }) {
    const { plan } = useTeam()
    const pin = useMutation({
        mutationFn: () =>
            api.pinSession(session.team_id, session.id, !session.retained),
        onSuccess: (data) =>
            queryClient.setQueryData(
                ["session", session.team_id, session.id],
                data
            ),
        onError: () =>
            toastManager.add({
                title: "Could not change pinning",
                type: "error",
            }),
    })

    return (
        <Tooltip>
            <TooltipTrigger
                render={
                    <Button
                        disabled={!PLANS[plan].pinning}
                        loading={pin.isPending}
                        onClick={() => pin.mutate()}
                        size="sm"
                        variant="outline"
                    />
                }
            >
                {session.retained ? <PinOffIcon /> : <PinIcon />}
                {session.retained ? "Unpin" : "Pin as evidence"}
            </TooltipTrigger>
            <TooltipPopup>
                {PLANS[plan].pinning
                    ? "Pinned sessions are never deleted by retention."
                    : "Pinning is part of Pro."}
            </TooltipPopup>
        </Tooltip>
    )
}
