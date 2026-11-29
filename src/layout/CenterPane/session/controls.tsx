//! The chips on the composer's control row: model, thinking effort, collaboration style, permission mode.
//!
//! Each is a compact borderless chip that opens a shadcn Popover menu (`Popover`, `Input`, `Checkbox`,
//! `Badge`, `Separator`), aligned with the rest of VelaTerm's shadcn/ui dropdowns.

import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";

/** Lists longer than this get a filter box; shorter ones are read at a glance. */
const FILTER_THRESHOLD = 12;

export interface ChipOption<T extends string> {
  value: T;
  label: string;
  /** Dimmed trailing text, for a value that needs a word of explanation. */
  hint?: string;
  /** Short state note at the row's trailing edge, e.g. a choice waiting for the next turn. */
  tag?: string;
  /** Mark drawn in the row's left margin, so a list can be scanned by shape before it is read. */
  glyph?: ReactNode;
}

/**
 * A level on a five-step scale, drawn as a short bar filled to that step over a faint track.
 */
export function LevelBar({ level, of = 5 }: { level: number; of?: number }) {
  const track = 18;
  const filled = (track * Math.max(0, Math.min(level, of))) / of;
  return (
    <svg width={20} height={14} viewBox="0 0 22 16" aria-hidden="true">
      <rect
        x={2}
        y={5.5}
        width={track}
        height={5}
        rx={2.5}
        fill="currentColor"
        opacity={0.22}
      />
      {filled > 0 && (
        <rect
          x={2}
          y={5.5}
          width={filled}
          height={5}
          rx={2.5}
          fill="var(--accent)"
        />
      )}
    </svg>
  );
}

/**
 * One control on the composer row.
 *
 * `label` is what the chip reads now; passing an empty string leaves the glyph alone, which is how the row
 * stays usable in a narrow pane.
 */
export function ControlChip<T extends string>({
  glyph,
  label,
  title,
  value,
  options,
  onPick,
  disabled,
  menuWidth = 300,
  keepLabel,
  onKeepCurrent,
  filterPlaceholder,
  defaultValue,
  defaultLabel = "Default",
  footer,
  advancedFooter,
  placement = "up",
  actions,
}: {
  glyph: ReactNode;
  label?: string;
  title: string;
  value: T;
  options: ChipOption<T>[];
  /** `keep` is whether the box below the list was ticked when this value was chosen. */
  onPick: (value: T, keep: boolean) => void;
  disabled?: boolean;
  menuWidth?: number;
  /** Label for a box under the list that carries the choice beyond this conversation. */
  keepLabel?: string;
  /** Save the value already shown by the chip when the box itself is ticked. */
  onKeepCurrent?: (value: T) => void;
  /** Placeholder of a filter box above the list, shown only once the list is long enough to need one. */
  filterPlaceholder?: string;
  /** Saved default, independent of the current conversation's selection. */
  defaultValue?: T;
  defaultLabel?: string;
  /** A note under the list, always shown. */
  footer?: ReactNode;
  /** Diagnostic details under the list, revealed only when the menu is opened with Option held. */
  advancedFooter?: ReactNode;
  /** Which way the menu opens. The composer row sits at the bottom of its pane, so "up" is the default. */
  placement?: "up" | "auto";
  /** Commands listed under the values, set off by a rule. */
  actions?: { id: string; label: string; glyph?: ReactNode; onSelect: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [query, setQuery] = useState("");
  const [keep, setKeep] = useState(false);

  // Every opening starts fresh: the checkbox is a decision about this one choice, not a sticky toggle.
  useEffect(() => {
    if (open) {
      setKeep(false);
      setQuery("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const filtering = filterPlaceholder !== undefined && options.length > FILTER_THRESHOLD;
  const needles = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown =
    filtering && needles.length > 0
      ? options.filter((option) => {
          const row = `${option.label} ${option.hint ?? ""} ${option.value}`.toLowerCase();
          return needles.every((needle) => row.includes(needle));
        })
      : options;

  return (
    <Popover open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
      <div className="sv-chip-box">
        <PopoverTrigger asChild>
          <button
            type="button"
            className="sv-chip"
            title={title}
            disabled={disabled}
            data-state={open ? "open" : "closed"}
            style={open ? { background: "var(--bg-hover)" } : undefined}
            onClick={(e) => {
              if (!open) setAdvanced(e.altKey);
            }}
          >
            <span className="sv-chip-glyph">{glyph}</span>
            {label ? <span className="sv-chip-label">{label}</span> : null}
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </PopoverTrigger>
      </div>

      <PopoverContent
        side={placement === "up" ? "top" : "bottom"}
        align="start"
        sideOffset={6}
        collisionPadding={8}
        data-slot="select-content"
        className="flex flex-col overflow-hidden p-1.5"
        style={{
          width: menuWidth,
          maxWidth: "calc(100vw - 16px)",
          fontFamily: "var(--chat-font)",
        }}
        onOpenAutoFocus={(e) => {
          if (!filtering) e.preventDefault();
        }}
      >
        {filtering ? (
          <div className="mb-1.5 border-b border-border pb-1.5">
            <div className="relative flex w-full items-center">
              <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden="true" />
              <Input
                type="text"
                autoFocus
                value={query}
                placeholder={filterPlaceholder}
                className="h-8 pl-8 pr-2.5 text-[length:var(--ui-fs,12.5px)] shadow-none"
                onChange={(e) => setQuery(e.target.value)}
                onMouseDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                  if (e.key === "Enter" && shown.length > 0) {
                    onPick(shown[0].value, keep);
                    setOpen(false);
                  }
                }}
              />
            </div>
          </div>
        ) : null}

        <div className="max-h-[min(460px,calc(100vh-160px))] min-h-0 space-y-0.5 overflow-y-auto overscroll-contain">
          {shown.map((option) => {
            const selected = option.value === value;
            return (
              <div
                key={option.value}
                role="option"
                data-slot="select-item"
                aria-selected={selected}
                className={cn(
                  "flex cursor-pointer select-none flex-col items-stretch gap-1 rounded-md px-2.5 py-2 text-[length:calc(var(--ui-fs,12.5px)+0.5px)] leading-snug transition-colors",
                  selected
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                    : "text-popover-foreground hover:bg-accent hover:text-accent-foreground",
                )}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(option.value, keep);
                  setOpen(false);
                }}
              >
                <span className="flex items-center gap-2.5">
                  {option.glyph ? (
                    <span className="grid w-5 flex-none place-items-center text-muted-foreground">
                      {option.glyph}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {(option.tag || option.value === defaultValue || selected) && (
                    <span className="ml-auto flex shrink-0 items-center gap-1.5">
                      {option.tag ? (
                        <Badge variant="outline" className="px-1.5 py-0.5 text-[11px] font-normal">
                          {option.tag}
                        </Badge>
                      ) : null}
                      {option.value === defaultValue ? (
                        <Badge variant="outline" className="px-1.5 py-0.5 text-[11px] font-normal">
                          {defaultLabel}
                        </Badge>
                      ) : null}
                      {selected ? <Check className="size-4 shrink-0 text-primary" aria-hidden="true" /> : null}
                    </span>
                  )}
                </span>
                {option.hint ? (
                  <span
                    className="break-words text-[length:calc(var(--ui-fs,12.5px)-0.5px)] font-normal leading-relaxed text-muted-foreground"
                    style={{ paddingLeft: option.glyph ? 30 : 0 }}
                  >
                    {option.hint}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        {actions?.length ? (
          <>
            <Separator className="my-1.5" />
            <div role="group" className="space-y-0.5">
              {actions.map((action) => (
                <div
                  key={action.id}
                  role="menuitem"
                  className="sv-chip-action flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-[length:calc(var(--ui-fs,12.5px)+0.5px)] text-popover-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setOpen(false);
                    action.onSelect();
                  }}
                >
                  {action.glyph ? (
                    <span className="grid w-5 flex-none place-items-center text-muted-foreground">
                      {action.glyph}
                    </span>
                  ) : null}
                  {action.label}
                </div>
              ))}
            </div>
          </>
        ) : null}

        {footer}
        {advanced && advancedFooter}

        {keepLabel ? (
          <>
            <Separator className="my-1.5" />
            <label
              className="flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-[length:var(--ui-fs,12.5px)] text-muted-foreground transition-colors hover:bg-accent/50 hover:text-popover-foreground"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <Checkbox
                checked={keep}
                onCheckedChange={(next) => {
                  const checked = next === true;
                  setKeep(checked);
                  if (checked) onKeepCurrent?.(value);
                }}
              />
              <span>{keepLabel}</span>
            </label>
          </>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
