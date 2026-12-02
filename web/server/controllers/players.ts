import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { requireRole } from "../middlewares/authentication"
import { requireFeature } from "../middlewares/plans"
import { validate } from "../middlewares/validation"
import {
    findPlayer,
    listLinkedAccounts,
    listPlayers,
    updatePlayerStatus,
} from "../repositories/players"
import {
    listPlayersQuery,
    playerParameters,
    playerStatusBody,
} from "../schemas/player"
import { teamParameters } from "../schemas/team"
import type { TeamEnv } from "../types"

const factory = createFactory<TeamEnv>()

async function requirePlayer(
    database: D1Database,
    { id, teamId }: { id: string; teamId: string }
) {
    const player = await findPlayer(database, teamId, id)

    if (!player) {
        throw new HTTPException(404, { message: "Player not found" })
    }

    return player
}

export const list = factory.createHandlers(
    validate("param", teamParameters),
    validate("query", listPlayersQuery),
    requireRole("screensharer"),
    requireFeature("players"),
    async (c) =>
        c.json({
            players: await listPlayers(
                c.env.DB,
                c.req.valid("param").teamId,
                c.req.valid("query")
            ),
        })
)

export const retrieve = factory.createHandlers(
    validate("param", playerParameters),
    requireRole("screensharer"),
    requireFeature("players"),
    async (c) => {
        const parameters = c.req.valid("param")
        const player = await requirePlayer(c.env.DB, parameters)
        const linked = await listLinkedAccounts(
            c.env.DB,
            parameters.teamId,
            player.minecraft_uuid
        )

        return c.json({ player, linked })
    }
)

export const changeStatus = factory.createHandlers(
    validate("param", playerParameters),
    validate("json", playerStatusBody),
    requireRole("screensharer"),
    requireFeature("players"),
    async (c) => {
        const { id, teamId } = c.req.valid("param")

        await requirePlayer(c.env.DB, { id, teamId })
        await updatePlayerStatus(
            c.env.DB,
            teamId,
            id,
            c.req.valid("json").status
        )

        return c.body(null, 204)
    }
)
