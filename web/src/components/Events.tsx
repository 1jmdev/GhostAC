import { ArrowRightIcon, CalendarDaysIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

const events = [
    {
        day: "12",
        month: "SEP",
        title: "Clay after dark",
        place: "Moss Studio",
        color: "bg-sun",
    },
    {
        day: "18",
        month: "SEP",
        title: "Rooftop radio",
        place: "Hotel Flora",
        color: "bg-coral",
    },
    {
        day: "24",
        month: "SEP",
        title: "Draw the city",
        place: "North Steps",
        color: "bg-sky",
    },
]

export function Events() {
    return (
        <section className="bg-ink py-24 text-cream" id="happening">
            <div className="mx-auto max-w-7xl px-5 lg:px-8">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="text-cream/55 text-sm">
                            This month in Prague
                        </p>
                        <h2 className="mt-3 font-display text-5xl tracking-[-0.05em] sm:text-7xl">
                            Plans worth leaving
                            <br />
                            the house for.
                        </h2>
                    </div>
                    <Button
                        className="w-fit border-cream/25 bg-transparent text-cream hover:bg-cream/10"
                        variant="outline"
                    >
                        View calendar
                        <CalendarDaysIcon />
                    </Button>
                </div>

                <div className="mt-16 border-cream/20 border-t">
                    {events.map((event) => (
                        <a
                            className="group grid items-center gap-5 border-cream/20 border-b py-7 sm:grid-cols-[100px_1fr_auto]"
                            href="#about"
                            key={event.title}
                        >
                            <div>
                                <strong className="font-display text-4xl">
                                    {event.day}
                                </strong>
                                <span className="ml-2 text-cream/45 text-xs">
                                    {event.month}
                                </span>
                            </div>
                            <div className="flex items-center gap-4">
                                <span
                                    className={`size-4 rounded-full ${event.color}`}
                                />
                                <div>
                                    <h3 className="font-display text-2xl">
                                        {event.title}
                                    </h3>
                                    <p className="mt-1 text-cream/45 text-sm">
                                        {event.place}
                                    </p>
                                </div>
                            </div>
                            <ArrowRightIcon className="hidden size-5 transition-transform group-hover:translate-x-1 sm:block" />
                        </a>
                    ))}
                </div>
            </div>
        </section>
    )
}
