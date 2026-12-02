import type { ReactNode } from "react"

export function Document({
    title,
    updated,
    children,
}: {
    title: string
    updated: string
    children: ReactNode
}) {
    return (
        <article className="mx-auto flex w-full max-w-2xl flex-col gap-10 py-8">
            <header className="flex flex-col gap-3 border-b pb-8">
                <h1 className="font-heading font-semibold text-3xl tracking-tight">
                    {title}
                </h1>
                <p className="font-mono text-muted-foreground text-xs uppercase tracking-wider">
                    Last updated {updated}
                </p>
            </header>
            <div className="flex flex-col gap-4 text-muted-foreground leading-relaxed [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-6 [&_h2]:font-medium [&_h2]:text-foreground [&_h2]:text-lg [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
                {children}
            </div>
        </article>
    )
}
