import { getUnixTime } from "date-fns"
import { sha256 } from "hono/utils/crypto"
import { customAlphabet, nanoid } from "nanoid"
import { CODE_ALPHABET, CODE_LENGTH } from "./schemas/code"

export const now = () => getUnixTime(new Date())

export const generateCode = customAlphabet(CODE_ALPHABET, CODE_LENGTH)

export const generateToken = () => nanoid(32)

export const hashToken = async (token: string) =>
    (await sha256(token)) as string
