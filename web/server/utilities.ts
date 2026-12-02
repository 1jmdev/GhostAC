import { getUnixTime } from "date-fns"
import { HTTPException } from "hono/http-exception"
import { sha256 } from "hono/utils/crypto"
import { customAlphabet, nanoid } from "nanoid"
import { CODE_ALPHABET, CODE_LENGTH } from "./schemas/code"

export const now = () => getUnixTime(new Date())

// D1 cannot bind Infinity, so unlimited plan limits are passed as null.
export const sqlLimit = (value: number) =>
    Number.isFinite(value) ? value : null

export const requireUpgrade = (message: string): never => {
    throw new HTTPException(402, { message })
}

export const usagePeriod = () => new Date().toISOString().slice(0, 7)

export const generateCode = customAlphabet(CODE_ALPHABET, CODE_LENGTH)

export const generateToken = () => nanoid(32)

export async function hashDevice(secret: string, device: string) {
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
    )
    const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        encoder.encode(`device:${device}`)
    )

    return Buffer.from(signature).toString("hex")
}

export const hashToken = async (token: string) =>
    (await sha256(token)) as string
