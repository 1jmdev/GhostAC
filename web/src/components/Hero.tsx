import {
    ArrowUpRightIcon,
    Clock3Icon,
    MapPinIcon,
    UsersIcon,
} from "lucide-react"
import { JoinDialog } from "@/components/JoinDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const weekendPlans = [
    {
        time: "10:30",
        title: "Neighborhood table",
        place: "Café Letka",
        color: "bg-sun",
    },
    {
        time: "15:00",
        title: "Open studio walk",
        place: "Holešovice",
        color: "bg-sky",
    },
    {
        time: "20:30",
        title: "Courtyard listening",
        place: "Vinohrady",
        color: "bg-coral",
    },
]

export function Hero() {
    return (
        <section
            className="flex min-h-svh items-center overflow-hidden px-5 pb-16 pt-28 lg:px-8"
            id="top"
        >
            <div className="mx-auto grid w-full max-w-7xl items-center gap-16 lg:grid-cols-[0.92fr_1.08fr]">
                <div className="max-w-2xl">
                    <Badge className="bg-sun text-ink" size="lg">
                        <MapPinIcon />
                        Around your corner
                    </Badge>
                    <h1 className="mt-7 font-display text-[clamp(4.5rem,8vw,8rem)] font-semibold leading-[0.8] tracking-[-0.075em]">
                        Go out.
                        <br />
                        <span className="text-brand">Feel local.</span>
                    </h1>
                    <p className="mt-8 max-w-lg text-lg leading-8 text-muted-foreground">
                        Small gatherings, curious workshops, and very good
                        nights—picked by people who live where you do.
                    </p>
                    <div className="mt-9 flex flex-wrap gap-3">
                        <JoinDialog />
                        <Button
                            className="bg-surface"
                            render={<a href="#happening" />}
                            size="lg"
                            variant="outline"
                        >
                            See what’s on
                        </Button>
                    </div>
                </div>

                <div className="relative mx-auto w-full max-w-2xl">
                    <div className="absolute -inset-5 -rotate-2 rounded-[2.25rem] bg-lilac" />
                    <div className="relative overflow-hidden rounded-[1.75rem] border-2 border-ink bg-surface shadow-[12px_12px_0_var(--ink)]">
                        <div className="flex items-start justify-between border-ink border-b-2 bg-brand p-6 text-brand-foreground sm:p-8">
                            <div>
                                <p className="font-medium text-sm text-white/70">
                                    Your Saturday
                                </p>
                                <h2 className="mt-2 font-display text-4xl tracking-[-0.04em] sm:text-5xl">
                                    Three good reasons
                                    <br />
                                    to leave home.
                                </h2>
                            </div>
                            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sun font-display text-2xl text-ink">
                                14
                            </span>
                        </div>

                        <div className="divide-y-2 divide-ink">
                            {weekendPlans.map((plan) => (
                                <div
                                    className="group grid grid-cols-[72px_1fr_auto] items-center gap-4 p-5 sm:grid-cols-[90px_1fr_auto] sm:p-7"
                                    key={plan.title}
                                >
                                    <div>
                                        <p className="font-mono font-semibold text-sm">
                                            {plan.time}
                                        </p>
                                        <Clock3Icon className="mt-2 size-4 text-muted-foreground" />
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <span
                                            className={`hidden size-10 rounded-full border-2 border-ink sm:block ${plan.color}`}
                                        />
                                        <div>
                                            <h3 className="font-display text-xl sm:text-2xl">
                                                {plan.title}
                                            </h3>
                                            <p className="mt-1 text-muted-foreground text-sm">
                                                {plan.place}
                                            </p>
                                        </div>
                                    </div>
                                    <ArrowUpRightIcon className="size-5 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center justify-between border-ink border-t-2 bg-sun px-6 py-4 text-sm sm:px-8">
                            <span className="flex items-center gap-2 font-medium">
                                <UsersIcon className="size-4" />
                                18 locals are joining
                            </span>
                            <span className="hidden text-ink/60 sm:inline">
                                Prague 7
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
