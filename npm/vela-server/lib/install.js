"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const {
  MAIN_PACKAGE_NAME,
  PACKAGE_ROOT,
  getPackageVersion,
  hasMatchingBinary,
  localizeArtifactUrl,
  packageVendorBinaryPath,
  resolveDownloadBases,
  resolvePlatformTarget,
  userCacheBinaryPath,
} = require("./platform");

/**
 * Embedded minisign public key shared with VelaTerm's release pipeline (src-tauri/src/server_supply.rs).
 * Every downloaded archive or binary is verified against this key before anything is written to disk.
 */
const DEFAULT_PUBKEY_B64 =
  "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDg3QkY3RjE5NjU5NEIzN0YKUldSL3M1UmxHWCsvaDF4bkdReURmL2FLV2ZRbDU1V0xyRGV0dHZwQnBibWxPU3pGdXRjc2x4eCsK";

/** RFC 8410 Ed25519 SubjectPublicKeyInfo ASN.1 DER prefix (12 bytes) before the 32-byte raw key. */
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Upper bound on unpacked executable size (512 MiB) to guard against malformed zip headers. */
const MAX_UNPACKED_BYTES = 512 * 1024 * 1024;

/** Compute lowercase SHA-256 hex digest of a Buffer. */
function sha256Hex(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Verify a Tauri/minisign base64-encoded signature against `artifactBuffer` using Node's built-in
 * Ed25519 and BLAKE2b-512 primitives (no external minisign or openssl binary required).
 */
function verifyMinisign(artifactBuffer, sigB64, pubkeyB64 = DEFAULT_PUBKEY_B64) {
  const pubText = Buffer.from(String(pubkeyB64 || "").trim(), "base64").toString("utf8");
  const pubLines = pubText.split(/\r?\n/).filter((line) => line.length > 0);
  if (pubLines.length < 2) {
    throw new Error("Invalid release public key format.");
  }
  const keyBin = Buffer.from(pubLines[1].trim(), "base64");
  if (keyBin.length !== 42) {
    throw new Error("Invalid release public key length.");
  }

  const sigText = Buffer.from(String(sigB64 || "").trim(), "base64").toString("utf8");
  const sigLines = sigText.split(/\r?\n/).filter((line) => line.length > 0);
  if (sigLines.length < 2) {
    throw new Error("Invalid release signature format.");
  }
  const sigBin = Buffer.from(sigLines[1].trim(), "base64");
  if (sigBin.length !== 74) {
    throw new Error("Invalid release signature length.");
  }

  const keyId = keyBin.subarray(2, 10);
  const sigKeyId = sigBin.subarray(2, 10);
  if (!keyId.equals(sigKeyId)) {
    throw new Error("Release artifact was signed with an unrecognized key; installation aborted.");
  }

  const sigAlg = sigBin.subarray(0, 2).toString("ascii");
  let message;
  if (sigAlg === "ED") {
    message = crypto.createHash("blake2b512").update(artifactBuffer).digest();
  } else if (sigAlg === "Ed") {
    message = artifactBuffer;
  } else {
    throw new Error(`Unsupported release signature algorithm (${sigAlg}); installation aborted.`);
  }

  const rawPubKey = keyBin.subarray(10, 42);
  const rawSig = sigBin.subarray(10, 74);
  const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, rawPubKey]);
  const publicKey = crypto.createPublicKey({ key: spkiDer, format: "der", type: "spki" });

  const valid = crypto.verify(null, message, publicKey, rawSig);
  if (!valid) {
    throw new Error("Release signature verification failed; installation aborted.");
  }
}

/**
 * Unpack a single-entry release `.zip` archive in memory using Node's built-in zlib.
 * Enforces that the archive contains exactly one file matching `expectedName` at its root.
 */
function unpackSingleFileZip(zipBuffer, expectedName) {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error("Downloaded zip archive is truncated or invalid.");
  }

  // Locate the End of Central Directory (EOCD) record (signature 0x06054b50).
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.length - 22; i >= minOffset; i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Downloaded zip archive is missing its directory header.");
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  if (totalEntries !== 1) {
    throw new Error(`Expected release zip to contain 1 file, found ${totalEntries}.`);
  }

  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  if (cdOffset + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cdOffset) !== 0x02014b50) {
    throw new Error("Downloaded zip archive has an invalid central directory entry.");
  }

  const compressionMethod = zipBuffer.readUInt16LE(cdOffset + 10);
  const compressedSize = zipBuffer.readUInt32LE(cdOffset + 20);
  const uncompressedSize = zipBuffer.readUInt32LE(cdOffset + 24);
  const fileNameLen = zipBuffer.readUInt16LE(cdOffset + 28);
  const localHeaderOffset = zipBuffer.readUInt32LE(cdOffset + 42);

  if (uncompressedSize > MAX_UNPACKED_BYTES) {
    throw new Error(`Release binary exceeds maximum allowed size (${uncompressedSize} bytes).`);
  }

  const entryName = zipBuffer.subarray(cdOffset + 46, cdOffset + 46 + fileNameLen).toString("utf8");
  if (entryName !== expectedName) {
    throw new Error(`Unexpected file inside release zip: "${entryName}" (expected "${expectedName}").`);
  }

  if (
    localHeaderOffset + 30 > zipBuffer.length ||
    zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
  ) {
    throw new Error("Downloaded zip archive has an invalid local file header.");
  }

  const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
  const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
  const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
  const dataEnd = dataStart + compressedSize;
  if (dataEnd > zipBuffer.length) {
    throw new Error("Downloaded zip archive payload is truncated.");
  }

  const compressedData = zipBuffer.subarray(dataStart, dataEnd);
  let output;
  if (compressionMethod === 8) {
    output = zlib.inflateRawSync(compressedData, { maxOutputLength: MAX_UNPACKED_BYTES });
  } else if (compressionMethod === 0) {
    output = Buffer.from(compressedData);
  } else {
    throw new Error(`Unsupported zip compression method: ${compressionMethod}.`);
  }

  if (output.length !== uncompressedSize) {
    throw new Error(
      `Unpacked binary size mismatch: expected ${uncompressedSize} bytes, got ${output.length}.`
    );
  }
  return output;
}

/** Fetch a URL into a Buffer with bounded timeout and explicit HTTP status checking. */
async function fetchBuffer(url, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs || 120_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": `${MAIN_PACKAGE_NAME}-installer` },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

/** Write the verified executable and its version stamp atomically to `destPath`. */
function writeBinaryAtomically(destPath, binaryBuffer, version, platform = process.platform) {
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${destPath}.tmp.${process.pid}`;
  try {
    fs.writeFileSync(tmpPath, binaryBuffer);
    if (platform !== "win32") {
      fs.chmodSync(tmpPath, 0o755);
    }
    fs.renameSync(tmpPath, destPath);
    fs.writeFileSync(path.join(dir, ".version"), `${version}\n`, "utf8");
  } catch (err) {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {
      // Ignore cleanup failures.
    }
    throw err;
  }
}

/** Choose a writable installation destination: package-local `vendor/` first, user cache fallback second. */
function selectWritableDestination(target, version, packageRoot, env, platform) {
  const primary = packageVendorBinaryPath(target, packageRoot);
  try {
    fs.mkdirSync(path.dirname(primary), { recursive: true });
    const probe = path.join(path.dirname(primary), `.probe.${process.pid}`);
    fs.writeFileSync(probe, "");
    fs.rmSync(probe, { force: true });
    return primary;
  } catch {
    return userCacheBinaryPath(target, version, env, platform);
  }
}

/** Download, cryptographically verify, unpack, and place `vela-server` for the current platform. */
async function downloadAndInstallBinary(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const arch = options.arch || process.arch;
  const packageRoot = options.packageRoot || PACKAGE_ROOT;
  const version = options.version || getPackageVersion(packageRoot);
  const pubkeyB64 = options.pubkeyB64 || DEFAULT_PUBKEY_B64;
  const log = options.log || ((msg) => process.stderr.write(`${msg}\n`));

  const target = resolvePlatformTarget(platform, arch);
  if (!target) {
    throw new Error(
      `Unsupported platform: ${platform}/${arch}. ` +
      `Prebuilt ${MAIN_PACKAGE_NAME} binaries support macOS (arm64, x64), ` +
      `Linux (x64, arm64, glibc 2.17+), and Windows (x64, arm64).`
    );
  }

  const destPath = selectWritableDestination(target, version, packageRoot, env, platform);
  if (hasMatchingBinary(destPath, version)) {
    return { binaryPath: destPath, alreadyInstalled: true };
  }

  const dlBases = resolveDownloadBases(env);
  let lastNetworkError = null;

  for (const dlBase of dlBases) {
    const manifestUrl = `${dlBase}/server/${version}/server-manifest.json`;
    let manifest;
    try {
      const raw = await fetchBuffer(manifestUrl, {
        fetchImpl: options.fetchImpl,
        timeoutMs: options.manifestTimeoutMs || 20_000,
      });
      manifest = JSON.parse(raw.toString("utf8"));
    } catch (err) {
      lastNetworkError = err;
      continue;
    }

    if (manifest.version !== version) {
      throw new Error(
        `Release manifest version mismatch at ${manifestUrl}: expected ${version}, got ${manifest.version}.`
      );
    }

    const entry = manifest.platforms && manifest.platforms[target.platkey];
    if (!entry) {
      throw new Error(`Release ${version} does not include a binary for ${target.platkey}.`);
    }

    const hasZip = Boolean(entry.zip_url && entry.zip_sha256 && entry.zip_signature);
    const artifactUrl = localizeArtifactUrl(hasZip ? entry.zip_url : entry.url, dlBase);
    log(`Downloading vela-server ${version} (${target.platkey}) from ${dlBase}...`);

    let artifactBuffer;
    try {
      artifactBuffer = await fetchBuffer(artifactUrl, {
        fetchImpl: options.fetchImpl,
        timeoutMs: options.downloadTimeoutMs || 300_000,
      });
    } catch (err) {
      lastNetworkError = err;
      continue;
    }

    // Security verification errors are fatal and never retried across mirrors.
    let binaryBuffer;
    if (hasZip) {
      const gotZipSha = sha256Hex(artifactBuffer);
      if (gotZipSha !== String(entry.zip_sha256).trim().toLowerCase()) {
        throw new Error("Downloaded archive SHA-256 mismatch; installation aborted.");
      }
      verifyMinisign(artifactBuffer, entry.zip_signature, pubkeyB64);
      binaryBuffer = unpackSingleFileZip(artifactBuffer, target.binaryName);
      if (entry.sha256) {
        const gotBinSha = sha256Hex(binaryBuffer);
        if (gotBinSha !== String(entry.sha256).trim().toLowerCase()) {
          throw new Error("Unpacked binary SHA-256 mismatch; installation aborted.");
        }
      }
    } else {
      const gotSha = sha256Hex(artifactBuffer);
      if (gotSha !== String(entry.sha256).trim().toLowerCase()) {
        throw new Error("Downloaded binary SHA-256 mismatch; installation aborted.");
      }
      verifyMinisign(artifactBuffer, entry.signature, pubkeyB64);
      binaryBuffer = artifactBuffer;
    }

    writeBinaryAtomically(destPath, binaryBuffer, version, platform);
    log(`Installed vela-server ${version} (${target.platkey}).`);
    return { binaryPath: destPath, alreadyInstalled: false };
  }

  const detail = lastNetworkError ? ` (${lastNetworkError.message})` : "";
  throw new Error(
    `Failed to download vela-server ${version} for ${target.platkey}${detail}.\n` +
    `If you are in Mainland China, retry with VELA_MIRROR=cn:\n` +
    `  VELA_MIRROR=cn npm install -g ${MAIN_PACKAGE_NAME}`
  );
}

module.exports = {
  DEFAULT_PUBKEY_B64,
  downloadAndInstallBinary,
  sha256Hex,
  unpackSingleFileZip,
  verifyMinisign,
};
