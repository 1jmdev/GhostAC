import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

export function FilterSelect<Value extends string>({
    label,
    options,
    value,
    onChange,
}: {
    label: string
    options: { value: Value; label: string }[]
    value: Value | null
    onChange: (value: Value | null) => void
}) {
    const items = [{ value: null, label }, ...options]

    return (
        <Select items={items} onValueChange={onChange} value={value}>
            <SelectTrigger aria-label={label} className="w-auto min-w-40">
                <SelectValue />
            </SelectTrigger>
            <SelectPopup>
                {items.map((item) => (
                    <SelectItem key={item.label} value={item.value}>
                        {item.label}
                    </SelectItem>
                ))}
            </SelectPopup>
        </Select>
    )
}
