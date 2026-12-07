import { type BillingInterval, type PaidPlan, PLANS } from "@schemas/plan"
import { useMutation, useQuery } from "@tanstack/react-query"
import { ExternalLinkIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { IntervalToggle, PlanCards } from "@/components/billing/PlanCards"
import { ErrorState, Loading } from "@/components/layout/States"
import { useTeam } from "@/components/teams/TeamLayout"
import { Button } from "@/components/ui/button"
import { Meter, MeterLabel, MeterValue } from "@/components/ui/meter"
import { toastManager } from "@/components/ui/toast"
import { api } from "@/lib/api"
import { formatTime } from "@/lib/presentation"
import { queryClient } from "@/lib/query"

const redirect = ({ url }: { url: string }) => location.assign(url)

const failure = () =>
    toastManager.add({ title: "Could not open billing", type: "error" })

export function Billing() {
    const team = useTeam()
    const [parameters, setParameters] = useSearchParams()
    const [interval, setInterval] = useState<BillingInterval>("month")
    const { data, isPending, refetch } = useQuery({
        queryKey: ["billing", team.id],
        queryFn: () => api.billing(team.id),
    })
    const checkout = useMutation({
        mutationFn: (plan: PaidPlan) => api.checkout(team.id, plan, interval),
        onSuccess: redirect,
        onError: failure,
    })
    const portal = useMutation({
        mutationFn: () => api.billingPortal(team.id),
        onSuccess: redirect,
        onError: failure,
    })
    const synchronize = useMutation({
        mutationFn: () => api.syncBilling(team.id),
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ["team", team.id] })
            queryClient.invalidateQueries({ queryKey: ["billing", team.id] })
            setParameters({}, { replace: true })
        },
    })
    const completed = parameters.get("checkout") === "complete"
    const { mutate: confirm } = synchronize

    useEffect(() => {
        if (completed && team.role === "owner") {
            confirm()
        }
    }, [completed, confirm, team.role])

    if (isPending || synchronize.isPending) {
        return <Loading />
    }

    if (!data) {
        return <ErrorState onRetry={refetch} />
    }

    const { subscription, usage } = data.billing
    const limits = PLANS[team.plan]
    const owner = team.role === "owner"
    const subscribed = subscription.status !== "none"

    return (
        <div className="flex flex-col gap-10">
            <section className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-col gap-1">
                        <h1 className="font-heading font-semibold text-3xl tracking-tight">
                            {limits.label} plan
                        </h1>
                        <p className="text-muted-foreground text-sm">
                            {subscription.current_period_end && subscribed
                                ? `${subscription.cancel_at_period_end ? "Ends" : "Renews"} ${formatTime(subscription.current_period_end)}`
                                : "Detection is identical on every plan. Paid plans add history, evidence and staff tooling."}
                        </p>
                    </div>
                    {owner && subscribed && (
                        <Button
                            loading={portal.isPending}
                            onClick={() => portal.mutate()}
                            variant="outline"
                        >
                            <ExternalLinkIcon />
                            Manage subscription
                        </Button>
                    )}
                </div>
                {subscription.status === "past_due" && (
                    <p className="text-destructive-foreground text-sm">
                        The last payment failed. Update the payment method to
                        keep the paid features.
                    </p>
                )}
                <div className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2">
                    <UsageMeter
                        label="Scans this month"
                        limit={limits.monthlyScans}
                        value={usage.scans}
                    />
                    <UsageMeter
                        label="Members"
                        limit={limits.members}
                        value={usage.members}
                    />
                </div>
            </section>
            <section className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h2 className="font-heading font-semibold text-xl tracking-tight">
                        Plans
                    </h2>
                    <IntervalToggle onChange={setInterval} value={interval} />
                </div>
                <PlanCards
                    action={(plan) =>
                        plan === team.plan ? (
                            <Button disabled variant="outline">
                                Current plan
                            </Button>
                        ) : !owner ? null : subscribed ? (
                            <Button
                                onClick={() => portal.mutate()}
                                variant="outline"
                            >
                                Change in portal
                            </Button>
                        ) : (
                            plan !== "free" && (
                                <Button
                                    loading={
                                        checkout.isPending &&
                                        checkout.variables === plan
                                    }
                                    onClick={() => checkout.mutate(plan)}
                                >
                                    Upgrade to {PLANS[plan].label}
                                </Button>
                            )
                        )
                    }
                    current={team.plan}
                    interval={interval}
                />
                {!owner && (
                    <p className="text-muted-foreground text-sm">
                        Only the team owner can change the plan.
                    </p>
                )}
            </section>
        </div>
    )
}

function UsageMeter({
    label,
    value,
    limit,
}: {
    label: string
    value: number
    limit: number
}) {
    const unlimited = !Number.isFinite(limit)

    return (
        <Meter max={unlimited ? Math.max(value, 1) : limit} value={value}>
            <MeterLabel>{label}</MeterLabel>
            <MeterValue>
                {() => (unlimited ? `${value}` : `${value} of ${limit}`)}
            </MeterValue>
        </Meter>
    )
}
