import { MenuIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { JoinDialog } from "@/components/JoinDialog"
import { Button } from "@/components/ui/button"
import {
    Sheet,
    SheetHeader,
    SheetPanel,
    SheetPopup,
    SheetTitle,
    SheetTrigger,
} from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

const links = [
    { label: "Happening now", href: "#happening" },
    { label: "Why Pollen", href: "#about" },
    { label: "Questions", href: "#faq" },
]

export function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false)

    useEffect(() => {
        const updateNavbar = () => setIsScrolled(window.scrollY > 32)

        updateNavbar()
        window.addEventListener("scroll", updateNavbar, { passive: true })

        return () => window.removeEventListener("scroll", updateNavbar)
    }, [])

    return (
        <header
            className={cn(
                "fixed inset-x-0 top-0 z-30 px-0 transition-all duration-300",
                isScrolled && "top-3 px-3"
            )}
        >
            <div
                className={cn(
                    "relative mx-auto flex h-20 max-w-7xl items-center justify-between px-5 transition-all duration-300 lg:px-8",
                    isScrolled &&
                        "h-16 max-w-5xl rounded-2xl bg-surface/90 px-4 shadow-lg shadow-ink/10 backdrop-blur-xl lg:px-5"
                )}
            >
                <span
                    aria-hidden="true"
                    className={cn(
                        "pointer-events-none absolute inset-0 rounded-2xl opacity-0 ring-1 ring-foreground/10 transition-opacity duration-150",
                        isScrolled && "opacity-100 delay-200"
                    )}
                />
                <a
                    aria-label="Pollen home"
                    className="flex items-center gap-2.5 font-display text-3xl font-semibold tracking-[-0.05em]"
                    href="#top"
                >
                    <img
                        alt=""
                        className="size-9"
                        height="36"
                        src="/icon.svg"
                        width="36"
                    />
                    pollen
                </a>

                <nav
                    aria-label="Main navigation"
                    className="hidden items-center gap-8 text-sm md:flex"
                >
                    {links.map((link) => (
                        <a
                            className="transition-colors hover:text-brand"
                            href={link.href}
                            key={link.href}
                        >
                            {link.label}
                        </a>
                    ))}
                </nav>

                <div className="hidden md:block">
                    <JoinDialog />
                </div>

                <Sheet>
                    <SheetTrigger
                        aria-label="Open menu"
                        render={
                            <Button
                                className="border-foreground/20 bg-surface md:hidden"
                                size="icon"
                                variant="outline"
                            />
                        }
                    >
                        <MenuIcon />
                    </SheetTrigger>
                    <SheetPopup className="bg-surface" side="right">
                        <SheetHeader>
                            <SheetTitle className="flex items-center gap-2 font-display text-3xl">
                                <img
                                    alt=""
                                    className="size-9"
                                    height="36"
                                    src="/icon.svg"
                                    width="36"
                                />
                                pollen
                            </SheetTitle>
                        </SheetHeader>
                        <SheetPanel>
                            <nav className="flex flex-col gap-2">
                                {links.map((link) => (
                                    <Button
                                        className="justify-start text-lg"
                                        key={link.href}
                                        render={<a href={link.href} />}
                                        variant="ghost"
                                    >
                                        {link.label}
                                    </Button>
                                ))}
                            </nav>
                            <div className="mt-8">
                                <JoinDialog />
                            </div>
                        </SheetPanel>
                    </SheetPopup>
                </Sheet>
            </div>
        </header>
    )
}
