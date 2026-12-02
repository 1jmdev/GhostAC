import type { BillingInterval } from "@schemas/plan"
import { ArrowRightIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { IntervalToggle, PlanCards } from "@/components/billing/PlanCards"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useUser } from "@/hooks/use-user"
import { LOGIN_URL } from "@/lib/api"

const STEPS = [
    {
        title: "Create a session",
        text: "Log in with Discord and create a session for the player. You get a short code and a link.",
    },
    {
        title: "The player runs the scan",
        text: "The player opens the link, reads what is collected, agrees and runs a single file. Nothing is installed.",
    },
    {
        title: "Read the report",
        text: "Findings appear in your dashboard, grouped by severity with the evidence behind each one.",
    },
]

const MODULES = [
    [
        "Process memory",
        "Signature scan of the running game and injected modules",
    ],
    [
        "Launch arguments",
        "Java agents, class path changes and injected options",
    ],
    ["Processes", "Macro software, autoclickers and known cheat names"],
    ["Mods", "Every major launcher, verified against Modrinth"],
    ["Executable files", "Strings, imports, packers and signatures"],
    ["Execution traces", "Prefetch, journal, BAM, recycle bin and history"],
    ["Network", "DNS cache and hosts entries for cheat domains"],
    ["Bypass attempts", "Cleared logs, disabled services, blocked tools"],
]

const PREVIEW = [
    ["bg-destructive", "Injected module in javaw.exe", "Memory"],
    ["bg-warning", "Unverified mod: freecam-1.4.jar", "Mods"],
    ["bg-warning", "USN journal deleted recently", "Bypass"],
    ["bg-info", "Autoclicker executed 2 days ago", "Traces"],
]

export function Home() {
    const { data: user } = useUser()
    const [code, setCode] = useState("")
    const [interval, setInterval] = useState<BillingInterval>("year")
    const navigate = useNavigate()

    const openCode = (event: FormEvent) => {
        event.preventDefault()
        navigate(`/s/${code.trim()}`)
    }

    return (
        <div className="flex flex-col gap-24 py-8 sm:py-16">
            <section className="grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
                <div className="flex flex-col gap-6">
                    <p className="font-mono text-muted-foreground text-xs uppercase tracking-widest">
                        Minecraft screenshare tool
                    </p>
                    <h1 className="text-balance font-heading font-semibold text-4xl tracking-tight sm:text-5xl">
                        One link. One scan. A report you can trust.
                    </h1>
                    <p className="max-w-md text-balance text-lg text-muted-foreground">
                        Send the player a link, let them run the scanner, and
                        read clear findings in your browser. Free and open
                        source, with paid plans for teams that need history.
                    </p>
                    <div className="flex flex-wrap gap-3">
                        {user ? (
                            <Button render={<Link to="/teams" />} size="lg">
                                Open dashboard
                                <ArrowRightIcon />
                            </Button>
                        ) : (
                            <Button render={<a href={LOGIN_URL} />} size="lg">
                                Log in with Discord
                            </Button>
                        )}
                        <Button
                            render={<Link to="/faq" />}
                            size="lg"
                            variant="outline"
                        >
                            I was asked to scan
                        </Button>
                    </div>
                </div>
                <div className="rounded-2xl border bg-card p-2 shadow-black/20 shadow-xl">
                    <div className="flex items-center justify-between rounded-xl bg-muted px-4 py-3">
                        <div className="flex flex-col">
                            <span className="font-medium text-sm">
                                Steve_42
                            </span>
                            <span className="font-mono text-muted-foreground text-xs">
                                DESKTOP-7Q2 · 1m 48s
                            </span>
                        </div>
                        <span className="rounded-full bg-destructive/15 px-2.5 py-1 font-medium text-destructive-foreground text-xs">
                            Detected
                        </span>
                    </div>
                    <ul className="flex flex-col">
                        {PREVIEW.map(([color, title, module]) => (
                            <li
                                className="flex items-center gap-3 border-b px-4 py-3 text-sm last:border-0"
                                key={title}
                            >
                                <span
                                    className={`size-2 rounded-full ${color}`}
                                />
                                <span className="flex-1 truncate">{title}</span>
                                <span className="font-mono text-muted-foreground text-xs">
                                    {module}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            <section className="flex flex-col items-start justify-between gap-6 rounded-2xl border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
                <div className="flex flex-col gap-1">
                    <h2 className="font-medium text-lg">
                        Were you given a code?
                    </h2>
                    <p className="text-muted-foreground text-sm">
                        Enter it to see who asked and download the scanner.
                    </p>
                </div>
                <form
                    className="flex w-full gap-2 sm:w-auto"
                    onSubmit={openCode}
                >
                    <Input
                        aria-label="Code"
                        autoComplete="off"
                        className="font-mono sm:w-40"
                        maxLength={8}
                        onChange={(event) =>
                            setCode(event.target.value.toUpperCase())
                        }
                        placeholder="K7M2Q9XD"
                        required
                        value={code}
                    />
                    <Button type="submit">Continue</Button>
                </form>
            </section>

            <section className="flex flex-col gap-10">
                <h2 className="font-heading font-semibold text-2xl tracking-tight">
                    How it works
                </h2>
                <ol className="grid gap-8 sm:grid-cols-3">
                    {STEPS.map(({ title, text }, index) => (
                        <li
                            className="flex flex-col gap-3 border-t pt-5"
                            key={title}
                        >
                            <span className="font-mono text-muted-foreground text-xs">
                                0{index + 1}
                            </span>
                            <h3 className="font-medium">{title}</h3>
                            <p className="text-muted-foreground text-sm">
                                {text}
                            </p>
                        </li>
                    ))}
                </ol>
            </section>

            <section className="flex flex-col gap-10">
                <div className="flex flex-col gap-2">
                    <h2 className="font-heading font-semibold text-2xl tracking-tight">
                        What the scanner checks
                    </h2>
                    <p className="text-muted-foreground">
                        Eight inspection modules cover the game, the system and
                        the traces cheats leave behind.
                    </p>
                </div>
                <div className="grid overflow-hidden rounded-2xl border sm:grid-cols-2 lg:grid-cols-4">
                    {MODULES.map(([title, text]) => (
                        <div
                            className="-mb-px -mr-px flex flex-col gap-1.5 border-r border-b p-5"
                            key={title}
                        >
                            <h3 className="font-medium text-sm">{title}</h3>
                            <p className="text-muted-foreground text-sm">
                                {text}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="flex flex-col gap-10">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="flex flex-col gap-2">
                        <h2 className="font-heading font-semibold text-2xl tracking-tight">
                            Pricing
                        </h2>
                        <p className="text-muted-foreground">
                            Detection is the same on every plan. Paid plans add
                            history, evidence and alt detection.
                        </p>
                    </div>
                    <IntervalToggle onChange={setInterval} value={interval} />
                </div>
                <PlanCards
                    action={() => (
                        <Button
                            render={
                                <Link
                                    reloadDocument={!user}
                                    to={user ? "/teams" : LOGIN_URL}
                                />
                            }
                            variant="outline"
                        >
                            Get started
                        </Button>
                    )}
                    interval={interval}
                />
            </section>

            <section className="grid gap-6 border-t pt-12 sm:grid-cols-[1fr_2fr]">
                <h2 className="font-heading font-semibold text-2xl tracking-tight">
                    Private by design
                </h2>
                <div className="flex flex-col gap-4 text-muted-foreground">
                    <p>
                        The scanner asks before it does anything. User names and
                        access tokens are removed before the report leaves the
                        computer, only the server's staff team can read it, and
                        it is deleted when the team's retention period ends.
                    </p>
                    <Link
                        className="inline-flex items-center gap-1.5 text-foreground text-sm underline-offset-4 hover:underline"
                        to="/privacy"
                    >
                        Read the privacy policy
                        <ArrowRightIcon className="size-4" />
                    </Link>
                </div>
            </section>
        </div>
    )
}
