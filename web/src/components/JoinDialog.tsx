import { ArrowRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogDescription,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export function JoinDialog() {
    return (
        <Dialog>
            <DialogTrigger
                render={
                    <Button
                        className="border-brand bg-brand text-brand-foreground hover:bg-brand/90"
                        size="lg"
                    />
                }
            >
                Join the neighborhood
                <ArrowRightIcon />
            </DialogTrigger>
            <DialogPopup className="border-brand/15 bg-surface">
                <DialogHeader>
                    <DialogTitle className="font-display text-3xl">
                        Find your people.
                    </DialogTitle>
                    <DialogDescription>
                        Tell us where you live and we’ll send the best local
                        plans each Thursday.
                    </DialogDescription>
                </DialogHeader>
                <DialogPanel>
                    <form
                        className="flex flex-col gap-3"
                        onSubmit={(event) => event.preventDefault()}
                    >
                        <Input
                            aria-label="Email address"
                            placeholder="you@example.com"
                            size="lg"
                            type="email"
                        />
                        <Button
                            className="bg-brand text-brand-foreground"
                            size="lg"
                            type="submit"
                        >
                            Count me in
                        </Button>
                    </form>
                </DialogPanel>
            </DialogPopup>
        </Dialog>
    )
}
