// On macOS, run: node scripts/test-markdown-composer-ime.mjs
// The native preedit test briefly takes keyboard focus. Leave the keyboard idle until it exits.
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const fixture = fileURLToPath(new URL("../tests/markdown-composer-ime/", import.meta.url));
const dir = await mkdtemp(join(tmpdir(), "velaterm-ime-"));
try {
  await build({
    configFile: false,
    logLevel: "error",
    esbuild: { jsx: "automatic" },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      outDir: dir,
      lib: { entry: join(fixture, "editor.tsx"), formats: ["iife"], name: "ComposerTest", fileName: () => "editor.js", cssFileName: "editor" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  await writeFile(join(dir, "index.html"), `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="editor.css">
<style>body { --text: #222; --chat-font: sans-serif; --chat-fs: 16px; --chat-tracking: 0px; }</style>
<div id="root"></div><script src="editor.js"></script>`);
  execFileSync("xcrun", ["swift", join(fixture, "verify.swift"), join(dir, "index.html")], { stdio: "inherit" });
} finally {
  await rm(dir, { recursive: true, force: true });
}
