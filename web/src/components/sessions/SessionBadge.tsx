import type { SharedSession } from "@schemas/session"
import { Badge } from "@/components/ui/badge"
import { presentSession } from "@/lib/presentation"

export function SessionBadge({ session }: { session: SharedSession }) {
    const { label, variant } = presentSession(session)

    return (
        <Badge size="lg" variant={variant}>
            {label}
        </Badge>
    )
}
