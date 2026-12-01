import { useQuery } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"
import { Link, useParams } from "react-router-dom"
import { ErrorState, Loading, Message } from "@/components/layout/States"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { api, hasStatus } from "@/lib/api"

const STEPS = [
    "Download the scanner.",
    "Open it and allow administrator access.",
    "Confirm the scan and wait until it finishes.",
]

const COLLECTED = [
    "Running processes, Minecraft memory and launch arguments",
    "Mods, executable files and traces of recently used programs",
    "Network activity related to known cheats",
    "Computer name, Windows version and start time",
]

export function Player() {
    const { code = "" } = useParams()
    const { data, error, isPending, refetch } = useQuery({
        queryKey: ["invitation", code],
        queryFn: () => api.invitation(code),
        // The code stops resolving once the scan starts, so the page must stay as loaded.
        staleTime: Number.POSITIVE_INFINITY,
    })

    if (isPending) {
        return <Loading />
    }

    if (hasStatus(error, 400) || hasStatus(error, 404)) {
        return (
            <Message
                description="It may be mistyped, expired or already used. Ask staff for a new link."
                title="This code is not valid"
            >
                <Button render={<Link to="/" />} variant="outline">
                    Enter another code
                </Button>
            </Message>
        )
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const { invitation } = data

    return (
        <div className="mx-auto flex w-full max-w-md flex-col gap-8 py-8">
            <div className="flex flex-col gap-2">
                <h1 className="font-heading font-semibold text-2xl tracking-tight">
                    {invitation.player
                        ? `${invitation.player}, you were asked for a scan`
                        : "You were asked for a scan"}
                </h1>
                <p className="text-muted-foreground">
                    Requested by {invitation.requested_by}. Only run it if you
                    know and trust this person.
                </p>
            </div>
            <ol className="flex list-inside list-decimal flex-col gap-2 text-sm marker:text-muted-foreground">
                {STEPS.map((step) => (
                    <li key={step}>{step}</li>
                ))}
            </ol>
            {invitation.available ? (
                <Button
                    render={<a download href={`/api/download/${code}`} />}
                    size="xl"
                >
                    <DownloadIcon />
                    Download for Windows
                </Button>
            ) : (
                <Alert variant="warning">
                    <AlertTitle>
                        The scanner is not available right now
                    </AlertTitle>
                    <AlertDescription>
                        Let staff know and try again later.
                    </AlertDescription>
                </Alert>
            )}
            <p className="text-center text-muted-foreground text-sm">
                Your code is{" "}
                <span className="font-mono text-foreground">
                    {code.toUpperCase()}
                </span>
            </p>
            <section className="flex flex-col gap-3 border-t pt-6 text-sm">
                <h2 className="font-medium">What is collected</h2>
                <ul className="flex list-inside list-disc flex-col gap-1.5 text-muted-foreground">
                    {COLLECTED.map((item) => (
                        <li key={item}>{item}</li>
                    ))}
                </ul>
                <p className="text-muted-foreground">
                    The report is visible only to {invitation.requested_by} and
                    is deleted about 7 days after the link was created.
                </p>
            </section>
        </div>
    )
}
