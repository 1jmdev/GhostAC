import { Music2Icon, PaletteIcon, UsersIcon } from "lucide-react"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"

export function About() {
    return (
        <section className="py-24 lg:py-32" id="about">
            <div className="mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-[0.8fr_1.2fr] lg:px-8">
                <div>
                    <p className="text-brand text-sm">
                        Less scrolling. More showing up.
                    </p>
                    <h2 className="mt-4 font-display text-5xl tracking-[-0.05em] sm:text-6xl">
                        A city feels better when it feels like yours.
                    </h2>
                </div>

                <Tabs defaultValue="discover">
                    <TabsList className="bg-lilac/55">
                        <TabsTab value="discover">Discover</TabsTab>
                        <TabsTab value="gather">Gather</TabsTab>
                        <TabsTab value="belong">Belong</TabsTab>
                    </TabsList>

                    <TabsPanel
                        className="mt-5 rounded-3xl bg-lilac p-8 sm:p-12"
                        value="discover"
                    >
                        <PaletteIcon className="size-7 text-brand" />
                        <h3 className="mt-20 font-display text-4xl">
                            Follow your curiosity.
                        </h3>
                        <p className="mt-4 max-w-md text-muted-foreground leading-7">
                            Choose a mood, a neighborhood, or a free evening.
                            Pollen finds plans with personality.
                        </p>
                    </TabsPanel>

                    <TabsPanel
                        className="mt-5 rounded-3xl bg-sun p-8 sm:p-12"
                        value="gather"
                    >
                        <UsersIcon className="size-7" />
                        <h3 className="mt-20 font-display text-4xl">
                            Make a small thing happen.
                        </h3>
                        <p className="mt-4 max-w-md text-ink/65 leading-7">
                            Host a walk, a listening night, or a table for six.
                            We’ll help the right people find it.
                        </p>
                    </TabsPanel>

                    <TabsPanel
                        className="mt-5 rounded-3xl bg-sky p-8 sm:p-12"
                        value="belong"
                    >
                        <Music2Icon className="size-7" />
                        <h3 className="mt-20 font-display text-4xl">
                            Become a regular.
                        </h3>
                        <p className="mt-4 max-w-md text-ink/65 leading-7">
                            Save the places and people you click with. Your city
                            gets more familiar every week.
                        </p>
                    </TabsPanel>
                </Tabs>
            </div>
        </section>
    )
}
