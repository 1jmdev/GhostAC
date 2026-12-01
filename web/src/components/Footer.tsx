export function Footer() {
    return (
        <footer className="bg-brand py-8 text-brand-foreground">
            <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 text-sm sm:flex-row sm:items-center sm:justify-between lg:px-8">
                <span className="flex items-center gap-2 font-display text-2xl">
                    <img
                        alt=""
                        className="size-8"
                        height="32"
                        src="/icon.svg"
                        width="32"
                    />
                    pollen
                </span>
                <span>Make your city feel smaller.</span>
                <span>© {new Date().getFullYear()}</span>
            </div>
        </footer>
    )
}
