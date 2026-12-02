import type { Role } from "@schemas/team"
import { Badge } from "@/components/ui/badge"

export const ROLE_LABELS: Record<Role, string> = {
    owner: "Owner",
    admin: "Admin",
    screensharer: "Screensharer",
}

const VARIANTS = {
    owner: "warning",
    admin: "info",
    screensharer: "secondary",
} as const

export function RoleBadge({ role }: { role: Role }) {
    return <Badge variant={VARIANTS[role]}>{ROLE_LABELS[role]}</Badge>
}
