import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate, useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { ROLE_LABELS } from "@/components/teams/RoleBadge"
import { Button } from "@/components/ui/button"
import { toastManager } from "@/components/ui/toast"
import { useUser } from "@/hooks/use-user"
import { api, hasStatus, LOGIN_URL } from "@/lib/api"
import { queryClient } from "@/lib/query"

export const PENDING_JOIN_KEY = "pending-join"

export function Join() {
    const { code = "" } = useParams()
    const navigate = useNavigate()
    const { data: user, isPending: userPending } = useUser()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["join", code],
        queryFn: () => api.joinPreview(code),
        enabled: Boolean(user),
    })
    const join = useMutation({
        mutationFn: () => api.join(code),
        onSuccess: ({ team_id }) => {
            queryClient.invalidateQueries({ queryKey: ["teams"] })
            navigate(`/teams/${team_id}`)
        },
        onError: (error) =>
            toastManager.add({
                title: hasStatus(error, 402)
                    ? "The team is full on its current plan"
                    : "Could not join the team",
                type: "error",
            }),
    })

    if (userPending) {
        return <Loading />
    }

    if (!user) {
        return (
            <Message
                description="Log in with Discord to accept this team invitation."
                title="You were invited to a team"
            >
                <Button
                    onClick={() =>
                        sessionStorage.setItem(PENDING_JOIN_KEY, code)
                    }
                    render={<a href={LOGIN_URL} />}
                >
                    Log in with Discord
                </Button>
            </Message>
        )
    }

    if (isPending) {
        return <Loading />
    }

    if (hasStatus(error, 400) || hasStatus(error, 404)) {
        return (
            <Message
                description="It may be mistyped, revoked or expired. Ask the team for a new link."
                title="This invitation is not valid"
            />
        )
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const { invitation } = data

    return (
        <Message
            description={`You will join as ${ROLE_LABELS[invitation.role].toLowerCase()} and see every session of this team.`}
            title={`Join ${invitation.team}`}
        >
            <Button loading={join.isPending} onClick={() => join.mutate()}>
                Join team
            </Button>
        </Message>
    )
}
