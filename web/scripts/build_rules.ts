import { $, file, TOML, write } from "bun"

const directory = new URL("../../rules/", import.meta.url).pathname
const names = ["environment", "clients", "modules", "rules", "mixins"]

const sources = await Promise.all(
    names.map((name) => file(`${directory}${name}.toml`).text())
)
const revision = await $`git log -1 --format=%cs.%h -- ${directory}`.text()

await write(
    "dist/rules.json",
    JSON.stringify({
        version: revision.trim(),
        ...TOML.parse(sources.join("\n")),
    })
)
