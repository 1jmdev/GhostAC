import { z } from "zod"

export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
export const CODE_LENGTH = 8

const code = z
    .string()
    .toUpperCase()
    .regex(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`))

export const codeParameters = z.object({ code })

export const downloadParameters = z.object({
    code,
    platform: z.enum(["windows", "linux"]),
})

export type Platform = z.infer<typeof downloadParameters>["platform"]
