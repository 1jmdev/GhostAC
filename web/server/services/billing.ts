import { HTTPException } from "hono/http-exception"
import Stripe from "stripe"
import {
    deleteBilling,
    findCustomer,
    saveCustomer,
    saveSubscription,
} from "../repositories/billing"
import { updatePlan } from "../repositories/teams"
import {
    type BillingInterval,
    billingInterval,
    type PaidPlan,
    paidPlan,
    priceLookupKey,
    type Subscription,
} from "../schemas/plan"
import type { Bindings } from "../types"

// Statuses in which the customer keeps the paid features.
const ENTITLED_STATUSES = new Set(["active", "trialing", "past_due"])

export const FREE_SUBSCRIPTION: Subscription = {
    plan: "free",
    status: "none",
    interval: null,
    current_period_end: null,
    cancel_at_period_end: false,
}

const stripeClient = (env: Bindings) => new Stripe(env.STRIPE_SECRET_KEY)

function describe(subscription: Stripe.Subscription): Subscription {
    const [item] = subscription.items.data
    const plan = paidPlan.safeParse(item.price.lookup_key?.split("_")[0]).data

    return {
        plan:
            plan && ENTITLED_STATUSES.has(subscription.status) ? plan : "free",
        status: subscription.status,
        interval:
            billingInterval.safeParse(item.price.recurring?.interval).data ??
            null,
        current_period_end: item.current_period_end,
        cancel_at_period_end: subscription.cancel_at_period_end,
    }
}

/** Copies the latest subscription of a customer into KV and the team plan into D1. */
export async function syncSubscription(env: Bindings, customerId: string) {
    const stripe = stripeClient(env)
    const [customer, { data }] = await Promise.all([
        stripe.customers.retrieve(customerId),
        stripe.subscriptions.list({
            customer: customerId,
            status: "all",
            limit: 1,
        }),
    ])

    // Customers are deleted together with their team.
    if (customer.deleted || !customer.metadata.team_id) {
        return FREE_SUBSCRIPTION
    }

    const state = data[0] ? describe(data[0]) : FREE_SUBSCRIPTION

    await Promise.all([
        saveSubscription(env.KV, customer.metadata.team_id, state),
        updatePlan(env.DB, customer.metadata.team_id, state.plan),
    ])

    return state
}

async function ensureCustomer(
    env: Bindings,
    stripe: Stripe,
    team: { id: string; name: string }
) {
    const existing = await findCustomer(env.KV, team.id)

    if (existing) {
        return existing
    }

    const customer = await stripe.customers.create(
        { name: team.name, metadata: { team_id: team.id } },
        { idempotencyKey: `customer-${team.id}` }
    )

    await saveCustomer(env.KV, team.id, customer.id)

    return customer.id
}

export async function createCheckout(
    env: Bindings,
    team: { id: string; name: string },
    choice: { plan: PaidPlan; interval: BillingInterval },
    origin: string
) {
    const stripe = stripeClient(env)
    const [customer, { data }] = await Promise.all([
        ensureCustomer(env, stripe, team),
        stripe.prices.list({
            lookup_keys: [priceLookupKey(choice.plan, choice.interval)],
            active: true,
            limit: 1,
        }),
    ])

    if (!data[0]) {
        throw new HTTPException(503, { message: "Plan is not available" })
    }

    const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer,
        managed_payments: { enabled: true },
        line_items: [{ price: data[0].id, quantity: 1 }],
        allow_promotion_codes: true,
        subscription_data: { metadata: { team_id: team.id } },
        success_url: `${origin}/teams/${team.id}/billing?checkout=complete`,
        cancel_url: `${origin}/teams/${team.id}/billing`,
    })

    return session.url
}

export async function createPortal(
    env: Bindings,
    teamId: string,
    origin: string
) {
    const customer = await findCustomer(env.KV, teamId)

    if (!customer) {
        throw new HTTPException(404, { message: "Team has no billing account" })
    }

    const session = await stripeClient(env).billingPortal.sessions.create({
        customer,
        return_url: `${origin}/teams/${teamId}/billing`,
    })

    return session.url
}

/** Deleting the customer cancels its subscriptions immediately. */
export async function closeBilling(env: Bindings, teamId: string) {
    const customer = await findCustomer(env.KV, teamId)

    if (customer) {
        await stripeClient(env).customers.del(customer)
    }

    await deleteBilling(env.KV, teamId)
}

/** Verifies a webhook delivery and returns the customer whose state changed. */
export async function receiveEvent(
    env: Bindings,
    payload: string,
    signature: string
) {
    const event = await stripeClient(env)
        .webhooks.constructEventAsync(
            payload,
            signature,
            env.STRIPE_WEBHOOK_SECRET
        )
        .catch(() => {
            throw new HTTPException(400, { message: "Invalid signature" })
        })
    const object = event.data.object as { customer?: unknown }

    return typeof object.customer === "string" ? object.customer : null
}
