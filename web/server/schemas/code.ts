import { z } from "zod"

export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
export const CODE_LENGTH = 8

export const codeParameters = z.object({
    code: z
        .string()
        .toUpperCase()
        .regex(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`)),
})
