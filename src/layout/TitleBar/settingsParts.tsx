//! Shared settings components: Seg segmented control (backed by shadcn Toggle),
//! Field settings row, and SectionTitle group heading.
//! Extracted from SettingsModal for reuse by the main settings page and category panels.

import { Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Toggle } from "../../components/ui/toggle";

export function Seg<T extends string>({
  value,
  options,
  disabledOptions = [],
  onChange,
  compact = false,
}: {
  value: T;
  options: [T, string][];
  disabledOptions?: T[];
  onChange: (v: T) => void;
  compact?: boolean;
}) {
  return (
    <div
      data-slot="toggle-group"
      className="tb-seg inline-flex items-center gap-0.5 rounded-md border border-border bg-muted p-0.5"
    >
      {options.map(([v, label]) => {
        const disabled = disabledOptions.includes(v);
        const active = value === v;
        return (
          <Toggle
            key={v}
            type="button"
            pressed={active}
            disabled={disabled}
            onPressedChange={() => {
              if (!disabled) onChange(v);
            }}
            className={cn(
              active && "on",
              compact ? "px-2.5" : "px-3.5",
              "text-[length:var(--seg-font-size,var(--ui-fs-sm))] leading-tight",
            )}
          >
            {label}
          </Toggle>
        );
      })}
    </div>
  );
}

/** Settings row with a fixed-width left label, right-aligned control, and thin bottom divider. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  /** Explanation of a setting whose effect is not obvious from its label, shown on an info glyph beside the label. */
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[44px] items-center gap-4 border-b border-border py-2.5">
      <span className="flex w-[176px] shrink-0 items-center gap-1.5 text-ui font-medium text-muted-foreground">
        {label}
        {hint && (
          <span
            role="note"
            aria-label={hint}
            title={hint}
            className="inline-flex cursor-help text-muted-foreground/75"
          >
            <Info className="size-3.5" />
          </span>
        )}
      </span>
      <div className="flex flex-1 justify-end">
        {children}
      </div>
    </div>
  );
}

/** Uppercase heading at the top of a category section. */
export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-1 text-ui-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
      {children}
    </div>
  );
}
