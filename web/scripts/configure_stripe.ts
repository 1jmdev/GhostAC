import Stripe from "stripe"
import {
    billingInterval,
    PLANS,
    paidPlan,
    priceLookupKey,
} from "../server/schemas/plan"

// Software as a service for business use, eligible for Managed Payments.
const TAX_CODE = "txcd_10103001"
const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
    "checkout.session.completed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "customer.subscription.paused",
    "customer.subscription.resumed",
    "customer.subscription.pending_update_applied",
    "customer.subscription.pending_update_expired",
    "invoice.paid",
    "invoice.payment_failed",
]

const origin = process.argv[2] ?? "https://ghostac.1jm.dev"
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "")
const products = await stripe.products.list({ active: true, limit: 100 })
const portalProducts: Stripe.BillingPortal.ConfigurationCreateParams.Features.SubscriptionUpdate.Product[] =
    []

for (const plan of paidPlan.options) {
    const { label, prices } = PLANS[plan]
    const { data: existing } = await stripe.prices.list({
        lookup_keys: billingInterval.options.map((interval) =>
            priceLookupKey(plan, interval)
        ),
        active: true,
    })
    // Existing prices decide the product, so a renamed product is never duplicated.
    const productId =
        existing.map(({ product }) => String(product))[0] ??
        products.data.find(({ metadata }) => metadata.plan === plan)?.id ??
        (
            await stripe.products.create({
                name: `GhostAC ${label}`,
                tax_code: TAX_CODE,
                metadata: { plan },
            })
        ).id
    const productPrices: string[] = []

    for (const interval of billingInterval.options) {
        const lookupKey = priceLookupKey(plan, interval)
        const amount = prices[interval] * 100
        const price =
            existing.find(
                (candidate) =>
                    candidate.lookup_key === lookupKey &&
                    candidate.unit_amount === amount &&
                    candidate.product === productId
            ) ??
            (await stripe.prices.create({
                product: productId,
                currency: "usd",
                unit_amount: amount,
                recurring: { interval },
                lookup_key: lookupKey,
                transfer_lookup_key: true,
            }))

        productPrices.push(price.id)
        console.log(`${lookupKey}: ${price.id}`)
    }

    portalProducts.push({ product: productId, prices: productPrices })
}

const features: Stripe.BillingPortal.ConfigurationCreateParams.Features = {
    customer_update: { enabled: false },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end" },
    subscription_update: {
        enabled: true,
        default_allowed_updates: ["price"],
        products: portalProducts,
        proration_behavior: "create_prorations",
    },
}
const { data: configurations } = await stripe.billingPortal.configurations.list(
    { is_default: true, limit: 1 }
)

if (configurations[0]) {
    await stripe.billingPortal.configurations.update(configurations[0].id, {
        features,
    })
} else {
    await stripe.billingPortal.configurations.create({ features })
}

const url = `${origin}/api/billing/webhook`
const { data: endpoints } = await stripe.webhookEndpoints.list({ limit: 100 })
const endpoint = endpoints.find((candidate) => candidate.url === url)

if (endpoint) {
    await stripe.webhookEndpoints.update(endpoint.id, {
        enabled_events: WEBHOOK_EVENTS,
    })
    console.log(`Webhook updated: ${url}`)
} else {
    const created = await stripe.webhookEndpoints.create({
        url,
        enabled_events: WEBHOOK_EVENTS,
    })
    console.log(`Webhook created: ${url}`)
    console.log(`STRIPE_WEBHOOK_SECRET=${created.secret}`)
}
