import { createFactory } from "hono/factory"
import { HTTPException } from "hono/http-exception"
import { requireRole } from "../middlewares/authentication"
import { validate } from "../middlewares/validation"
import { findCustomer, findSubscription } from "../repositories/billing"
import { countMembers, findTeam } from "../repositories/teams"
import { findScans } from "../repositories/usage"
import { checkoutBody } from "../schemas/plan"
import { teamParameters } from "../schemas/team"
import {
    createCheckout,
    createPortal,
    FREE_SUBSCRIPTION,
    receiveEvent,
    syncSubscription,
} from "../services/billing"
import type { AppEnv, TeamEnv } from "../types"
import { usagePeriod } from "../utilities"

const factory = createFactory<AppEnv>()
const teamFactory = createFactory<TeamEnv>()

export const retrieve = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("screensharer"),
    async (c) => {
        const { teamId } = c.req.valid("param")
        const [subscription, scans, members] = await Promise.all([
            findSubscription(c.env.KV, teamId),
            findScans(c.env.DB, teamId, usagePeriod()),
            countMembers(c.env.DB, teamId),
        ])

        return c.json({
            billing: {
                subscription: subscription ?? FREE_SUBSCRIPTION,
                usage: { scans, members },
            },
        })
    }
)

export const checkout = teamFactory.createHandlers(
    validate("param", teamParameters),
    validate("json", checkoutBody),
    requireRole("owner"),
    async (c) => {
        const { teamId } = c.req.valid("param")

        if (c.get("plan") !== "free") {
            throw new HTTPException(409, {
                message: "Change the existing subscription in the portal",
            })
        }

        const team = await findTeam(c.env.DB, teamId, c.get("jwtPayload").sub)
        const url = await createCheckout(
            c.env,
            { id: teamId, name: team?.name ?? teamId },
            c.req.valid("json"),
            new URL(c.req.url).origin
        )

        return c.json({ url })
    }
)

export const portal = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("owner"),
    async (c) =>
        c.json({
            url: await createPortal(
                c.env,
                c.req.valid("param").teamId,
                new URL(c.req.url).origin
            ),
        })
)

// Called after the checkout redirect so the plan applies before the webhook arrives.
export const synchronize = teamFactory.createHandlers(
    validate("param", teamParameters),
    requireRole("owner"),
    async (c) => {
        const customer = await findCustomer(
            c.env.KV,
            c.req.valid("param").teamId
        )

        return c.json({
            subscription: customer
                ? await syncSubscription(c.env, customer)
                : FREE_SUBSCRIPTION,
        })
    }
)

export const webhook = factory.createHandlers(async (c) => {
    const customer = await receiveEvent(
        c.env,
        await c.req.text(),
        c.req.header("stripe-signature") ?? ""
    )

    if (customer) {
        await syncSubscription(c.env, customer)
    }

    return c.body(null, 204)
})
