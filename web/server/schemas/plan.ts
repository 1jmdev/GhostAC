import { hoursToSeconds } from "date-fns"
import { z } from "zod"

export const plan = z.enum(["free", "pro", "network"])
export const paidPlan = plan.exclude(["free"])
export const billingInterval = z.enum(["month", "year"])
export const shareLifetime = z.enum(["hour", "day", "week", "permanent"])

export const PLANS: Record<
    Plan,
    {
        label: string
        prices: Record<BillingInterval, number>
        members: number
        monthlyScans: number
        retention: number
        shareLifetimes: readonly ShareLifetime[]
        players: boolean
        pinning: boolean
    }
> = {
    free: {
        label: "Free",
        prices: { month: 0, year: 0 },
        members: 3,
        monthlyScans: 20,
        retention: hoursToSeconds(3 * 24),
        shareLifetimes: ["hour"],
        players: false,
        pinning: false,
    },
    pro: {
        label: "Pro",
        prices: { month: 12, year: 120 },
        members: Number.POSITIVE_INFINITY,
        monthlyScans: Number.POSITIVE_INFINITY,
        retention: hoursToSeconds(365 * 24),
        shareLifetimes: shareLifetime.options,
        players: true,
        pinning: true,
    },
    network: {
        label: "Network",
        prices: { month: 39, year: 390 },
        members: Number.POSITIVE_INFINITY,
        monthlyScans: Number.POSITIVE_INFINITY,
        retention: hoursToSeconds(365 * 24),
        shareLifetimes: shareLifetime.options,
        players: true,
        pinning: true,
    },
}

export const priceLookupKey = (value: PaidPlan, interval: BillingInterval) =>
    `${value}_${interval}`

export const subscription = z.object({
    plan,
    status: z.string(),
    interval: billingInterval.nullable(),
    current_period_end: z.number().nullable(),
    cancel_at_period_end: z.boolean(),
})

export const checkoutBody = z.object({
    plan: paidPlan,
    interval: billingInterval,
})

export const billing = z.object({
    subscription,
    usage: z.object({ scans: z.number(), members: z.number() }),
})

export type Plan = z.infer<typeof plan>
export type PaidPlan = z.infer<typeof paidPlan>
export type BillingInterval = z.infer<typeof billingInterval>
export type ShareLifetime = z.infer<typeof shareLifetime>
export type Subscription = z.infer<typeof subscription>
export type Billing = z.infer<typeof billing>
