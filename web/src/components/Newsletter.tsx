import { CheckIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function Newsletter() {
    return (
        <section className="bg-coral px-5 py-20 lg:px-8">
            <div className="mx-auto flex max-w-7xl flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <Badge className="bg-cream text-ink">
                        <CheckIcon />
                        Thursday delivery
                    </Badge>
                    <h2 className="mt-5 max-w-3xl font-display text-5xl tracking-[-0.05em] sm:text-6xl">
                        The good plans, before the group chat asks.
                    </h2>
                </div>
                <form
                    className="flex w-full max-w-md gap-2"
                    onSubmit={(event) => event.preventDefault()}
                >
                    <Input
                        aria-label="Email address"
                        className="border-0 bg-cream"
                        placeholder="Email address"
                        size="lg"
                        type="email"
                    />
                    <Button className="bg-ink text-cream" size="lg">
                        Subscribe
                    </Button>
                </form>
            </div>
        </section>
    )
}
