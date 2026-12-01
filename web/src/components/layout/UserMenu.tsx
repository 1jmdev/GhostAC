import { useMutation } from "@tanstack/react-query"
import { LogOutIcon } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu"
import { toastManager } from "@/components/ui/toast"
import { useUser } from "@/hooks/use-user"
import { api } from "@/lib/api"
import { queryClient } from "@/lib/query"

export function UserMenu() {
    const { data: user } = useUser()
    const navigate = useNavigate()
    const logout = useMutation({
        mutationFn: api.logout,
        onSuccess: () => {
            navigate("/")
            queryClient.clear()
            queryClient.setQueryData(["user"], null)
        },
        onError: () =>
            toastManager.add({ title: "Could not log out", type: "error" }),
    })

    if (!user) {
        return null
    }

    return (
        <Menu>
            <MenuTrigger render={<Button variant="ghost" />}>
                <Avatar className="size-6">
                    {user.avatar && (
                        <AvatarImage
                            alt=""
                            src={`https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64`}
                        />
                    )}
                    <AvatarFallback>{user.name[0]}</AvatarFallback>
                </Avatar>
                <span className="max-w-32 truncate">{user.name}</span>
            </MenuTrigger>
            <MenuPopup align="end">
                <MenuItem onClick={() => logout.mutate()}>
                    <LogOutIcon />
                    Log out
                </MenuItem>
            </MenuPopup>
        </Menu>
    )
}
