import { Link, Outlet } from "react-router-dom"
import { UserMenu } from "@/components/layout/UserMenu"

export function Layout() {
    return (
        <div className="flex min-h-svh flex-col">
            <header className="border-b">
                <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
                    <Link
                        className="flex items-center gap-2.5 font-semibold"
                        to="/"
                    >
                        <img alt="" className="size-7" src="/favicon.svg" />
                        Ghost Anticheat
                    </Link>
                    <UserMenu />
                </div>
            </header>
            <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-8">
                <Outlet />
            </main>
        </div>
    )
}
