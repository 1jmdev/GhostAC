import { useQuery } from "@tanstack/react-query"
import { SearchIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { api, type SessionFilters } from "@/lib/api"
import { VERDICTS } from "@/lib/presentation"

const ALL = ""

function FilterSelect({
    items,
    value,
    onChange,
}: {
    items: { value: string; label: string }[]
    value: string
    onChange: (value: string) => void
}) {
    return (
        <Select
            items={items}
            onValueChange={(next) => onChange(next ?? ALL)}
            value={value}
        >
            <SelectTrigger className="sm:w-44">
                <SelectValue />
            </SelectTrigger>
            <SelectPopup>
                {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                        {item.label}
                    </SelectItem>
                ))}
            </SelectPopup>
        </Select>
    )
}

export function SessionFilterBar({
    teamId,
    filters,
    onChange,
}: {
    teamId: string
    filters: SessionFilters
    onChange: (filters: SessionFilters) => void
}) {
    const { data } = useQuery({
        queryKey: ["members", teamId],
        queryFn: () => api.members(teamId),
    })

    return (
        <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
                <SearchIcon className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 z-10 size-4 text-muted-foreground" />
                <Input
                    aria-label="Search players"
                    className="*:data-[slot=input]:ps-9"
                    maxLength={32}
                    onChange={(event) =>
                        onChange({ ...filters, search: event.target.value })
                    }
                    placeholder="Search players"
                    type="search"
                    value={filters.search ?? ""}
                />
            </div>
            <FilterSelect
                items={[
                    { value: ALL, label: "All results" },
                    ...Object.entries(VERDICTS).map(([value, { label }]) => ({
                        value,
                        label,
                    })),
                ]}
                onChange={(verdict) => onChange({ ...filters, verdict })}
                value={filters.verdict ?? ALL}
            />
            <FilterSelect
                items={[
                    { value: ALL, label: "Anyone" },
                    ...(data?.members ?? []).map(({ id, name }) => ({
                        value: id,
                        label: name,
                    })),
                ]}
                onChange={(requester) => onChange({ ...filters, requester })}
                value={filters.requester ?? ALL}
            />
        </div>
    )
}
