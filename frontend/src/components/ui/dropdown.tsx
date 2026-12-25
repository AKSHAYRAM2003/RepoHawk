"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownItem {
  value: string;
  label: string;
}

export default function Dropdown({
  items,
  value,
  onChange,
  label,
  icon,
  className = "",
}: {
  items: DropdownItem[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <Select.Root items={items} value={value} onValueChange={(next) => onChange(next as string)}>
      <Select.Trigger
        aria-label={label}
        className={`flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-lowest px-3.5 text-left text-sm text-on-surface transition-colors hover:border-outline data-popup-open:border-outline ${className}`}
      >
        {icon && <span className="shrink-0 text-on-surface-variant">{icon}</span>}
        <Select.Value className="min-w-0 flex-1 truncate" />
        <Select.Icon className="shrink-0 text-on-surface-variant transition-transform duration-150 data-popup-open:rotate-180">
          <ChevronDown size={16} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-[200] outline-none">
          <Select.Popup className="w-(--anchor-width) origin-(--transform-origin) rounded-xl border border-outline-variant bg-surface-lowest text-on-surface shadow-xl shadow-black/10 outline-none transition-[scale,opacity] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
            <Select.List className="max-h-[min(320px,var(--available-height))] overflow-y-auto p-1.5">
              {items.map((item) => (
                <Select.Item
                  key={item.value}
                  value={item.value}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-surface-high"
                >
                  <Select.ItemText className="min-w-0 flex-1 truncate">{item.label}</Select.ItemText>
                  <Select.ItemIndicator className="shrink-0 text-[#0b8f6f] dark:text-[#4fd3b0]">
                    <Check size={16} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
