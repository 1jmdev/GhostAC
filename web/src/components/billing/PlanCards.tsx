import {
    type BillingInterval,
    billingInterval,
    PLANS,
    type Plan,
    plan as planSchema,
} from "@schemas/plan"
import { CheckIcon } from "lucide-react"
import type { ReactNode } from "react"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

const FEATURES: Record<Plan, string[]> = {
    free: [
        "Full scanner with every module and live rules",
        "3 team members",
        "20 scans per month",
        "Reports kept for 3 days",
        "1 hour public links",
    ],
    pro: [
        "Unlimited members and scans",
        "Reports kept for 1 year",
        "Pinned evidence that never expires",
        "Player profiles and history",
        "Alt detection through shared devices",
        "Permanent public links",
    ],
    network: [
        "Everything in Pro",
        "Early access to the shared ban network",
        "Priority review of reported cheats",
    ],
}

export function IntervalToggle({
    value,
    onChange,
}: {
    value: BillingInterval
    onChange: (value: BillingInterval) => void
}) {
    return (
        <ToggleGroup
            onValueChange={(next) => {
                const selected = billingInterval.safeParse(next[0])

                if (selected.success) {
                    onChange(selected.data)
                }
            }}
            value={[value]}
            variant="outline"
        >
            <ToggleGroupItem value="month">Monthly</ToggleGroupItem>
            <ToggleGroupItem value="year">
                Yearly, 2 months free
            </ToggleGroupItem>
        </ToggleGroup>
    )
}

export function PlanCards({
    interval,
    current,
    action,
}: {
    interval: BillingInterval
    current?: Plan
    action: (plan: Plan) => ReactNode
}) {
    return (
        <div className="grid gap-4 md:grid-cols-3">
            {planSchema.options.map((plan) => (
                <div
                    className={cn(
                        "flex flex-col gap-5 rounded-xl border bg-card p-5",
                        plan === "pro" && "border-foreground/40",
                        plan === current && "ring-2 ring-ring"
                    )}
                    key={plan}
                >
                    <div className="flex flex-col gap-1">
                        <h3 className="font-heading font-semibold text-lg">
                            {PLANS[plan].label}
                        </h3>
                        <p>
                            <span className="font-semibold text-3xl tracking-tight">
                                ${PLANS[plan].prices[interval]}
                            </span>
                            <span className="text-muted-foreground text-sm">
                                {" "}
                                per team / {interval}
                            </span>
                        </p>
                    </div>
                    <ul className="flex flex-1 flex-col gap-2 text-sm">
                        {FEATURES[plan].map((feature) => (
                            <li className="flex gap-2" key={feature}>
                                <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                {feature}
                            </li>
                        ))}
                    </ul>
                    {action(plan)}
                </div>
            ))}
        </div>
    )
}
