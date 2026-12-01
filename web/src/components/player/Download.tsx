import type { Platform } from "@schemas/code"
import { CopyIcon, DownloadIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"

const PLATFORMS: Platform[] = ["windows", "linux"]

const LABELS: Record<Platform, string> = { windows: "Windows", linux: "Linux" }

export function Download({
    available,
    code,
}: {
    available: Record<Platform, boolean>
    code: string
}) {
    const command = `curl -fsSL ${location.origin}/api/download/${code} | sh`
    const steps: Record<Platform, string[]> = {
        windows: [
            "Download the scanner.",
            "Open it and allow administrator access.",
            "Confirm the scan and wait until it finishes.",
        ],
        linux: [
            "Open a terminal and paste the command.",
            "Enter your password to allow administrator access.",
            "Confirm the scan and wait until it finishes.",
        ],
    }

    return (
        <Tabs
            className="gap-6"
            defaultValue={
                navigator.userAgent.includes("Linux") ? "linux" : "windows"
            }
        >
            <TabsList className="w-full">
                {PLATFORMS.map((platform) => (
                    <TabsTab key={platform} value={platform}>
                        {LABELS[platform]}
                    </TabsTab>
                ))}
            </TabsList>
            {PLATFORMS.map((platform) => (
                <TabsPanel
                    className="flex flex-col gap-6"
                    key={platform}
                    value={platform}
                >
                    <ol className="flex list-inside list-decimal flex-col gap-2 text-sm marker:text-muted-foreground">
                        {steps[platform].map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>
                    {available.linux && platform === "linux" && (
                        <pre className="overflow-x-auto rounded-lg bg-muted px-4 py-3 text-xs leading-5">
                            {command}
                        </pre>
                    )}
                    {available[platform] && platform === "linux" ? (
                        <Button
                            onClick={() =>
                                navigator.clipboard.writeText(command)
                            }
                            size="xl"
                        >
                            <CopyIcon />
                            Copy command
                        </Button>
                    ) : available[platform] ? (
                        <Button
                            render={
                                <a
                                    download
                                    href={`/api/download/${code}/${platform}`}
                                />
                            }
                            size="xl"
                        >
                            <DownloadIcon />
                            Download for {LABELS[platform]}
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
                </TabsPanel>
            ))}
        </Tabs>
    )
}
