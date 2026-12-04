//! Shared dropdown for fixed single-choice and multiple-choice controls, composed from shadcn/ui
//! primitives (`Popover`, `Button`, `Input`, `Checkbox`, `Badge`, `Separator`).
//!
//! Scope: values chosen from a fixed list, committed on click. Multi-select keeps the menu open.
//! Long lists can opt into a filter box at the top of the popup (`searchable`); typing narrows the rows
//! by label, and the arrow keys and Enter keep working from inside the box. A list that also accepts a
//! value outside `options` (a font family the OS enumeration missed) passes `customEntry`, which turns
//! the typed filter text into a row of its own instead of a separate "Custom…" mode.
//! Controls that also accept free text (the model field) or that carry submenus
//! (right-click menus, which belong to ContextMenu) are not this component's job.

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Separator } from "./ui/separator";

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  /** Optional leading glyph, e.g. the agent icons in the agents panel. */
  icon?: React.ReactNode;
  /** Dimmed trailing text, e.g. a shell's path next to its name. */
  hint?: string;
  /** Secondary line drawn beneath the label, e.g. a model description. */
  description?: string;
  /** Compact trailing status badge on the main row line, e.g. "Default". */
  tag?: string;
  disabled?: boolean;
  /** Draws a rule above this row, for lists that fall into groups (built-in kinds vs saved presets). */
  separatorBefore?: boolean;
  /** Optional 0-based nesting level for hierarchical lists; applied only in the unfiltered popup list. */
  indent?: number;
};

/** Trigger metrics. `sm` suits dense settings rows, `md` suits dialog form fields. */
const SIZES = {
  sm: {
    height: 30,
    fontSize: "var(--ui-fs-sm)",
    subFontSize: "var(--ui-fs-xs)",
    descFontSize: "var(--ui-fs-xs)",
    padding: "5px 9px",
    rowPadding: "6px 9px",
  },
  md: {
    height: 36,
    fontSize: "var(--ui-fs)",
    subFontSize: "var(--ui-fs-sm)",
    descFontSize: "var(--ui-fs-xs)",
    padding: "6px 11px",
    rowPadding: "7px 10px",
  },
} as const;

export type SelectSize = keyof typeof SIZES;

/** Popup panel look, exported for specialized composer/status-bar popups that share the same surface. */
export const SELECT_PANEL: React.CSSProperties = {
  position: "absolute",
  top: "calc(100% + 4px)",
  zIndex: 1250,
  maxHeight: 260,
  overflowY: "auto",
  padding: 4,
  background: "var(--sh-popover)",
  border: "1px solid var(--sh-border)",
  borderRadius: "calc(var(--sh-radius) + 2px)",
  boxShadow: "var(--sh-shadow-md)",
};

/** One row of that list. `selected` is the committed value, `active` the keyboard or hover highlight. */
export function selectRowStyle(
  selected: boolean,
  active: boolean,
  size: SelectSize = "md",
  mono = false,
): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: SIZES[size].rowPadding,
    borderRadius: "calc(var(--sh-radius) - 1px)",
    cursor: "pointer",
    fontFamily: mono ? "var(--font-mono)" : "inherit",
    fontSize: SIZES[size].fontSize,
    fontWeight: selected ? 500 : undefined,
    color: selected ? "var(--accent)" : "var(--sh-popover-foreground)",
    background: selected ? "var(--accent-soft)" : active ? "var(--sh-accent)" : "transparent",
  };
}

/** Anchors a portaled popup to its trigger and keeps it inside the viewport, flipping above when the
 * space below is tighter. Retained for specialized callers that cannot use Radix Popover directly. */
export function useMenuPosition(
  anchorRef: React.RefObject<HTMLElement | null>,
  listRef: React.RefObject<HTMLElement | null>,
  open: boolean,
  enabled: boolean,
  menuWidth?: number | string,
  align: "left" | "right" = "left",
): React.CSSProperties {
  const [menuPosition, setMenuPosition] = useState<React.CSSProperties>({});
  useLayoutEffect(() => {
    if (!open || !enabled) return;
    const position = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const popupWidth = Math.min(typeof menuWidth === "number" ? menuWidth : rect.width, window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const upwards = below < 260 && above > below;
      setMenuPosition({
        position: "fixed",
        right: undefined,
        left: Math.max(8, Math.min(align === "right" ? rect.right - popupWidth : rect.left, window.innerWidth - popupWidth - 8)),
        top: upwards ? undefined : rect.bottom + 4,
        bottom: upwards ? window.innerHeight - rect.top + 4 : undefined,
        width: popupWidth,
        maxHeight: Math.max(0, Math.min(260, (upwards ? above : below) - 4)),
        minWidth: 0,
        overscrollBehavior: "contain",
      });
    };
    const onScroll = (event: Event) => {
      if (event.target !== listRef.current) position();
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [anchorRef, listRef, open, enabled, menuWidth, align]);
  return menuPosition;
}

type SelectProps<T extends string> = ({
  multiple?: false;
  value: T;
  onChange: (value: T) => void;
  /** Optional checkbox at the bottom of the popup to save the chosen value as default. */
  keepLabel?: string;
  onKeep?: (value: T) => void;
} | {
  multiple: true;
  value: T[];
  onChange: (value: T[]) => void;
  selectAllLabel?: string;
  clearLabel?: string;
}) & {
  /** Optional summary for the selected values in the collapsed trigger. */
  summary?: string;
  options: SelectOption<T>[];
  /** Trigger width. Pass "100%" to fill a flex row. */
  width?: number | string;
  /** Popup width when it should not track the trigger, e.g. long labels under a narrow button. */
  menuWidth?: number | string;
  size?: SelectSize;
  /** Monospace trigger and rows, for values that are identifiers rather than prose. */
  mono?: boolean;
  /** Which edge the popup lines up with. */
  align?: "left" | "right";
  /** Shown dimmed when no option matches the current value. */
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  /** Fixed caption sharing the trigger's box, divided by a rule (the remote panel's "Address" field). */
  leading?: string;
  /** Retained for caller compatibility; Popover always portals to body via Radix Portal. */
  menuPortal?: boolean;
  /** Commands listed under the options, divided by a rule (the New Session project list's "Import Project").
   * They are reached with the arrow keys like options; choosing one closes the popup and runs it. */
  actions?: SelectAction[];
  /** Optional footer below the option list (e.g. loading/error status and retry action). */
  footer?: React.ReactNode;
  /** Puts a filter box at the top of the popup. Typing on the closed trigger opens it with that text. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Shown in place of the rows when the filter matches nothing. */
  noMatchLabel?: string;
  /** A row after the matches that commits the trimmed filter text itself, for lists that also accept
   * values outside `options`. Only meaningful together with `searchable`. */
  customEntry?: SelectCustomEntry;
};

export type SelectCustomEntry = {
  /** Row label built from the trimmed filter text. */
  label: (query: string) => string;
  /** Optional predicate restricting when the custom row is offered for the trimmed query. */
  when?: (query: string) => boolean;
  /** Commit that text. Called only when this row is chosen. */
  onSelect: (query: string) => void;
};

export type SelectAction = { id: string; label: string; icon?: React.ReactNode; onSelect: () => void };

export default function Select<T extends string>(props: SelectProps<T>) {
  const {
    value,
    options,
    width = 160,
    menuWidth,
    size = "md",
    mono = false,
    align = "left",
    placeholder,
    disabled,
    title,
    ariaLabel,
    leading,
    summary,
    actions = [],
    footer,
    searchable = false,
    searchPlaceholder,
    noMatchLabel,
    customEntry,
  } = props;
  const multiple = props.multiple === true;
  const keepLabel = !props.multiple ? props.keepLabel : undefined;
  const onKeep = !props.multiple ? props.onKeep : undefined;
  const [query, setQuery] = useState("");
  const [keep, setKeep] = useState(false);
  const trimmedQuery = searchable ? query.trim() : "";
  const needles = trimmedQuery ? trimmedQuery.toLocaleLowerCase().split(/\s+/).filter(Boolean) : [];
  const needle = needles.join(" ");
  // Rows on screen. Keyboard indices refer to this list, not to `options`.
  const shown = needles.length
    ? options.filter((o) => {
        const row = `${o.label} ${o.hint ?? ""} ${o.description ?? ""} ${o.value}`.toLocaleLowerCase();
        return needles.every((n) => row.includes(n));
      })
    : options;
  // The typed text becomes its own row when it is not already an exact option, so a family missing from
  // the enumeration can still be chosen without a separate editing mode.
  const customShown =
    !!customEntry &&
    !!trimmedQuery &&
    (!customEntry.when || customEntry.when(trimmedQuery)) &&
    !shown.some(
      (o) =>
        o.label.toLocaleLowerCase() === trimmedQuery.toLocaleLowerCase() ||
        o.value.toLocaleLowerCase() === trimmedQuery.toLocaleLowerCase(),
    );
  const customIndex = shown.length;
  // Option rows come first, then the custom row, then the actions.
  const actionOffset = shown.length + (customShown ? 1 : 0);
  const total = actionOffset + actions.length;

  const s = SIZES[size];
  const [open, setOpen] = useState(false);
  // Keyboard focus is tracked separately from the committed value: arrow keys move the highlight and
  // only Enter commits, which is how a standard select behaves.
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLDivElement | null>(null);
  const optionsRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();

  const isOn = (o: SelectOption<T>) => (props.multiple ? props.value.includes(o.value) : o.value === props.value);
  const current = props.multiple ? undefined : options.find(isOn);
  const selected = shown.findIndex(isOn);

  // Selection changes must not move the cursor while toggling several options.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && (!wasOpen.current || !multiple)) setActive(selected);
    wasOpen.current = open;
  }, [open, selected, multiple]);

  // A new filter highlights its first match, or the custom row when nothing matches, so Enter picks
  // what the user sees at the top.
  const lastNeedle = useRef(needle);
  useEffect(() => {
    if (lastNeedle.current === needle) return;
    lastNeedle.current = needle;
    if (needle) {
      const first = shown.findIndex((o) => !o.disabled);
      setActive(first >= 0 ? first : customShown ? customIndex : -1);
    } else setActive(selected);
  }, [needle, shown, selected, customShown, customIndex]);

  useEffect(() => {
    if (!open) setQuery("");
    else {
      setKeep(false);
      if (searchable) searchRef.current?.focus();
    }
  }, [open, searchable]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  // Keep the highlighted row in view while arrowing through a list taller than the panel.
  useLayoutEffect(() => {
    if (!open || active < 0) return;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-select-index="${active}"]`);
    const list = optionsRef.current;
    if (!row || !list) return;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }, [open, active]);

  const commit = (i: number) => {
    if (disabled || !btnRef.current?.isConnected) return;
    if (customShown && i === customIndex) {
      customEntry!.onSelect(trimmedQuery);
      if (!props.multiple && keep) onKeep?.(trimmedQuery as T);
      setOpen(false);
      setQuery("");
      btnRef.current?.focus();
      return;
    }
    const action = i >= actionOffset ? actions[i - actionOffset] : undefined;
    if (action) {
      setOpen(false);
      action.onSelect();
      return;
    }
    const opt = shown[i];
    if (!opt || opt.disabled) return;
    if (props.multiple) {
      props.onChange(
        props.value.includes(opt.value)
          ? props.value.filter((v) => v !== opt.value)
          : [...props.value, opt.value],
      );
    } else {
      props.onChange(opt.value);
      if (keep) onKeep?.(opt.value);
      setOpen(false);
    }
    btnRef.current?.focus();
  };

  // Skips disabled rows so holding an arrow key never parks the highlight on an unselectable option.
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < total; i += dir) {
      if (!shown[i]?.disabled) return i;
    }
    return from;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    // Inside the filter box, Cmd/Ctrl+A, Home and End edit the text instead of the selection.
    if (open && props.multiple && !searchable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
      e.preventDefault();
      const all = options.filter((o) => !o.disabled).every((o) => props.value.includes(o.value));
      props.onChange(
        options.filter((o) => (o.disabled ? props.value.includes(o.value) : !all)).map((o) => o.value),
      );
      return;
    }
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btnRef.current?.focus();
      return;
    }
    if (e.key === "Tab") {
      if (open && searchable) {
        e.preventDefault();
        btnRef.current?.focus();
      }
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const from = active < 0 ? (e.key === "ArrowDown" ? -1 : total) : active;
      setActive(step(from, e.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      if (!open || searchable) return;
      e.preventDefault();
      setActive(e.key === "Home" ? step(-1, 1) : step(total, -1));
      return;
    }
    if (e.key === "Enter" || (e.key === " " && !(searchable && open))) {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (active >= 0) commit(active);
      return;
    }
    // A printable key on the closed trigger opens the filter already holding that character.
    if (searchable && !open && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setQuery(e.key);
      setOpen(true);
    }
  };

  const triggerText =
    summary ??
    (multiple
      ? options
          .filter((o) => (value as T[]).includes(o.value))
          .map((o) => o.label)
          .join(", ") || placeholder
      : current?.label ?? placeholder ?? value);

  const hasValue = multiple ? (value as T[]).length > 0 || !!summary : !!current;

  const triggerButton = (
    <PopoverTrigger asChild>
      <Button
        ref={btnRef}
        type="button"
        variant={leading ? "ghost" : "outline"}
        size={size === "sm" ? "sm" : "default"}
        role="combobox"
        data-slot="select-trigger"
        data-size={size === "sm" ? "sm" : "default"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onKeyDown={onKeyDown}
        className={cn(
          "w-full min-w-0 justify-between gap-1.5 font-normal",
          size === "sm" ? "px-2" : "px-2.5",
          !hasValue && "text-muted-foreground",
          mono && "font-[family-name:var(--font-mono)]",
          open && !leading && "border-primary ring-[3px] ring-ring/40",
          leading && "h-full flex-1 rounded-none border-0 shadow-none hover:bg-transparent focus-visible:ring-0",
        )}
        style={{ fontSize: s.fontSize }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-left">
          {!multiple && current?.icon}
          <span className="truncate">{triggerText}</span>
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
  );

  const popupStyle: React.CSSProperties = {
    width: menuWidth ?? "var(--radix-popover-trigger-width)",
    minWidth: menuWidth ? undefined : "max(var(--radix-popover-trigger-width), 8rem)",
    maxWidth: "calc(100vw - 16px)",
  };

  return (
    <Popover open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
      <div
        className={cn(
          "relative min-w-0",
          leading &&
            cn(
              "flex items-center overflow-hidden rounded-md border border-input bg-card shadow-xs transition-[border-color,box-shadow]",
              size === "sm" ? "h-[var(--sh-ctrl-h-sm,26px)]" : "h-[var(--sh-ctrl-h,30px)]",
              open && "border-primary ring-[3px] ring-ring/40",
            ),
        )}
        style={{
          width,
          flex: width === "100%" ? 1 : undefined,
        }}
      >
        {leading && (
          <>
            <span
              className="flex-none whitespace-nowrap px-2.5 text-muted-foreground"
              style={{ fontSize: s.fontSize }}
            >
              {leading}
            </span>
            <Separator orientation="vertical" />
          </>
        )}
        {triggerButton}
      </div>

      <PopoverContent
        ref={listRef}
        id={multiple ? undefined : listId}
        role={multiple ? undefined : "listbox"}
        aria-label={multiple ? undefined : ariaLabel}
        align={align === "right" ? "end" : "start"}
        sideOffset={4}
        collisionPadding={8}
        data-slot="select-content"
        style={popupStyle}
        className={cn(
          "flex max-h-[min(360px,calc(100vh-16px))] flex-col overflow-hidden",
          size === "sm" ? "p-1" : "p-1.5",
        )}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          if (searchable) searchRef.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          e.stopPropagation();
          setOpen(false);
          btnRef.current?.focus();
        }}
        onMouseDown={(e) => {
          const target = e.target as HTMLElement | null;
          if (
            target !== searchRef.current &&
            !target?.closest(".vlx-select-keep, .vlx-select-footer, [data-slot='checkbox']")
          ) {
            e.preventDefault();
          }
        }}
        onClick={(e) => {
          // A wrapping <label> would otherwise forward a portaled row click on to the trigger button
          // as a second activation, reopening the popup right after closing.
          e.stopPropagation();
          const target = e.target as HTMLElement | null;
          if (!target?.closest(".vlx-select-keep, .vlx-select-footer, [data-slot='checkbox'], button, input")) {
            e.preventDefault();
          }
        }}
      >
        {searchable && (
          <div role="presentation" className="mb-1 flex items-center border-b border-border pb-1">
            <div className="relative flex w-full items-center">
              <Search className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" aria-hidden="true" />
              <Input
                ref={searchRef}
                type="text"
                value={query}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder ?? ariaLabel}
                aria-controls={listId}
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                className={cn(
                  size === "sm" && "h-7",
                  "pl-7 pr-2 shadow-none",
                  mono && "font-[family-name:var(--font-mono)]",
                )}
                style={{ fontSize: s.fontSize }}
              />
            </div>
          </div>
        )}

        {props.multiple && (props.selectAllLabel || props.clearLabel) && (
          <div
            role="presentation"
            className="mb-1 flex items-center justify-between gap-2 border-b border-border px-2 pb-1.5 pt-0.5"
          >
            <span
              className="text-muted-foreground tabular-nums"
              style={{ fontSize: s.subFontSize }}
            >
              {`${options.filter((o) => props.value.includes(o.value)).length} / ${options.length}`}
            </span>
            <div className="flex items-center gap-1">
              {props.selectAllLabel && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-6 px-2 font-medium text-primary hover:bg-[var(--accent-soft)] hover:text-primary"
                  onClick={() =>
                    props.onChange(
                      options
                        .filter((o) => !o.disabled || props.value.includes(o.value))
                        .map((o) => o.value),
                    )
                  }
                >
                  {props.selectAllLabel}
                </Button>
              )}
              {props.clearLabel && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-6 px-2 font-normal text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    props.onChange(
                      options
                        .filter((o) => o.disabled && props.value.includes(o.value))
                        .map((o) => o.value),
                    )
                  }
                >
                  {props.clearLabel}
                </Button>
              )}
            </div>
          </div>
        )}

        <div
          ref={optionsRef}
          id={multiple ? listId : undefined}
          role={multiple ? "listbox" : undefined}
          aria-label={multiple ? ariaLabel : undefined}
          aria-multiselectable={multiple || undefined}
          className={cn(
            "relative flex-1 overflow-y-auto overscroll-contain",
            size === "sm" ? "max-h-[260px]" : "max-h-[280px]",
          )}
        >
          {needle && !shown.length && noMatchLabel && !customShown && (
            <div
              role="presentation"
              className="px-2 py-2 text-center text-muted-foreground"
              style={{ fontSize: s.fontSize }}
            >
              {noMatchLabel}
            </div>
          )}

          {shown.map((opt, i) => {
            const on = isOn(opt);
            const hot = i === active && !opt.disabled;
            const indentLeft = opt.indent && !needle ? 8 + Math.min(opt.indent, 5) * 12 : undefined;
            const mainRow = (
              <>
                {multiple && (
                  <Checkbox
                    checked={on}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="pointer-events-none"
                  />
                )}
                {opt.description && opt.icon ? (
                  <span className="inline-flex w-[18px] flex-none items-center justify-center">
                    {opt.icon}
                  </span>
                ) : (
                  opt.icon
                )}
                <span className="flex-1 truncate">{opt.label}</span>
                {opt.tag && (
                  <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-ui-2xs font-normal">
                    {opt.tag}
                  </Badge>
                )}
                {opt.hint && (
                  <span
                    className="flex-none text-muted-foreground tabular-nums"
                    style={{ fontSize: s.subFontSize }}
                  >
                    {opt.hint}
                  </span>
                )}
                {!multiple && on && <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />}
              </>
            );
            return (
              <div key={opt.value || `_${i}`}>
                {opt.separatorBefore && <Separator className="my-1" />}
                <div
                  role="option"
                  id={`${listId}-${i}`}
                  data-slot="select-item"
                  data-select-index={i}
                  aria-selected={on}
                  aria-disabled={opt.disabled || undefined}
                  onClick={() => commit(i)}
                  onMouseEnter={() => !opt.disabled && setActive(i)}
                  className={cn(
                    "flex select-none items-center gap-2 rounded-sm transition-colors",
                    size === "sm" ? "px-2 py-1.5" : "px-2.5 py-1.5",
                    mono && "font-[family-name:var(--font-mono)]",
                    opt.description && "flex-col items-stretch gap-0.5",
                    opt.disabled ? "cursor-default opacity-45" : "cursor-pointer",
                    multiple
                      ? hot
                        ? "bg-accent text-accent-foreground"
                        : on
                          ? "font-medium text-popover-foreground"
                          : "text-popover-foreground"
                      : on
                        ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                        : hot
                          ? "bg-accent text-accent-foreground"
                          : "text-popover-foreground",
                  )}
                  style={{
                    fontSize: s.fontSize,
                    paddingLeft: indentLeft,
                  }}
                >
                  {opt.description ? (
                    <>
                      <span className="flex w-full items-center gap-1.5">{mainRow}</span>
                      <span
                        className="break-words leading-snug text-muted-foreground"
                        style={{
                          fontSize: s.descFontSize,
                          paddingLeft: (opt.icon ? 24 : 0) + (multiple ? 22 : 0),
                        }}
                      >
                        {opt.description}
                      </span>
                    </>
                  ) : (
                    mainRow
                  )}
                </div>
              </div>
            );
          })}

          {customShown && (
            <>
              <Separator className="my-1" />
              <div
                role="option"
                id={`${listId}-${customIndex}`}
                data-slot="select-item"
                data-select-index={customIndex}
                aria-selected={false}
                onClick={() => commit(customIndex)}
                onMouseEnter={() => setActive(customIndex)}
                className={cn(
                  "flex cursor-pointer select-none items-center gap-1.5 rounded-sm text-muted-foreground transition-colors",
                  size === "sm" ? "px-2 py-1" : "px-2 py-1.5",
                  mono && "font-[family-name:var(--font-mono)]",
                  active === customIndex && "bg-accent text-accent-foreground",
                )}
                style={{ fontSize: s.fontSize }}
              >
                <span className="flex-1 truncate">{customEntry!.label(trimmedQuery)}</span>
              </div>
            </>
          )}
        </div>

        {actions.length > 0 && (
          <div role="group" className="mt-1 flex-none border-t border-border pt-1">
            {actions.map((action, k) => {
              const i = actionOffset + k;
              return (
                <div
                  key={action.id}
                  role="option"
                  id={`${listId}-${i}`}
                  data-slot="select-item"
                  data-select-index={i}
                  aria-selected={false}
                  onClick={() => commit(i)}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "flex cursor-pointer select-none items-center gap-1.5 rounded-sm text-muted-foreground transition-colors",
                    size === "sm" ? "px-2 py-1" : "px-2 py-1.5",
                    i === active && "bg-accent text-accent-foreground",
                  )}
                  style={{ fontSize: s.fontSize }}
                >
                  {action.icon}
                  <span className="flex-1 truncate">{action.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {footer && (
          <div className="vlx-select-footer mt-1 flex-none border-t border-border pt-1">
            {footer}
          </div>
        )}

        {keepLabel && (
          <label
            className="vlx-select-keep mt-1 flex flex-none cursor-pointer select-none items-center gap-2 border-t border-border px-2 py-1.5 text-muted-foreground"
            style={{ fontSize: s.subFontSize }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <Checkbox
              checked={keep}
              onCheckedChange={(next) => {
                const checked = next === true;
                setKeep(checked);
                if (checked && !props.multiple) onKeep?.(props.value);
              }}
            />
            <span>{keepLabel}</span>
          </label>
        )}
      </PopoverContent>
    </Popover>
  );
}
