#!/usr/bin/env node
// Static typography guard for VelaTerm host (src/) and external plugins (plugins/*/src-ui/).
// Blocks hardcoded px font sizes, Tailwind text-[Npx], inline fontSize numbers/px strings,
// and literal font-family declarations outside the explicitly whitelisted domain boundaries.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const pluginsRoot = path.resolve(repoRoot, "..", "plugins");

// Files explicitly exempt per docs/design/字体与字号统一规范_20261130_1053.md §5.
const EXEMPT_FILES = new Set([
  "src/styles/fonts.css",
  "src/layout/CenterPane/doc/docPdf.tsx",
  "src/components/ErrorBoundary.tsx",
  "src/components/brandIcons.tsx",
  "src/bootstrap.tsx",
  "src/theme.ts",
  "src/hooks/usePtySession.ts",
  "src/terminal/completion/controller.ts",
]);

// Specific CSS custom property definitions that define the root typography tokens themselves.
const ALLOWED_CSS_TOKEN_DEF =
  /^\s*--(ui-fs(?:-[a-z0-9]+)?|term-fs|chat-fs|font-ui|font-mono|font-prose)\s*:/;

const IGNORE_COMMENT = /typography-ignore/;

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === ".git" ||
      entry.name === ".vlx-worktrees"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, exts, out);
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function isTestFile(rel) {
  return /\.test\.[jt]sx?$/.test(rel) || rel.includes("/__tests__/");
}

function checkCss(filePath, displayPath) {
  const violations = [];
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prevLine = i > 0 ? lines[i - 1] : "";
    if (IGNORE_COMMENT.test(line) || IGNORE_COMMENT.test(prevLine)) continue;

    // Strip /* ... */ comments for scanning while tracking multi-line comments.
    let code = "";
    let j = 0;
    while (j < line.length) {
      if (inBlockComment) {
        const end = line.indexOf("*/", j);
        if (end === -1) {
          j = line.length;
        } else {
          inBlockComment = false;
          j = end + 2;
        }
      } else {
        const start = line.indexOf("/*", j);
        if (start === -1) {
          code += line.slice(j);
          j = line.length;
        } else {
          code += line.slice(j, start);
          inBlockComment = true;
          j = start + 2;
        }
      }
    }
    if (!code.trim()) continue;
    if (ALLOWED_CSS_TOKEN_DEF.test(code)) continue;

    // Check every font-size declaration on the line.
    for (const m of code.matchAll(/font-size\s*:\s*([^;}{]+)/gi)) {
      const val = m[1].trim();
      if (/\b\d+(?:\.\d+)?px\b/i.test(val)) {
        // Allow var(--ui-fs-*, <fallback>) ONLY when referencing an official --ui-fs-* token first.
        if (/^var\(\s*--ui-fs(?:-[a-z0-9]+)?\b/.test(val)) continue;
        violations.push({
          file: displayPath,
          line: i + 1,
          kind: "css-font-size-px",
          snippet: `font-size: ${val}`,
        });
      }
    }

    // Check every font-family declaration on the line.
    for (const m of code.matchAll(/font-family\s*:\s*([^;}{]+)/gi)) {
      const val = m[1].trim();
      if (/^(inherit|initial|unset|revert)$/i.test(val)) continue;
      if (/^var\(\s*--(font-ui|font-mono|font-prose|chat-font|chat-code-font|k-prose|k-reading|vaudit-font|vlx-font)\b/.test(val)) {
        continue;
      }
      violations.push({
        file: displayPath,
        line: i + 1,
        kind: "css-raw-font-family",
        snippet: `font-family: ${val}`,
      });
    }
  }
  return violations;
}

function checkTs(filePath, displayPath) {
  const violations = [];
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prevLine = i > 0 ? lines[i - 1] : "";
    if (IGNORE_COMMENT.test(line) || IGNORE_COMMENT.test(prevLine)) continue;
    if (/^\s*\/\//.test(line) || /^\s*\*/.test(line)) continue;

    // 1. Tailwind arbitrary px font size: text-[12px], text-[11.5px]
    for (const m of line.matchAll(/\btext-\[\d+(?:\.\d+)?px\]/g)) {
      violations.push({
        file: displayPath,
        line: i + 1,
        kind: "tw-text-px",
        snippet: m[0],
      });
    }

    // 2. Inline React style fontSize: 12 or fontSize: "12px" or CSS string font-size:10px
    for (const m of line.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?|["'`]\d+(?:\.\d+)?px["'`])/g)) {
      violations.push({
        file: displayPath,
        line: i + 1,
        kind: "inline-font-size-px",
        snippet: m[0],
      });
    }
    for (const m of line.matchAll(/font-size\s*:\s*\d+(?:\.\d+)?px/gi)) {
      violations.push({
        file: displayPath,
        line: i + 1,
        kind: "css-string-font-size-px",
        snippet: m[0],
      });
    }

    // 3. Inline literal fontFamily: "Menlo, ..." (must use var(--...) or inherit)
    for (const m of line.matchAll(/\bfontFamily\s*:\s*["'`]([^"'`]+)["'`]/g)) {
      const val = m[1].trim();
      if (/^(inherit|var\(--)/.test(val)) continue;
      violations.push({
        file: displayPath,
        line: i + 1,
        kind: "inline-raw-font-family",
        snippet: m[0],
      });
    }
  }
  return violations;
}

const args = new Set(process.argv.slice(2));
const hostOnly = args.has("--host-only");
const pluginsOnly = args.has("--plugins-only");

const allViolations = [];

if (!pluginsOnly) {
  const hostFiles = walk(path.join(repoRoot, "src"), [".css", ".ts", ".tsx"]);
  for (const full of hostFiles) {
    const rel = path.relative(repoRoot, full).split(path.sep).join("/");
    if (EXEMPT_FILES.has(rel) || isTestFile(rel)) continue;
    const v = full.endsWith(".css") ? checkCss(full, rel) : checkTs(full, rel);
    allViolations.push(...v);
  }
}

if (!hostOnly && fs.existsSync(pluginsRoot)) {
  for (const dir of fs.readdirSync(pluginsRoot)) {
    const srcUi = path.join(pluginsRoot, dir, "src-ui");
    if (!fs.existsSync(srcUi)) continue;
    const files = walk(srcUi, [".css", ".ts", ".tsx"]);
    for (const full of files) {
      const rel = `plugins/${dir}/${path.relative(path.join(pluginsRoot, dir), full).split(path.sep).join("/")}`;
      if (isTestFile(rel)) continue;
      const v = full.endsWith(".css") ? checkCss(full, rel) : checkTs(full, rel);
      allViolations.push(...v);
    }
  }
}

if (allViolations.length === 0) {
  console.log("Typography check passed: 0 violations.");
  process.exit(0);
}

const byKind = new Map();
for (const v of allViolations) {
  byKind.set(v.kind, (byKind.get(v.kind) || 0) + 1);
}
console.error(`Typography check failed: ${allViolations.length} violation(s).`);
for (const [k, n] of byKind.entries()) {
  console.error(`  ${k}: ${n}`);
}
const limit = args.has("--all") ? allViolations.length : 80;
for (const v of allViolations.slice(0, limit)) {
  console.error(`  ${v.file}:${v.line} [${v.kind}] ${v.snippet}`);
}
if (allViolations.length > limit) {
  console.error(`  ... and ${allViolations.length - limit} more (pass --all to print all)`);
}
process.exit(1);
