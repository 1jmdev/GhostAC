import { deleteReports } from "../repositories/reports"
import {
    deleteSessions,
    listExpiredIdentifiers,
} from "../repositories/sessions"
import type { Bindings } from "../types"

// R2 accepts at most 1000 keys per deletion.
const BATCH_SIZE = 1000

export async function removeExpiredSessions({ DB, BUCKET }: Bindings) {
    const ids = await listExpiredIdentifiers(DB, BATCH_SIZE)

    if (ids.length > 0) {
        await deleteReports(BUCKET, ids)
        await deleteSessions(DB, ids)
    }
}
