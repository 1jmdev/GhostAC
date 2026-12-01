import { bodyLimit } from "hono/body-limit"
import { HTTPException } from "hono/http-exception"
import { MAXIMUM_COMPRESSED_REPORT } from "../constants"

export const limitReportSize = bodyLimit({
    maxSize: MAXIMUM_COMPRESSED_REPORT,
    onError: () => {
        throw new HTTPException(413, { message: "Report is too large" })
    },
})
