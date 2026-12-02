import type { Session } from "@schemas/session"
import { useMutation } from "@tanstack/react-query"
import { CopyIcon, Share2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toastManager } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { queryClient } from "@/lib/query"

export function ShareReport({ session }: { session: Session }) {
    const update = useMutation({
        mutationFn: (shared: boolean) =>
            shared
                ? api.shareSession(session.team_id, session.id)
                : api.unshareSession(session.team_id, session.id),
        onSuccess: (data) =>
            queryClient.setQueryData(
                ["session", session.team_id, session.id],
                data
            ),
        onError: () =>
            toastManager.add({
                title: "Could not change sharing",
                type: "error",
            }),
    })
    const link = `${location.origin}/r/${session.share_token}`

    const copy = async () => {
        await navigator.clipboard.writeText(link)
        toastManager.add({ title: "Link copied", type: "success" })
    }

    return (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                    <h2 className="font-semibold">Public link</h2>
                    <p className="text-muted-foreground text-sm">
                        {session.share_token
                            ? "Anyone with this link can read the report without logging in."
                            : "Share the report with people outside the team, for example in an appeal."}
                    </p>
                </div>
                <Button
                    loading={update.isPending}
                    onClick={() => update.mutate(!session.share_token)}
                    variant={session.share_token ? "outline" : "default"}
                >
                    {session.share_token ? (
                        "Stop sharing"
                    ) : (
                        <>
                            <Share2Icon />
                            Create link
                        </>
                    )}
                </Button>
            </div>
            {session.share_token && (
                <div className="flex gap-2">
                    <Input
                        aria-label="Public report link"
                        className="font-mono"
                        onFocus={(event) => event.target.select()}
                        readOnly
                        value={link}
                    />
                    <Button onClick={copy} variant="outline">
                        <CopyIcon />
                        Copy
                    </Button>
                </div>
            )}
        </section>
    )
}
