import type { Session } from "@schemas/session"
import { Link } from "react-router-dom"
import { SessionBadge } from "@/components/sessions/SessionBadge"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { formatAge } from "@/lib/presentation"

export function SessionTable({ sessions }: { sessions: Session[] }) {
    return (
        <div className="overflow-hidden rounded-xl border">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="ps-4">Player</TableHead>
                        <TableHead>Result</TableHead>
                        <TableHead className="max-sm:hidden">
                            Requested by
                        </TableHead>
                        <TableHead className="max-sm:hidden">Code</TableHead>
                        <TableHead className="pe-4 text-right max-sm:hidden">
                            Created
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {sessions.map((session) => (
                        <TableRow className="relative" key={session.id}>
                            <TableCell className="max-w-40 truncate ps-4 font-medium">
                                <Link
                                    className="after:absolute after:inset-0"
                                    to={`/teams/${session.team_id}/sessions/${session.id}`}
                                >
                                    {session.player ?? "Unnamed player"}
                                </Link>
                            </TableCell>
                            <TableCell>
                                <SessionBadge session={session} />
                            </TableCell>
                            <TableCell className="max-w-40 truncate text-muted-foreground max-sm:hidden">
                                {session.created_by_name}
                            </TableCell>
                            <TableCell className="font-mono text-muted-foreground max-sm:hidden">
                                {session.code}
                            </TableCell>
                            <TableCell className="pe-4 text-right text-muted-foreground max-sm:hidden">
                                {formatAge(session.created_at)}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
}
