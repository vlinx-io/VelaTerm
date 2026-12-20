#!/usr/bin/env node
"use strict";

const { spawn } = require("node:child_process");
const {
  buildChildEnv,
  ensureExecutableBit,
  findInstalledBinary,
  formatSpawnError,
} = require("../lib/platform");
const { downloadAndInstallBinary } = require("../lib/install");

async function main() {
  let resolved = findInstalledBinary();
  if (!resolved) {
    // Fallback when installed with --ignore-scripts, pnpm default script policy, or npx.
    resolved = await downloadAndInstallBinary();
  }

  ensureExecutableBit(resolved.binaryPath);

  const child = spawn(resolved.binaryPath, process.argv.slice(2), {
    stdio: "inherit",
    env: buildChildEnv(process.env),
  });

  const forwardSignal = (signal) => {
    if (child.killed || child.exitCode !== null) return;
    try {
      child.kill(signal);
    } catch {
      // Child already exited.
    }
  };

  // Keep the wrapper alive while the native process handles Ctrl+C gracefully.
  // In interactive terminals the OS already delivers SIGINT to the foreground process group;
  // when invoked non-interactively (e.g. `kill -INT <pid>`), forward it to the child.
  process.on("SIGINT", () => {
    if (process.platform !== "win32" && !process.stdin.isTTY) {
      forwardSignal("SIGINT");
    }
  });

  if (process.platform !== "win32") {
    process.on("SIGTERM", () => forwardSignal("SIGTERM"));
    process.on("SIGHUP", () => forwardSignal("SIGHUP"));
  }

  child.on("error", (err) => {
    console.error(`vela-server: ${formatSpawnError(err, resolved.binaryPath)}`);
    process.exit(1);
  });

  child.on("exit", (code, signal) => {
    if (signal) {
      process.removeAllListeners(signal);
      try {
        process.kill(process.pid, signal);
      } catch {
        process.exit(1);
      }
      return;
    }
    process.exit(code === null ? 1 : code);
  });
}

main().catch((err) => {
  console.error(`vela-server: ${err && err.message ? err.message : String(err)}`);
  process.exit(1);
});
