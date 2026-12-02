import { PLANS, type ShareLifetime } from "@schemas/plan"
import type { Session } from "@schemas/session"
import { useMutation } from "@tanstack/react-query"
import { CopyIcon, Share2Icon } from "lucide-react"
import { useState } from "react"
import { useTeam } from "@/components/teams/TeamLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { toastManager } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { formatTime } from "@/lib/presentation"
import { queryClient } from "@/lib/query"

const LIFETIMES: { value: ShareLifetime; label: string }[] = [
    { value: "hour", label: "1 hour" },
    { value: "day", label: "24 hours" },
    { value: "week", label: "7 days" },
    { value: "permanent", label: "Permanent" },
]

export function ShareReport({ session }: { session: Session }) {
    const { plan } = useTeam()
    const allowed = PLANS[plan].shareLifetimes
    const [lifetime, setLifetime] = useState<ShareLifetime>(allowed[0])
    const update = useMutation({
        mutationFn: (shared: boolean) =>
            shared
                ? api.shareSession(session.team_id, session.id, lifetime)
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
                            ? `Anyone with this link can read the report without logging in ${session.share_expires_at ? `until ${formatTime(session.share_expires_at)}` : "until sharing is stopped"}.`
                            : "Share the report with people outside the team, for example in an appeal."}
                    </p>
                </div>
                <div className="flex gap-2">
                    {!session.share_token && (
                        <Select
                            items={LIFETIMES}
                            onValueChange={(next) => next && setLifetime(next)}
                            value={lifetime}
                        >
                            <SelectTrigger
                                aria-label="Link lifetime"
                                className="w-32"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectPopup>
                                {LIFETIMES.map(({ value, label }) => (
                                    <SelectItem
                                        disabled={!allowed.includes(value)}
                                        key={value}
                                        value={value}
                                    >
                                        {label}
                                        {!allowed.includes(value) && " (Pro)"}
                                    </SelectItem>
                                ))}
                            </SelectPopup>
                        </Select>
                    )}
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
