import type { PlayerStatus } from "@schemas/player"
import { Badge } from "@/components/ui/badge"
import { PLAYER_STATUSES } from "@/lib/presentation"

export function PlayerStatusBadge({ status }: { status: PlayerStatus }) {
    const { label, variant } = PLAYER_STATUSES[status]

    return <Badge variant={variant}>{label}</Badge>
}
