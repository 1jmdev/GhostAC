import { z } from "zod"

export const startScanBody = z.object({
    scanner_version: z.string().min(1).max(32),
})
