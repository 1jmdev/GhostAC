import { Navigate, Outlet } from "react-router-dom"
import { ErrorState, Loading } from "@/components/layout/States"
import { useUser } from "@/hooks/use-user"

export function RequireUser() {
    const { data: user, isPending, refetch } = useUser()

    if (isPending) {
        return <Loading />
    }

    if (user === undefined) {
        return <ErrorState onRetry={refetch} />
    }

    return user ? <Outlet /> : <Navigate replace to="/" />
}
