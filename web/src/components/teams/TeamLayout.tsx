import type { Team } from "@schemas/team"
import { useQuery } from "@tanstack/react-query"
import {
    ChevronsUpDownIcon,
    CreditCardIcon,
    LayoutListIcon,
    PlusIcon,
    ShieldUserIcon,
    UsersIcon,
} from "lucide-react"
import {
    Link,
    NavLink,
    Outlet,
    useOutletContext,
    useParams,
} from "react-router-dom"
import { ErrorState, Loading } from "@/components/layout/States"
import { UserMenu } from "@/components/layout/UserMenu"
import { RoleBadge } from "@/components/teams/RoleBadge"
import {
    Menu,
    MenuGroup,
    MenuGroupLabel,
    MenuLinkItem,
    MenuPopup,
    MenuSeparator,
    MenuTrigger,
} from "@/components/ui/menu"
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarTrigger,
} from "@/components/ui/sidebar"
import { api, hasStatus } from "@/lib/api"
import { NotFound } from "@/pages/NotFound"

export const useTeam = () => useOutletContext<Team>()

const NAVIGATION = [
    { to: "", label: "Sessions", icon: LayoutListIcon },
    { to: "players", label: "Players", icon: ShieldUserIcon },
    { to: "members", label: "Members", icon: UsersIcon },
    { to: "billing", label: "Billing", icon: CreditCardIcon },
]

export function TeamLayout() {
    const { teamId = "" } = useParams()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["team", teamId],
        queryFn: () => api.team(teamId),
    })
    const { data: teams } = useQuery({
        queryKey: ["teams"],
        queryFn: api.teams,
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
        <SidebarProvider>
            <Sidebar>
                <SidebarHeader className="gap-3 p-3">
                    <Link
                        className="flex items-center gap-2 px-1 font-semibold text-sidebar-accent-foreground"
                        to="/"
                    >
                        <img alt="" className="size-6" src="/favicon.svg" />
                        Ghost Anticheat
                    </Link>
                    <Menu>
                        <MenuTrigger
                            render={
                                <SidebarMenuButton
                                    className="border bg-background"
                                    size="lg"
                                />
                            }
                        >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary font-semibold text-primary-foreground">
                                {team.name[0]?.toUpperCase()}
                            </span>
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate font-medium text-sidebar-accent-foreground">
                                    {team.name}
                                </span>
                                <span className="text-muted-foreground text-xs capitalize">
                                    {team.plan} plan
                                </span>
                            </span>
                            <ChevronsUpDownIcon className="text-muted-foreground" />
                        </MenuTrigger>
                        <MenuPopup align="start" className="w-60">
                            <MenuGroup>
                                <MenuGroupLabel>Teams</MenuGroupLabel>
                                {teams?.teams.map((entry) => (
                                    <MenuLinkItem
                                        key={entry.id}
                                        render={
                                            <Link to={`/teams/${entry.id}`} />
                                        }
                                    >
                                        <span className="flex-1 truncate">
                                            {entry.name}
                                        </span>
                                        <RoleBadge role={entry.role} />
                                    </MenuLinkItem>
                                ))}
                            </MenuGroup>
                            <MenuSeparator />
                            <MenuLinkItem render={<Link to="/teams" />}>
                                <PlusIcon />
                                Manage teams
                            </MenuLinkItem>
                        </MenuPopup>
                    </Menu>
                </SidebarHeader>
                <SidebarContent>
                    <SidebarGroup>
                        <SidebarMenu>
                            {NAVIGATION.map(({ to, label, icon: Icon }) => (
                                <SidebarMenuItem key={label}>
                                    <NavLink
                                        end={to === ""}
                                        to={`/teams/${team.id}/${to}`}
                                    >
                                        {({ isActive }) => (
                                            <SidebarMenuButton
                                                isActive={isActive}
                                                render={<span />}
                                            >
                                                <Icon />
                                                <span>{label}</span>
                                            </SidebarMenuButton>
                                        )}
                                    </NavLink>
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroup>
                </SidebarContent>
                <SidebarFooter className="p-3">
                    <UserMenu />
                </SidebarFooter>
            </Sidebar>
            <SidebarInset>
                <header className="flex h-12 items-center gap-2 border-b px-4 md:hidden">
                    <SidebarTrigger />
                    <span className="truncate font-medium">{team.name}</span>
                </header>
                <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 sm:px-8 sm:py-8">
                    <Outlet context={team} />
                </div>
            </SidebarInset>
        </SidebarProvider>
    )
}
