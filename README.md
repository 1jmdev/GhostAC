# letsSS

Free and open-source Minecraft screenshare (SS) tool. letsSS inspects a machine for cheat
clients, ghost clients, autoclickers, and anti-forensic tampering. It is a single
command-line executable for Windows and Linux.

The only network request is a Modrinth lookup of mod SHA-1 hashes.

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

Signatures live in [`crates/letsss_core/signatures`](crates/letsss_core/signatures) as TOML
and can be extended without code changes.

## Command-line usage

```
letsss-cli [OPTIONS]

      --json <FILE>  Write the full report as JSON to this file
      --no-elevate   Do not request administrator rights on Windows
```

## License

[MIT](LICENSE)
