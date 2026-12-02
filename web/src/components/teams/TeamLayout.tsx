import type { Team } from "@schemas/team"
import { useQuery } from "@tanstack/react-query"
import {
    Link,
    NavLink,
    Outlet,
    useOutletContext,
    useParams,
} from "react-router-dom"
import { ErrorState, Loading } from "@/components/layout/States"
import { RoleBadge } from "@/components/teams/RoleBadge"
import { api, hasStatus } from "@/lib/api"
import { NotFound } from "@/pages/NotFound"

export const useTeam = () => useOutletContext<Team>()

export function TeamLayout() {
    const { teamId = "" } = useParams()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["team", teamId],
        queryFn: () => api.team(teamId),
    })

    if (isPending) {
        return <Loading />
    }

    if (hasStatus(error, 400) || hasStatus(error, 404)) {
        return <NotFound />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const { team } = data

    return (
        <div className="flex flex-1 flex-col gap-8">
            <div className="flex flex-col gap-4 border-b">
                <div className="flex items-center gap-3">
                    <Link
                        className="text-muted-foreground text-sm hover:text-foreground"
                        to="/teams"
                    >
                        Teams
                    </Link>
                    <span className="text-muted-foreground text-sm">/</span>
                    <span className="truncate font-medium">{team.name}</span>
                    <RoleBadge role={team.role} />
                </div>
                <nav className="-mb-px flex gap-5 text-sm">
                    {[
                        { to: "", label: "Sessions" },
                        { to: "players", label: "Players" },
                        { to: "members", label: "Members" },
                        { to: "billing", label: "Billing" },
                    ].map(({ to, label }) => (
                        <NavLink
                            className="border-transparent border-b-2 pb-2.5 text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
                            end
                            key={label}
                            to={`/teams/${team.id}/${to}`}
                        >
                            {label}
                        </NavLink>
                    ))}
                </nav>
            </div>
            <Outlet context={team} />
        </div>
    )
}
