import { Link } from "react-router-dom"
import { Message } from "@/components/layout/States"
import { Button } from "@/components/ui/button"

export function NotFound() {
    return (
        <Message
            description="This page does not exist, or it was removed."
            title="Page not found"
        >
            <Button render={<Link to="/" />} variant="outline">
                Go home
            </Button>
        </Message>
    )
}
