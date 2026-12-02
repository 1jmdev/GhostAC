import { type Subscription, subscription } from "../schemas/plan"

const customerKey = (teamId: string) => `billing:customer:${teamId}`
const subscriptionKey = (teamId: string) => `billing:subscription:${teamId}`

export const findCustomer = (store: KVNamespace, teamId: string) =>
    store.get(customerKey(teamId))

export const saveCustomer = (
    store: KVNamespace,
    teamId: string,
    customerId: string
) => store.put(customerKey(teamId), customerId)

export const findSubscription = async (store: KVNamespace, teamId: string) =>
    subscription
        .nullable()
        .parse(await store.get(subscriptionKey(teamId), "json"))

export const saveSubscription = (
    store: KVNamespace,
    teamId: string,
    value: Subscription
) => store.put(subscriptionKey(teamId), JSON.stringify(value))

export const deleteBilling = (store: KVNamespace, teamId: string) =>
    Promise.all([
        store.delete(customerKey(teamId)),
        store.delete(subscriptionKey(teamId)),
    ])
