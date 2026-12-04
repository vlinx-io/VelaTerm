//! Generic form modal that renders inputs from field definitions for creating groups/sessions, renaming, and similar actions.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { normalizeArgDashes } from "../args";
import { useT } from "../i18n";
import { Backdrop } from "./Backdrop";
import { Field, FieldStack } from "./Field";
import Select from "./Select";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";

export interface FormRenderContext {
  values: Record<string, string>;
  changeValues: (changes: Record<string, string>) => void;
  disabled: boolean;
}

export interface FieldDef {
  key: string;
  label: string;
  placeholder?: string;
  render?: (value: string, onChange: (value: string) => void, context: FormRenderContext) => ReactNode;
  /** Use a group wrapper when a custom renderer contains separately labeled controls. */
  renderContainer?: "group";
  required?: boolean;
  autoFocus?: boolean;
  /** When provided, render a select whose option value is submitted; an empty string is a valid Default option. */
  select?: { value: string; label: string }[];
  /** In select mode, append a Custom… option that reveals a text field; values outside the options enter this mode automatically. */
  allowCustom?: boolean;
  /** Text input by default; checkbox renders a toggle and hidden retains a dependent draft value. */
  type?: "text" | "checkbox" | "hidden";
  /** Value written when a checkbox is checked (default "1"), mapping binary semantics to a concrete string such as "skip". */
  checkedValue?: string;
  /** Value written when a checkbox is unchecked (default ""). */
  uncheckedValue?: string;
  /** Optional supporting text below a checkbox. */
  hint?: string;
  /** For text fields, restore `—`/`–` to `--` on submit so macOS Smart Punctuation cannot corrupt launch arguments. */
  normalizeDashes?: boolean;
}

/** Sentinel value for Custom… in a <select>; it cannot collide with a real shell path. */
const CUSTOM_SENTINEL = "\u0000__custom__";

/** Select field with options and an optional Custom… text-entry fallback. */
function SelectField({
  field,
  value,
  onChange,
  disabled,
}: {
  field: FieldDef;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  const opts = field.select ?? [];
  const known = opts.some((o) => o.value === value);
  // A non-empty initial value outside the options enters custom mode and populates the text field.
  const [custom, setCustom] = useState(field.allowCustom === true && !known && value !== "");

  return (
    <>
      <Select
        disabled={disabled}
        value={custom ? CUSTOM_SENTINEL : value}
        onChange={(v) => {
          if (v === CUSTOM_SENTINEL) {
            setCustom(true);
          } else {
            setCustom(false);
            onChange(v);
          }
        }}
        options={[
          ...opts,
          ...(field.allowCustom
            ? [{ value: CUSTOM_SENTINEL, label: t("form.customOption"), separatorBefore: true }]
            : []),
        ]}
        width="100%"
        ariaLabel={field.label}
      />
      {custom && (
        <Input
          disabled={disabled}
          className="mt-1.5"
          autoCapitalize="none"
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </>
  );
}

export function FormModal({
  title,
  description,
  fields,
  initial,
  submitLabel,
  submittingLabel,
  onSubmit,
  onCancel,
  onCancelSubmit,
  validate,
  formatSubmitError,
  onValuesChange,
  width = 380,
  secondaryAction,
  submitDisabled = false,
  busy: externalBusy = false,
  error: externalError,
}: {
  title: string;
  description?: string;
  fields: FieldDef[];
  initial?: Record<string, string>;
  submitLabel?: string;
  submittingLabel?: string;
  onSubmit: (values: Record<string, string>) => void | Promise<void>;
  onCancel: () => void;
  /** Cancel an in-flight operation before closing; omitted operations remain non-dismissible. */
  onCancelSubmit?: () => Promise<void>;
  /** Returns an error message to show below the fields and block submission, or null when the values are valid. */
  validate?: (values: Record<string, string>) => string | null;
  /** Formats submission failures for display; the default preserves the error message. */
  formatSubmitError?: (error: unknown) => string;
  /** Persist presentation drafts, for example in a recoverable dialog URL. */
  onValuesChange?: (values: Record<string, string>) => void;
  /** Optional wider form layout, still constrained to the viewport. */
  width?: number | string;
  /** Leading footer action, disabled together with the form during submission. */
  secondaryAction?: { label: string; onClick: () => void; danger?: boolean };
  /** Disable submission while prerequisite data is loading without blocking dismissal. */
  submitDisabled?: boolean;
  /** Caller-owned operation in progress: the form is disabled and cannot be dismissed. */
  busy?: boolean;
  /** Caller-owned error shown below the fields when there is no validation or submission error. */
  error?: string;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDivElement>(null);
  const descriptionId = useId();
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const f of fields) v[f.key] = initial?.[f.key] ?? "";
    return v;
  });
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [cancelling, setCancelling] = useState(false);
  const cancellingRef = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    // Disabled submit controls can leave focus on the body while an asynchronous action runs.
    if (!externalBusy && document.activeElement === document.body) dialogRef.current?.focus();
  }, [externalBusy]);

  const changeValues = (changes: Record<string, string>) => {
    if (submittingRef.current || cancellingRef.current || externalBusy) return;
    setSubmitError(null);
    const next = { ...values, ...changes };
    setValues(next);
    // A copy, so a caller that keeps or edits the object cannot change the form state.
    onValuesChange?.({ ...next });
  };
  const changeValue = (key: string, value: string) => changeValues({ [key]: value });
  const cancel = () => {
    if (cancellingRef.current || externalBusy) return;
    if (!submittingRef.current) { onCancel(); return; }
    if (!onCancelSubmit) return;
    cancellingRef.current = true;
    setCancelling(true);
    setSubmitError(null);
    void onCancelSubmit().then(onCancel).catch(e => {
      setSubmitError(formatSubmitError ? formatSubmitError(e) : e instanceof Error ? e.message : String(e));
    }).finally(() => {
      cancellingRef.current = false;
      setCancelling(false);
    });
  };

  const validationError = validate?.(values) ?? null;
  const error = validationError ?? submitError ?? (externalError || null);
  const busy = submitting || cancelling || externalBusy;
  const canSubmit = !submitDisabled && !busy && !validationError && fields.every(
    (f) => !f.required || (values[f.key] ?? "").trim().length > 0,
  );

  const submit = async () => {
    if (!canSubmit || submittingRef.current || cancellingRef.current) return;
    // On submit, restore long dashes to `--` in fields marked normalizeDashes, such as launch arguments.
    const out: Record<string, string> = { ...values };
    for (const f of fields) {
      if (f.normalizeDashes) out[f.key] = normalizeArgDashes(out[f.key] ?? "");
    }
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(out);
    } catch (e) {
      if (!cancellingRef.current) setSubmitError(formatSubmitError ? formatSubmitError(e) : e instanceof Error ? e.message : String(e));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Backdrop onClose={cancel}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-describedby={description ? descriptionId : undefined}
        aria-busy={busy}
        className="flex flex-col gap-3.5 max-w-[calc(100vw-32px)] max-h-[calc(100dvh-32px)] overflow-y-auto rounded-lg border border-border bg-card p-5 text-card-foreground shadow-[var(--sh-shadow-md)] outline-none"
        style={{ width }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.defaultPrevented) return;
          if (e.key === "Tab") {
            const nodes = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]') ?? []);
            const first = nodes[0], last = nodes[nodes.length - 1];
            if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
              e.preventDefault(); (last ?? dialogRef.current)?.focus();
            } else if (!e.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) {
              e.preventDefault(); (first ?? dialogRef.current)?.focus();
            }
          }
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229 &&
            !(e.target as HTMLElement).closest("button, textarea, a")
          ) {
            e.preventDefault();
            void submit();
          }
          if (e.key === "Escape" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
      >
        <div className="flex flex-col gap-1">
          <div className="text-ui-lg font-semibold leading-snug tracking-tight text-foreground">
            {title}
          </div>
          {description && (
            <p id={descriptionId} className="m-0 text-ui-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          )}
        </div>

        <FieldStack>
          {fields.map((f) => {
            if (f.type === "hidden") return null;
            if (f.type === "checkbox") {
              const on = f.checkedValue ?? "1";
              const checked = values[f.key] === on;
              return (
                <div key={f.key} className="flex flex-col gap-1">
                  <label className="flex items-center gap-2 text-ui text-foreground cursor-pointer select-none">
                    <Checkbox
                      disabled={busy}
                      checked={checked}
                      onCheckedChange={(next) =>
                        changeValue(f.key, next === true ? on : f.uncheckedValue ?? "")
                      }
                    />
                    <span>{f.label}</span>
                  </label>
                  {f.hint && (
                    <div className="ml-6 text-ui-xs leading-relaxed text-muted-foreground">
                      {f.hint}
                    </div>
                  )}
                </div>
              );
            }
            if (f.render && f.renderContainer === "group") return <div key={f.key} role="group" aria-label={f.label || undefined}>
              <Field as="div" label={f.label} required={f.required}>
                {f.render(values[f.key], v => changeValue(f.key, v), { values, changeValues, disabled: busy })}
              </Field>
            </div>;
            if (f.render) return <Field key={f.key} as="div" label={f.label} required={f.required}>
              {f.render(values[f.key], v => changeValue(f.key, v), { values, changeValues, disabled: busy })}
            </Field>;
            return (
              <Field key={f.key} label={f.label} required={f.required}>
                {f.select ? (
                  <SelectField
                    field={f}
                    value={values[f.key]}
                    disabled={busy}
                    onChange={(v) => changeValue(f.key, v)}
                  />
                ) : (
                <Input
                  disabled={busy}
                  autoCapitalize="none"
                  placeholder={f.placeholder}
                  autoFocus={f.autoFocus}
                  value={values[f.key]}
                  onChange={(e) =>
                    changeValue(f.key, e.target.value)
                  }
                />
                )}
              </Field>
            );
          })}
        </FieldStack>

        {error && (
          <Alert variant="destructive" className="whitespace-pre-wrap break-words py-2 text-ui-sm">
            {error}
          </Alert>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          {secondaryAction && (
            <Button
              type="button"
              variant={secondaryAction.danger ? "destructive-outline" : "outline"}
              disabled={busy}
              className="mr-auto"
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={cancel}
            disabled={externalBusy || cancelling || (submitting && !onCancelSubmit)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={() => void submit()}
            disabled={!canSubmit}
          >
            {submitting && submittingLabel ? <span role="status">{submittingLabel}</span> : externalBusy ? t("common.loading") : submitLabel ?? t("common.confirm")}
          </Button>
        </div>
      </div>
    </Backdrop>
  );
}
