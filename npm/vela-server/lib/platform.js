"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const MAIN_PACKAGE_NAME = "@velaterm/server";
const BINARY_OVERRIDE_ENV = "VELA_SERVER_BINARY_PATH";
const GLOBAL_DL_BASE = "https://dl.velaterm.com";
const CN_DL_BASE = "https://dl.velaterm.cn";
const PACKAGE_ROOT = path.resolve(__dirname, "..");

/**
 * Supported native release targets mapped from Node's (process.platform, process.arch).
 * Windows on ARM64 runs the x64 executable under Windows x64 emulation, matching release artifacts.
 */
const PLATFORM_TARGETS = Object.freeze({
  "darwin:arm64": Object.freeze({
    binaryName: "vela-server",
    platkey: "darwin-aarch64",
  }),
  "darwin:x64": Object.freeze({
    binaryName: "vela-server",
    platkey: "darwin-x86_64",
  }),
  "linux:x64": Object.freeze({
    binaryName: "vela-server",
    platkey: "linux-x86_64",
  }),
  "linux:arm64": Object.freeze({
    binaryName: "vela-server",
    platkey: "linux-aarch64",
  }),
  "win32:x64": Object.freeze({
    binaryName: "vela-server.exe",
    platkey: "windows-x86_64",
  }),
  "win32:arm64": Object.freeze({
    binaryName: "vela-server.exe",
    platkey: "windows-x86_64",
  }),
});

/** Resolve the native target descriptor for a Node platform/arch pair, or null if unsupported. */
function resolvePlatformTarget(platform = process.platform, arch = process.arch) {
  return PLATFORM_TARGETS[`${platform}:${arch}`] || null;
}

/** Read this npm package's exact version from package.json. */
function getPackageVersion(packageRoot = PACKAGE_ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"));
  return String(pkg.version || "").trim();
}

/**
 * Resolve ordered candidate download base URLs.
 * - VELA_DL_BASE overrides everything (single explicit origin).
 * - VELA_MIRROR=cn prefers dl.velaterm.cn with fallback to dl.velaterm.com.
 * - Default prefers dl.velaterm.com with automatic fallback to dl.velaterm.cn.
 */
function resolveDownloadBases(env = process.env) {
  const explicit = typeof env.VELA_DL_BASE === "string" ? env.VELA_DL_BASE.trim() : "";
  if (explicit) {
    return [explicit.replace(/\/+$/, "")];
  }
  const mirror = typeof env.VELA_MIRROR === "string" ? env.VELA_MIRROR.trim().toLowerCase() : "";
  if (mirror === "cn") {
    return [CN_DL_BASE, GLOBAL_DL_BASE];
  }
  return [GLOBAL_DL_BASE, CN_DL_BASE];
}

/**
 * Rewrite an artifact URL from server-manifest.json onto the active download origin
 * while preserving the `/server/...` pathname (for China mirror and test origins).
 */
function localizeArtifactUrl(rawUrl, dlBase) {
  const base = dlBase.replace(/\/+$/, "");
  if (rawUrl.startsWith("/")) {
    return `${base}${rawUrl}`;
  }
  const parsed = new URL(rawUrl);
  return `${base}${parsed.pathname}${parsed.search}`;
}

/** Primary package-local binary path (`<pkgRoot>/vendor/<platkey>/vela-server[.exe]`). */
function packageVendorBinaryPath(target, packageRoot = PACKAGE_ROOT) {
  return path.join(packageRoot, "vendor", target.platkey, target.binaryName);
}

/** User-level fallback cache binary path when global node_modules is read-only. */
function userCacheBinaryPath(target, version, env = process.env, platform = process.platform) {
  const baseDir =
    platform === "win32"
      ? env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local")
      : path.join(os.homedir(), ".velaterm");
  const root = platform === "win32" ? path.join(baseDir, "VelaTerm", "npm-cache") : path.join(baseDir, "npm-cache");
  return path.join(root, version, target.platkey, target.binaryName);
}

/** Check whether a staged binary matches the expected package version marker. */
function hasMatchingBinary(binaryPath, expectedVersion, existsSync = fs.existsSync, readFileSync = fs.readFileSync) {
  if (!existsSync(binaryPath)) return false;
  const stampPath = path.join(path.dirname(binaryPath), ".version");
  if (!existsSync(stampPath)) return false;
  try {
    return readFileSync(stampPath, "utf8").trim() === expectedVersion;
  } catch {
    return false;
  }
}

/**
 * Locate an already-installed native vela-server binary without hitting the network.
 * Returns `{ binaryPath, overridden }` if present, or `null` if download is needed.
 */
function findInstalledBinary(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const packageRoot = options.packageRoot || PACKAGE_ROOT;
  const version = options.version || getPackageVersion(packageRoot);
  const existsSync = options.existsSync || fs.existsSync;
  const readFileSync = options.readFileSync || fs.readFileSync;

  const override = typeof env[BINARY_OVERRIDE_ENV] === "string" ? env[BINARY_OVERRIDE_ENV].trim() : "";
  if (override) {
    const resolvedOverride = path.resolve(override);
    if (!existsSync(resolvedOverride)) {
      throw new Error(`${BINARY_OVERRIDE_ENV} points to a missing file: ${resolvedOverride}`);
    }
    return { binaryPath: resolvedOverride, overridden: true };
  }

  const target = resolvePlatformTarget(platform, arch);
  if (!target) {
    throw new Error(
      `Unsupported platform: ${platform}/${arch}. ` +
      `Prebuilt ${MAIN_PACKAGE_NAME} binaries are available for macOS (arm64, x64), ` +
      `Linux (x64, arm64, glibc 2.17+), and Windows (x64, arm64). ` +
      `See https://velaterm.com/docs/vela-server for alternative installation options.`
    );
  }

  const vendorPath = packageVendorBinaryPath(target, packageRoot);
  if (hasMatchingBinary(vendorPath, version, existsSync, readFileSync)) {
    return { binaryPath: vendorPath, overridden: false };
  }

  const cachePath = userCacheBinaryPath(target, version, env, platform);
  if (hasMatchingBinary(cachePath, version, existsSync, readFileSync)) {
    return { binaryPath: cachePath, overridden: false };
  }

  return null;
}

/** Build the child process environment so vela-server recognizes npm-managed installations. */
function buildChildEnv(baseEnv = process.env) {
  return {
    ...baseEnv,
    VELA_SERVER_INSTALL_METHOD: "npm",
    VELA_SERVER_NPM_PACKAGE: MAIN_PACKAGE_NAME,
  };
}

/** Ensure the Unix executable bit is set before spawning. */
function ensureExecutableBit(binaryPath, platform = process.platform) {
  if (platform === "win32") return;
  try {
    const stat = fs.statSync(binaryPath);
    if ((stat.mode & 0o111) === 0) {
      fs.chmodSync(binaryPath, 0o755);
    }
  } catch {
    // Best effort: spawn will surface any real permission or missing-file error.
  }
}

/** Format a clean, user-facing diagnostic when spawning the native binary fails. */
function formatSpawnError(err, binaryPath, platform = process.platform) {
  if (err && err.code === "ENOENT" && platform === "linux") {
    return (
      `Failed to start ${binaryPath} (${err.code}).\n` +
      `Linux vela-server binaries require glibc 2.17+. On musl-based distributions (such as Alpine Linux), ` +
      `install a glibc compatibility layer or use the official Docker image (ghcr.io/vlinx-io/vela-server).`
    );
  }
  if (err && err.code === "EACCES") {
    return (
      `Permission denied while executing ${binaryPath}.\n` +
      `Ensure the binary has execute permissions or reinstall with: npm install -g ${MAIN_PACKAGE_NAME}`
    );
  }
  return `Failed to start vela-server (${binaryPath}): ${err && err.message ? err.message : String(err)}`;
}

module.exports = {
  BINARY_OVERRIDE_ENV,
  CN_DL_BASE,
  GLOBAL_DL_BASE,
  MAIN_PACKAGE_NAME,
  PACKAGE_ROOT,
  PLATFORM_TARGETS,
  buildChildEnv,
  ensureExecutableBit,
  findInstalledBinary,
  formatSpawnError,
  getPackageVersion,
  hasMatchingBinary,
  localizeArtifactUrl,
  packageVendorBinaryPath,
  resolveDownloadBases,
  resolvePlatformTarget,
  userCacheBinaryPath,
};
