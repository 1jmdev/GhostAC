# Ghost Anticheat

Free and open-source Minecraft screenshare (SS) tool. Staff create a session at
[ghostac.1jm.dev](https://ghostac.1jm.dev) and send the player a link. The player runs the scanner,
and staff read the report on the website.

## What it checks

| Module | Coverage |
| --- | --- |
| Process memory | Signature scan of running Minecraft processes, manually mapped images, foreign native modules |
| Launch arguments | Java agents, boot class path changes, injected JVM options, attach handshakes |
| Processes | Macro software, autoclickers, cheat-named processes |
| Mods | Mod folders of every major launcher, version JARs, Modrinth verification, obfuscation, game logs |
| Executable files | Running programs: strings, imports, packers, signatures |
| Execution artifacts | Prefetch, USN journal, BAM, recycle bin, shell history |
| Network | DNS cache and hosts file entries for cheat domains |
| Bypass detection | Cleared event logs, disabled services, deleted journals, blocked forensic tools |

## Structure

| Path | Contents |
| --- | --- |
| `crates/ghost_core` | Inspection engine |
| `crates/ghost_scanner` | Windows executable: consent, scan, upload |
| `rules` | Signatures as TOML, served to the scanner at the start of each scan |
| `web` | Website and API, a single Cloudflare Worker |

## Privacy

The scanner asks for consent before it scans. It sends the report to the website and the SHA-1
hashes of mods to Modrinth. User names in paths and access tokens are removed before the report
leaves the computer. A report is visible only to the person who requested it and is deleted after
about 7 days. The scanner installs nothing; delete the file to remove it.

## Deployment

1. Add the repository secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts, D1, R2 and Workers Routes
   edit permissions) and `CLOUDFLARE_ACCOUNT_ID`.
2. In `web`, set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `AUTH_SECRET` with
   `bunx wrangler secret put`.
3. A push to `main` that changes `web` or `rules` deploys the website and the rules.
4. A `v*` tag that matches the version in `Cargo.toml` builds and publishes the scanner.

To sign releases through SignPath, add the variables `SIGNPATH_ORGANIZATION_ID`,
`SIGNPATH_PROJECT_SLUG` and `SIGNPATH_POLICY_SLUG` and the secret `SIGNPATH_API_TOKEN`.

## License

[MIT](LICENSE)
