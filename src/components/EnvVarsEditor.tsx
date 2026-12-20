//! Key/value environment variable editor shared across Settings -> Agents, New Agent Session, and Edit Session (#82).
//!
//! Validates POSIX variable names and blocks protected host/runtime variables (VLX_*, PATH, TERM, etc.).
//! An empty value explicitly unsets (`env_remove`) an inherited shell variable at launch time.

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "../i18n";
import { Icons } from "./Icons";

const PROTECTED_EXACT = new Set([
  "PATH",
  "TERM",
  "HOME",
  "USER",
  "USERNAME",
  "SHELL",
  "LANG",
  "LC_ALL",
  "LD_PRELOAD",
  "LD_LIBRARY_PATH",
  "TMPDIR",
  "TEMP",
  "TMP",
  "COMSPEC",
  "SYSTEMROOT",
]);

export function isProtectedEnvKey(key: string): boolean {
  const upper = key.trim().toUpperCase();
  return upper.startsWith("VLX_") || upper.startsWith("DYLD_") || PROTECTED_EXACT.has(upper);
}

export function isValidEnvKey(key: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key.trim());
}

export function parseEnvJsonString(raw: string | null | undefined): Record<string, string> {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeEnvMapToJson(map: Record<string, string>): string {
  const entries = Object.entries(map).filter(([k]) => isValidEnvKey(k) && !isProtectedEnvKey(k));
  if (entries.length === 0) return "";
  entries.sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
}

export interface EnvVarsEditorProps {
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  ariaLabelPrefix?: string;
}

interface DraftRow {
  id: number;
  key: string;
  value: string;
}

function mapToRows(map: Record<string, string>, startId: number): DraftRow[] {
  return Object.entries(map).map(([key, value], idx) => ({ id: startId + idx, key, value }));
}

export function EnvVarsEditor({ value, onChange, ariaLabelPrefix }: EnvVarsEditorProps) {
  const t = useT();
  const [nextId, setNextId] = useState(() => Object.keys(value).length + 1);
  const [rows, setRows] = useState<DraftRow[]>(() => mapToRows(value, 1));
  const [error, setError] = useState<string | null>(null);

  const commitRows = (updated: DraftRow[]) => {
    setRows(updated);
    const out: Record<string, string> = {};
    let firstErr: string | null = null;
    for (const row of updated) {
      const k = row.key.trim();
      if (!k) continue;
      if (!isValidEnvKey(k)) {
        firstErr = firstErr ?? t("envVars.invalidKey", k);
        continue;
      }
      if (isProtectedEnvKey(k)) {
        firstErr = firstErr ?? t("envVars.protectedKey", k);
        continue;
      }
      out[k] = row.value.replace(/[\r\n\0]/g, "");
    }
    setError(firstErr);
    onChange(out);
  };

  const addRow = () => {
    const id = nextId;
    setNextId(id + 1);
    setRows((prev) => [...prev, { id, key: "", value: "" }]);
  };

  const removeRow = (id: number) => {
    commitRows(rows.filter((r) => r.id !== id));
  };

  const updateRow = (id: number, patch: Partial<Pick<DraftRow, "key" | "value">>) => {
    commitRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const labelPrefix = ariaLabelPrefix ? `${ariaLabelPrefix} ` : "";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {rows.map((row) => (
        <div key={row.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Input
            type="text"
            aria-label={`${labelPrefix}${t("envVars.keyPlaceholder")}`}
            value={row.key}
            placeholder={t("envVars.keyPlaceholder")}
            spellCheck={false}
            autoCapitalize="none"
            onChange={(e) => updateRow(row.id, { key: e.target.value })}
            className="min-w-0 flex-1 font-[family-name:var(--font-mono)] text-ui-sm"
          />
          <Input
            type="text"
            aria-label={`${labelPrefix}${t("envVars.valuePlaceholder")}`}
            value={row.value}
            placeholder={t("envVars.valuePlaceholder")}
            spellCheck={false}
            autoCapitalize="none"
            onChange={(e) => updateRow(row.id, { value: e.target.value })}
            className="min-w-0 flex-1 font-[family-name:var(--font-mono)] text-ui-sm"
          />
          <button
            type="button"
            className="icon-btn sm"
            aria-label={t("envVars.remove")}
            title={t("envVars.remove")}
            onClick={() => removeRow(row.id)}
          >
            <Icons.x size={13} />
          </button>
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          {t("envVars.add")}
        </Button>
      </div>
      {error && (
        <div role="alert" style={{ fontSize: "var(--ui-fs-xs)", color: "var(--danger, #e5534b)" }}>
          {error}
        </div>
      )}
      <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", lineHeight: 1.45 }}>
        {t("envVars.hint")}
      </div>
    </div>
  );
}
