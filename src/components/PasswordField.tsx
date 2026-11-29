//! Password input with a trailing reveal toggle, shared by every panel that asks for a password.
//! The revealed state is local and resets whenever the field unmounts, so a password is never left
//! visible after the panel closes.

import { useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useT } from "../i18n";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function PasswordField({
  value,
  placeholder,
  autoFocus,
  disabled,
  ariaLabel,
  onChange,
  onKeyDown,
  wrapStyle,
  inputStyle,
  actions,
  showLabel,
  hideLabel,
}: {
  value: string;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  wrapStyle?: React.CSSProperties;
  inputStyle?: React.CSSProperties;
  /** Optional action next to the reveal button, such as copying the current value. */
  actions?: ReactNode;
  showLabel?: string;
  hideLabel?: string;
}) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const revealLabel = shown ? hideLabel ?? t("connect.hidePassword") : showLabel ?? t("connect.showPassword");
  return (
    <div className="relative" style={wrapStyle}>
      <Input
        type={shown ? "text" : "password"}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        className={cn(actions ? "pr-16" : "pr-8")}
        style={inputStyle}
      />
      {actions && (
        <div className="absolute inset-y-0 right-8 flex items-center">
          {actions}
        </div>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        disabled={disabled}
        onClick={() => setShown((v) => !v)}
        title={revealLabel}
        aria-label={revealLabel}
        className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
      >
        {shown ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
      </Button>
    </div>
  );
}

export default PasswordField;
