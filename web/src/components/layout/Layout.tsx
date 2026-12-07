import { Link, NavLink, Outlet } from "react-router-dom"
import { UserMenu } from "@/components/layout/UserMenu"

const LINKS = [
    { to: "/faq", label: "FAQ" },
    { to: "/privacy", label: "Privacy" },
    { to: "/terms", label: "Terms" },
]

export function Layout() {
    return (
        <div className="flex min-h-svh flex-col">
            <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
                    <Link
                        className="flex items-center gap-2.5 font-semibold"
                        to="/"
                    >
                        <img alt="" className="size-7" src="/favicon.svg" />
                        Ghost Anticheat
                    </Link>
                    <nav className="flex items-center gap-1 text-sm">
                        <NavLink
                            className="hidden rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground sm:block"
                            to="/faq"
                        >
                            FAQ
                        </NavLink>
                        <UserMenu />
                    </nav>
                </div>
            </header>
            <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8">
                <Outlet />
            </main>
            <footer className="border-t">
                <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-muted-foreground text-sm sm:flex-row sm:items-center sm:justify-between">
                    <p>
                        Free and open source. Reports are deleted after 7 days.
                    </p>
                    <nav className="flex gap-5">
                        {LINKS.map(({ to, label }) => (
                            <Link
                                className="transition-colors hover:text-foreground"
                                key={to}
                                to={to}
                            >
                                {label}
                            </Link>
                        ))}
                        <a
                            className="transition-colors hover:text-foreground"
                            href="https://github.com/1jmdev/GhostAC"
                        >
                            Source
                        </a>
                    </nav>
                </div>
            </footer>
        </div>
    )
}
