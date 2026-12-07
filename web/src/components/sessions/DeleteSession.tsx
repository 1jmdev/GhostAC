import { useMutation } from "@tanstack/react-query"
import { Trash2Icon } from "lucide-react"
import { useNavigate } from "react-router-dom"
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
import { Button } from "@/components/ui/button"
import { toastManager } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { queryClient } from "@/lib/query"

export function DeleteSession({ teamId, id }: { teamId: string; id: string }) {
    const navigate = useNavigate()
    const remove = useMutation({
        mutationFn: () => api.deleteSession(teamId, id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["sessions", teamId] })
            navigate(`/teams/${teamId}`)
        },
        onError: () =>
            toastManager.add({
                title: "Could not delete the session",
                type: "error",
            }),
    })

    return (
        <AlertDialog>
            <AlertDialogTrigger
                render={<Button size="sm" variant="destructive-outline" />}
            >
                <Trash2Icon />
                Delete
            </AlertDialogTrigger>
            <AlertDialogPopup>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete this session?</AlertDialogTitle>
                    <AlertDialogDescription>
                        The session and its report are removed permanently.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogClose render={<Button variant="ghost" />}>
                        Cancel
                    </AlertDialogClose>
                    <Button
                        loading={remove.isPending}
                        onClick={() => remove.mutate()}
                        variant="destructive"
                    >
                        Delete session
                    </Button>
                </AlertDialogFooter>
            </AlertDialogPopup>
        </AlertDialog>
    )
}
