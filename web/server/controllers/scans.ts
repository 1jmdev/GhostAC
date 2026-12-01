import { createFactory } from "hono/factory"
import { authenticateScanner } from "../middlewares/authentication"
import { limitReportSize } from "../middlewares/limits"
import { validate } from "../middlewares/validation"
import { codeParameters } from "../schemas/code"
import { startScanBody } from "../schemas/scan"
import { startScan, submitReport } from "../services/scans"
import type { AppEnv } from "../types"

const factory = createFactory<AppEnv>()

export const start = factory.createHandlers(
    validate("param", codeParameters),
    validate("json", startScanBody),
    async (c) => {
        const scan = await startScan(
            c.env,
            c.req.valid("param").code,
            c.req.valid("json").scanner_version
        )

        return c.json(scan)
    }
)

export const submit = factory.createHandlers(
    authenticateScanner,
    limitReportSize,
    async (c) => {
        await submitReport(c.env, c.get("session"), await c.req.arrayBuffer())

        return c.body(null, 204)
    }
)
