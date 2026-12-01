import { RETENTION } from "../constants"
import { deleteReports } from "../repositories/reports"
import {
    deleteSessions,
    listExpiredIdentifiers,
} from "../repositories/sessions"
import type { Bindings } from "../types"
import { now } from "../utilities"

// R2 accepts at most 1000 keys per deletion.
const BATCH_SIZE = 1000

export async function removeExpiredSessions({ DB, BUCKET }: Bindings) {
    const ids = await listExpiredIdentifiers(DB, now() - RETENTION, BATCH_SIZE)

    if (ids.length > 0) {
        await deleteReports(BUCKET, ids)
        await deleteSessions(DB, ids)
    }
}
