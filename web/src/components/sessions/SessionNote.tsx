import type { Session } from "@schemas/session"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { toastManager } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { queryClient } from "@/lib/query"

export function SessionNote({ session }: { session: Session }) {
    const [note, setNote] = useState(session.note ?? "")
    const save = useMutation({
        mutationFn: () => api.saveNote(session.team_id, session.id, note),
        onSuccess: (data) => {
            queryClient.setQueryData(
                ["session", session.team_id, session.id],
                data
            )
            toastManager.add({ title: "Note saved", type: "success" })
        },
        onError: () =>
            toastManager.add({
                title: "Could not save the note",
                type: "error",
            }),
    })

    const submit = (event: FormEvent) => {
        event.preventDefault()
        save.mutate()
    }

    return (
        <form
            className="flex flex-col gap-3 rounded-xl border bg-card p-5"
            onSubmit={submit}
        >
            <div className="flex flex-col gap-1">
                <label className="font-semibold" htmlFor="note">
                    Staff note
                </label>
                <p className="text-muted-foreground text-sm">
                    Record the decision, for example banned, cleared or under
                    appeal. Visible to the team only, never on a public link.
                </p>
            </div>
            <Textarea
                id="note"
                maxLength={2000}
                onChange={(event) => setNote(event.target.value)}
                placeholder="No note yet"
                value={note}
            />
            <Button
                className="self-end"
                disabled={note.trim() === (session.note ?? "")}
                loading={save.isPending}
                type="submit"
                variant="outline"
            >
                Save note
            </Button>
        </form>
    )
}
