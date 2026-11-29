//! Editable combo box composed from shadcn/ui primitives (`Popover`, `Input`, `Button`):
//! a text field paired with a filterable option list, for choices usually picked from a list
//! that can occasionally be typed freely.

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SelectOption } from "./Select";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "./ui/popover";

function labelOf<T extends string>(value: T, options: SelectOption<T>[]): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export default function Combo<T extends string>({
  value,
  onChange,
  onCommit,
  options,
  allowCustom = false,
  width = 160,
  menuWidth,
  align = "left",
  placeholder,
  disabled,
  title,
  ariaLabel,
  mono = false,
}: {
  value: T;
  /** Every committed value, and every keystroke while `allowCustom` is on. */
  onChange: (v: T) => void;
  /** A committed value only, so a caller can remember a choice without remembering a half-typed prefix. */
  onCommit?: (v: T) => void;
  options: SelectOption<T>[];
  /** Whether text matching no option is a value the caller can use (a model, an effort level). */
  allowCustom?: boolean;
  /** Trigger width. Pass "100%" to fill a flex row. */
  width?: number | string;
  /** Popup width when it should not track the trigger. */
  menuWidth?: number | string;
  /** Which edge the popup lines up with. */
  align?: "left" | "right";
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  /** Monospace text, for values that are identifiers rather than prose. */
  mono?: boolean;
  /** Retained for caller compatibility; Popover always portals to body via Radix Portal. */
  menuPortal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Whether the text in the field is a search phrase rather than the committed value.
  const [filtering, setFiltering] = useState(false);
  const [text, setText] = useState(() => (value === "" ? "" : labelOf(value, options)));
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  // An empty value means "not set" and shows the placeholder; anything else shows its option label.
  const display = value === "" ? "" : labelOf(value, options);
  useEffect(() => {
    if (!open) setText(display);
  }, [display, open]);

  // The list narrows only while the field is being searched. Opening it shows everything.
  const needle = filtering && open ? text.trim().toLowerCase() : "";
  const shown = needle
    ? options.filter(
        (option) =>
          option.label.toLowerCase().includes(needle) ||
          option.value.toLowerCase().includes(needle) ||
          (option.hint ?? "").toLowerCase().includes(needle),
      )
    : options;

  // An open field with nothing to show renders no panel at all.
  const expanded = open && shown.length > 0;

  const commit = (next: T, label: string) => {
    setOpen(false);
    setFiltering(false);
    setText(label);
    if (next !== value) onChange(next);
    onCommit?.(next);
  };

  const commitText = () => {
    const raw = text.trim();
    const match = options.find(
      (option) => option.value === raw || option.label.toLowerCase() === raw.toLowerCase(),
    );
    if (match) {
      commit(match.value, match.label);
      return;
    }
    if (allowCustom) {
      commit(raw as T, raw);
      return;
    }
    setText(display);
    setFiltering(false);
    setOpen(false);
  };

  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < shown.length; i += dir) {
      if (!shown[i].disabled) return i;
    }
    return from;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault();
      setText(display);
      setFiltering(false);
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const from = active < 0 ? (e.key === "ArrowDown" ? -1 : shown.length) : active;
      setActive(step(from, e.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && shown[active]) commit(shown[active].value, shown[active].label);
      else commitText();
      return;
    }
    if (e.key === "Tab" && (open || allowCustom)) commitText();
  };

  useLayoutEffect(() => {
    if (!expanded || active < 0) return;
    const row = listRef.current?.children[active] as HTMLElement | undefined;
    const list = listRef.current;
    if (!row || !list) return;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }, [expanded, active]);

  const popupStyle: React.CSSProperties = {
    width: menuWidth ?? "var(--radix-popover-trigger-width)",
    minWidth: menuWidth ? undefined : "max(var(--radix-popover-trigger-width), 8rem)",
    maxWidth: "calc(100vw - 16px)",
  };

  return (
    <Popover
      open={expanded}
      onOpenChange={(next) => {
        if (!next) setOpen(false);
      }}
    >
      <PopoverAnchor asChild>
        <div
          ref={boxRef}
          className="relative flex min-w-0 items-center"
          style={{
            width,
            flex: width === "100%" ? 1 : undefined,
          }}
        >
          <Input
            ref={inputRef}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={expanded}
            aria-controls={expanded ? listId : undefined}
            aria-label={ariaLabel}
            title={title}
            disabled={disabled}
            value={text}
            placeholder={placeholder}
            spellCheck={false}
            autoComplete="off"
            onClick={() => {
              if (!disabled) setOpen(true);
            }}
            onChange={(e) => {
              const next = e.target.value;
              setText(next);
              setOpen(true);
              setFiltering(true);
              setActive(-1);
              if (allowCustom) onChange(next as T);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => {
              setFiltering(false);
              setOpen(true);
              inputRef.current?.select();
            }}
            onBlur={(e) => {
              if (!boxRef.current?.contains(e.relatedTarget as Node | null)) commitText();
            }}
            className={cn(
              options.length > 0 && "pr-7",
              mono && "font-[family-name:var(--font-mono)]",
              expanded && "border-primary ring-[3px] ring-ring/40",
            )}
          />
          {options.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              tabIndex={-1}
              aria-hidden="true"
              disabled={disabled}
              className="absolute right-1 text-muted-foreground hover:bg-transparent"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (disabled) return;
                if (open) setOpen(false);
                else {
                  inputRef.current?.focus();
                  setOpen(true);
                }
              }}
            >
              <ChevronDown className="size-3.5" />
            </Button>
          )}
        </div>
      </PopoverAnchor>

      <PopoverContent
        align={align === "right" ? "end" : "start"}
        sideOffset={4}
        collisionPadding={8}
        data-slot="combo-content"
        style={popupStyle}
        className="p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (boxRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="max-h-[260px] overflow-y-auto overscroll-contain"
        >
          {shown.map((option, i) => {
            const selected = option.value === value;
            const hot = i === active && !option.disabled;
            return (
              <div
                key={option.value || `_${i}`}
                role="option"
                data-slot="select-item"
                aria-selected={selected}
                aria-disabled={option.disabled || undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => !option.disabled && commit(option.value, option.label)}
                onMouseEnter={() => !option.disabled && setActive(i)}
                className={cn(
                  "flex select-none items-center gap-1.5 rounded-sm px-2 py-1.5 text-[length:var(--ui-fs,12.5px)] transition-colors",
                  mono && "font-[family-name:var(--font-mono)]",
                  option.disabled ? "cursor-default opacity-45" : "cursor-pointer",
                  selected
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                    : hot
                      ? "bg-accent text-accent-foreground"
                      : "text-popover-foreground",
                )}
              >
                {option.icon}
                <span className="flex-1 truncate">{option.label}</span>
                {option.hint && (
                  <span className="flex-none text-[11.5px] text-muted-foreground">{option.hint}</span>
                )}
                {selected && <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
