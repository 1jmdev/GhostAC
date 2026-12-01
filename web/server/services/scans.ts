import { gunzipSync } from "node:zlib"
import { countBy } from "es-toolkit"
import { HTTPException } from "hono/http-exception"
import { MAXIMUM_REPORT, RULES_KEY } from "../constants"
import { deleteReports, saveReport } from "../repositories/reports"
import {
    completeSession,
    findOwnedSession,
    startSession,
} from "../repositories/sessions"
import { inspectionModule, type Report, report } from "../schemas/report"
import { rules } from "../schemas/rules"
import type { Session } from "../schemas/session"
import type { Bindings } from "../types"
import { generateToken, hashToken } from "../utilities"

export async function startScan(
    env: Bindings,
    code: string,
    scannerVersion: string
) {
    const object = await env.BUCKET.get(RULES_KEY)

    if (!object) {
        throw new HTTPException(503, { message: "Rules are not available" })
    }

    const currentRules = rules.parse(await object.json())
    const token = generateToken()
    const started = await startSession(env.DB, code, {
        tokenHash: await hashToken(token),
        scannerVersion,
        rulesVersion: currentRules.version,
    })

    if (!started) {
        throw new HTTPException(404, { message: "Code is invalid or expired" })
    }

    return { token, rules: currentRules }
}

export async function submitReport(
    env: Bindings,
    session: Session,
    bytes: ArrayBuffer
) {
    const content = parseReport(bytes)

    await saveReport(env.BUCKET, session.id, bytes)

    if (
        await completeSession(
            env.DB,
            session.id,
            assessVerdict(content),
            content.host,
            countBy(content.findings, ({ severity }) => severity)
        )
    ) {
        return
    }

    // The owner may have deleted the session while the report was uploading.
    if (!(await findOwnedSession(env.DB, session.id, session.owner_id))) {
        await deleteReports(env.BUCKET, [session.id])
    }

    throw new HTTPException(409, { message: "Session is no longer running" })
}

function parseReport(bytes: ArrayBuffer) {
    try {
        const content = gunzipSync(bytes, { maxOutputLength: MAXIMUM_REPORT })

        return report.parse(JSON.parse(content.toString()))
    } catch {
        throw new HTTPException(400, { message: "Report is invalid" })
    }
}

// The scanner reports a module failure as a finding with this title suffix.
const isComplete = ({ host, modules, findings }: Report) =>
    host.elevated &&
    inspectionModule.options.every((module) => modules.includes(module)) &&
    !findings.some(({ title }) => title.endsWith("could not complete"))

const assessVerdict = (content: Report) =>
    content.verdict === "clean" && !isComplete(content)
        ? "incomplete"
        : content.verdict
