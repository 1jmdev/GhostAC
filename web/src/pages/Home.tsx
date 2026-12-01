import { type FormEvent, useState } from "react"
import { Navigate, useNavigate } from "react-router-dom"
import { Loading } from "@/components/layout/States"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useUser } from "@/hooks/use-user"
import { LOGIN_URL } from "@/lib/api"

export function Home() {
    const { data: user, isPending } = useUser()
    const [code, setCode] = useState("")
    const navigate = useNavigate()

    if (isPending) {
        return <Loading />
    }

    if (user) {
        return <Navigate replace to="/sessions" />
    }

    const openCode = (event: FormEvent) => {
        event.preventDefault()
        navigate(`/s/${code.trim()}`)
    }

    return (
        <div className="m-auto flex w-full max-w-sm flex-col items-center gap-8 pb-16 text-center">
            <img alt="" className="size-16" src="/favicon.svg" />
            <div className="flex flex-col gap-2">
                <h1 className="font-heading font-semibold text-3xl tracking-tight">
                    Ghost Anticheat
                </h1>
                <p className="text-balance text-muted-foreground">
                    Minecraft screenshares with one link. Send it to the player
                    and read the full report here.
                </p>
            </div>
            <Button
                className="w-full"
                render={<a href={LOGIN_URL} />}
                size="lg"
            >
                Log in with Discord
            </Button>
            <form
                className="flex w-full flex-col gap-2 border-t pt-8 text-left"
                onSubmit={openCode}
            >
                <label className="font-medium text-sm" htmlFor="code">
                    Were you given a code?
                </label>
                <div className="flex gap-2">
                    <Input
                        autoComplete="off"
                        className="font-mono"
                        id="code"
                        maxLength={8}
                        onChange={(event) =>
                            setCode(event.target.value.toUpperCase())
                        }
                        placeholder="K7M2Q9XD"
                        required
                        value={code}
                    />
                    <Button type="submit" variant="outline">
                        Continue
                    </Button>
                </div>
            </form>
        </div>
    )
}
