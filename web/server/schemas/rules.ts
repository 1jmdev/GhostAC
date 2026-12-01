import { z } from "zod"

export const rules = z.looseObject({
    version: z.string(),
})
