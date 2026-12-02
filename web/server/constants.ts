import { hoursToSeconds, minutesToSeconds } from "date-fns"

export const AUTH_COOKIE = "ghostac_auth"

// Durations in seconds.
export const AUTH_LIFETIME = hoursToSeconds(7 * 24)
export const CODE_LIFETIME = minutesToSeconds(30)
export const TEAM_INVITATION_LIFETIME = hoursToSeconds(7 * 24)
export const TOKEN_LIFETIME = hoursToSeconds(1)
export const RETENTION = hoursToSeconds(7 * 24)

// Sizes in bytes.
export const MAXIMUM_COMPRESSED_REPORT = 5 * 1024 * 1024
export const MAXIMUM_REPORT = 25 * 1024 * 1024

export const RULES_KEY = "rules/current.json"
export const SCANNER_KEYS = {
    windows: "releases/GhostAnticheat.exe",
    linux: "releases/GhostAnticheat",
}
