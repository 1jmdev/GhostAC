# Ghost Anticheat

Free and open-source Minecraft screenshare (SS) tool. Staff create a session at
[ghostac.1jm.dev](https://ghostac.1jm.dev) and send the player a link. The player runs the scanner,
and the server's staff team reads the report on the website.

## Teams

Sessions belong to a team, usually the staff of one server. Staff join a team through an
invitation link, valid for 7 days, and every member sees all of the team's sessions.

| Role | Permissions |
| --- | --- |
| Owner | Everything, including deleting the team, appointing admins and transferring ownership. One per team. |
| Admin | Rename the team, create invitation links, manage screensharers, delete any session |
| Screensharer | Create sessions, read all team reports, delete own sessions |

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
| `crates/ghost_scanner` | Windows and Linux executable: consent, scan, upload |
| `rules` | Signatures as TOML, served to the scanner at the start of each scan |
| `web` | Website and API, a single Cloudflare Worker |

## Privacy

The scanner asks for consent before it scans. It sends the report to the website and the SHA-1
hashes of mods to Modrinth. User names in paths and access tokens are removed before the report
leaves the computer. A report is visible to the team that requested it, and to anyone with its public link if staff
share it. It is deleted after
about 7 days. The scanner installs nothing; delete the file to remove it.

## Website

| Page | Contents |
| --- | --- |
| `/` | Landing page and scan code entry |
| `/s/:code` | Scan page for the player: requester, download, collected data |
| `/teams` | Team list, requires Discord login |
| `/teams/:id` | Team sessions with search and filters, staff notes on each session; `/teams/:id/members` for members, invitations and settings |
| `/join/:code` | Accept a team invitation |
| `/r/:token` | Public report link, valid for 1 hour, 24 hours or 7 days, created by the requester or a team admin |
| `/faq` | Player questions |
| `/privacy` | Privacy policy |
| `/terms` | Terms of use |

The contact address and revision date of the legal pages are in `web/src/lib/legal.ts`.

## Development

Requirements: Rust stable and [Bun](https://bun.sh).

```sh
cargo test --workspace          # engine and rule tests
cargo run -p ghost_scanner      # run the scanner locally

cd web
cp .dev.vars.example .dev.vars  # fill in the Discord application and AUTH_SECRET
bun install
bun run migrate:local           # create the local database
bun run dev                     # website and API on localhost, local database and bucket
bun run check                   # Biome lint and format check
bun run build                   # type check and production build
```

Rules are TOML files in `rules`; `bun scripts/build_rules.ts` compiles them to `web/dist/rules.json`.

## Releases and deployment

No GitHub Actions run on ordinary pushes or pull requests. Everything runs on a version tag:

1. Raise `version` in the root `Cargo.toml` and commit.
2. Tag and push: `git tag v0.3.3 && git push origin v0.3.3`. The tag must match the version.
3. **Release** builds the scanner for Windows and Linux, uploads both to the website and attaches
   them with `SHA256SUMS` to the GitHub release.
4. **Deploy** validates the rules, checks and builds the website, applies D1 migrations, deploys
   the Worker and publishes the rules.

Deploy can also be started by hand from the Actions tab.

First-time setup:

1. Add the repository secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts, D1, R2 and Workers Routes
   edit permissions) and `CLOUDFLARE_ACCOUNT_ID`.
2. In `web`, set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `AUTH_SECRET` with
   `bunx wrangler secret put`.

## License

[MIT](LICENSE)
