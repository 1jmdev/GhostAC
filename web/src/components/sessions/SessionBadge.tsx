import type { Session } from "@schemas/session"
import { Badge } from "@/components/ui/badge"
import { presentSession } from "@/lib/presentation"

export function SessionBadge({ session }: { session: Session }) {
    const { label, variant } = presentSession(session)

    return (
        <Badge size="lg" variant={variant}>
            {label}
        </Badge>
    )
}
