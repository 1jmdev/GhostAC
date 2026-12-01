import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"

export function Loading() {
    return (
        <div className="flex flex-1 items-center justify-center py-16">
            <Spinner className="size-5 text-muted-foreground" />
        </div>
    )
}

export function Message({
    title,
    description,
    children,
}: {
    title: string
    description: string
    children?: ReactNode
}) {
    return (
        <Empty>
            <EmptyHeader>
                <EmptyTitle>{title}</EmptyTitle>
                <EmptyDescription>{description}</EmptyDescription>
            </EmptyHeader>
            {children && <EmptyContent>{children}</EmptyContent>}
        </Empty>
    )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
    return (
        <Message
            description="Check your connection and try again."
            title="Could not load this page"
        >
            <Button onClick={() => onRetry()} variant="outline">
                Try again
            </Button>
        </Message>
    )
}
