//! Shared numeric stepper for font size, line height, and letter spacing controls.
//! Reused by SettingsModal and the pane-header typography popover.

import { Button } from "../../components/ui/button";
import { useT } from "../../i18n";

export function FontSizeStepper({
  value,
  onChange,
  min,
  max,
  defaultValue,
  auto,
  autoVar = "--ui-fs",
  stepSize = 0.5,
  unit = "px",
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  defaultValue: number;
  /** When true, null follows the automatic default and displays the resolved value. */
  auto?: boolean;
  /** CSS variable on documentElement holding the value currently in effect while the setting is automatic. */
  autoVar?: string;
  stepSize?: number;
  unit?: string;
  label?: string;
}) {
  const t = useT();
  const resolveAuto = () => {
    if (!auto) return defaultValue;
    const computed = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(autoVar));
    return Number.isFinite(computed) ? computed : defaultValue;
  };
  const effectiveDefault = resolveAuto();
  const display = `${value ?? effectiveDefault}${unit}`;
  const step = (d: number) => {
    // Stepping out of automatic starts from what is on screen rather than jumping to the fallback.
    const base = value ?? resolveAuto();
    onChange(Math.max(min, Math.min(max, Math.round((base + d * stepSize) * 10) / 10)));
  };
  // Automatic values reset to null; terminal size resets to its explicit default.
  const reset = () => onChange(auto ? null : defaultValue);
  return (
    <div role={label ? "group" : undefined} aria-label={label} className="flex shrink-0 items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={() => step(-1)}
        title={t("settings.fontSmaller")}
        aria-label={t("settings.fontSmaller")}
      >
        −
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={reset}
        title={t("settings.fontReset")}
        className="min-w-[60px] whitespace-nowrap tabular-nums"
      >
        {display}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        onClick={() => step(1)}
        title={t("settings.fontLarger")}
        aria-label={t("settings.fontLarger")}
      >
        +
      </Button>
    </div>
  );
}
