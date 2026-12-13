import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { SCANNER_KEYS } from "../constants"
import { validate } from "../middlewares/validation"
import { findInvitation } from "../repositories/sessions"
import { codeParameters, downloadParameters } from "../schemas/code"
import type { AppEnv } from "../types"

const factory = createFactory<AppEnv>()

async function requireInvitation(database: D1Database, code: string) {
    const invitation = await findInvitation(database, code)

    if (!invitation) {
        throw new HTTPException(404, { message: "Code is invalid or expired" })
    }

    return invitation
}

export const retrieve = factory.createHandlers(
    validate("param", codeParameters),
    async (c) => {
        const invitation = await requireInvitation(
            c.env.DB,
            c.req.valid("param").code
        )

        const [windows, linux] = await Promise.all([
            c.env.BUCKET.head(SCANNER_KEYS.windows),
            c.env.BUCKET.head(SCANNER_KEYS.linux),
        ])

        return c.json({
            invitation: {
                ...invitation,
                available: {
                    windows: windows !== null,
                    linux: linux !== null,
                },
            },
        })
    }
)

export const download = factory.createHandlers(
    validate("param", downloadParameters),
    async (c) => {
        const { code, platform } = c.req.valid("param")

        await requireInvitation(c.env.DB, code)

        const scanner = await c.env.BUCKET.get(SCANNER_KEYS[platform])

        if (!scanner) {
            throw new HTTPException(503, {
                message: "Scanner is not available",
            })
        }

        const extension = platform === "windows" ? ".exe" : ""

        return c.body(scanner.body, 200, {
            "Content-Type": "application/octet-stream",
            "Content-Length": String(scanner.size),
            "Content-Disposition": `attachment; filename="GhostAnticheat-${code}${extension}"`,
            "Cache-Control": "private, no-store",
        })
    }
)

export const launcher = factory.createHandlers(
    validate("param", codeParameters),
    async (c) => {
        const { code } = c.req.valid("param")

        await requireInvitation(c.env.DB, code)

        const { origin } = new URL(c.req.url)

        return c.text(
            `set -e
directory=$(mktemp -d "$HOME/.ghostac-XXXXXX")
trap 'rm -rf "$directory"' EXIT
scanner="$directory/GhostAnticheat-${code}"
curl -fL --progress-bar -o "$scanner" "${origin}/api/download/${code}/linux"
chmod +x "$scanner"
sudo "$scanner" < /dev/tty
`,
            200,
            { "Cache-Control": "private, no-store" }
        )
    }
)

export const powershellLauncher = factory.createHandlers(
    validate("param", codeParameters),
    async (c) => {
        const { code } = c.req.valid("param")

        await requireInvitation(c.env.DB, code)

        const { origin } = new URL(c.req.url)

        return c.text(
            `$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$scanner = Join-Path $env:TEMP "GhostAnticheat-${code}.exe"
Invoke-WebRequest -UseBasicParsing -Uri "${origin}/api/download/${code}/windows" -OutFile $scanner
Start-Process -FilePath $scanner -Verb RunAs
exit
`,
            200,
            { "Cache-Control": "private, no-store" }
        )
    }
)
