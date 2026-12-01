import { CopyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toastManager } from "@/components/ui/toast"

export function ShareLink({ code }: { code: string }) {
    const link = `${location.origin}/s/${code}`

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link)
            toastManager.add({ title: "Link copied", type: "success" })
        } catch {
            toastManager.add({
                title: "Could not copy the link",
                type: "error",
            })
        }
    }

    return (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
            <div className="flex flex-col gap-1">
                <h2 className="font-semibold">Send this link to the player</h2>
                <p className="text-muted-foreground text-sm">
                    It works once and expires 30 minutes after it was created.
                </p>
            </div>
            <div className="flex gap-2">
                <Input
                    aria-label="Session link"
                    className="font-mono"
                    onFocus={(event) => event.target.select()}
                    readOnly
                    value={link}
                />
                <Button onClick={copy}>
                    <CopyIcon />
                    Copy
                </Button>
            </div>
        </section>
    )
}
