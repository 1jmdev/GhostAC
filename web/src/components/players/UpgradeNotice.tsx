import { Link } from "react-router-dom"
import { Message } from "@/components/layout/States"
import { Button } from "@/components/ui/button"

export function UpgradeNotice({
    teamId,
    title,
    description,
}: {
    teamId: string
    title: string
    description: string
}) {
    return (
        <Message description={description} title={title}>
            <Button render={<Link to={`/teams/${teamId}/billing`} />}>
                See plans
            </Button>
        </Message>
    )
}
