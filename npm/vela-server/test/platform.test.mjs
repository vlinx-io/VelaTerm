import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkgRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const repoRoot = path.resolve(pkgRoot, "..", "..");
const binEntry = path.join(pkgRoot, "bin", "vela-server.js");
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"));

const {
  BINARY_OVERRIDE_ENV,
  CN_DL_BASE,
  GLOBAL_DL_BASE,
  MAIN_PACKAGE_NAME,
  buildChildEnv,
  ensureExecutableBit,
  findInstalledBinary,
  formatSpawnError,
  localizeArtifactUrl,
  resolveDownloadBases,
  resolvePlatformTarget,
} = require("../lib/platform.js");

const {
  downloadAndInstallBinary,
  sha256Hex,
  unpackSingleFileZip,
  verifyMinisign,
} = require("../lib/install.js");

/** Generate an ephemeral minisign Ed25519 keypair and sign `payload` with prehashed "ED" mode. */
function createEphemeralMinisign(payload) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const rawPub = spki.subarray(spki.length - 32);
  const keyId = crypto.randomBytes(8);
  const keyBin = Buffer.concat([Buffer.from("Ed", "ascii"), keyId, rawPub]);
  const pubText = `untrusted comment: test pubkey\n${keyBin.toString("base64")}\n`;
  const pubkeyB64 = Buffer.from(pubText, "utf8").toString("base64");

  const prehash = crypto.createHash("blake2b512").update(payload).digest();
  const rawSig = crypto.sign(null, prehash, privateKey);
  const sigBin = Buffer.concat([Buffer.from("ED", "ascii"), keyId, rawSig]);
  const sigText = `untrusted comment: test sig\n${sigBin.toString("base64")}\ntrusted comment: test\n${Buffer.alloc(64).toString("base64")}\n`;
  const sigB64 = Buffer.from(sigText, "utf8").toString("base64");

  return { pubkeyB64, sigB64 };
}

test("package.json exposes only vela-server bin, postinstall hook, and zero dependencies", () => {
  assert.equal(pkgJson.name, "@velaterm/server");
  assert.deepEqual(Object.keys(pkgJson.bin), ["vela-server"]);
  assert.equal(pkgJson.bin["vela-server"], "bin/vela-server.js");
  assert.equal(pkgJson.scripts?.postinstall, "node ./lib/postinstall.js");
  assert.equal(pkgJson.dependencies, undefined);
  assert.equal(pkgJson.optionalDependencies, undefined);
  assert.equal(pkgJson.publishConfig?.access, "public");
});

test("resolvePlatformTarget maps all supported OS/arch pairs including win32 arm64 emulation", () => {
  assert.equal(resolvePlatformTarget("darwin", "arm64")?.platkey, "darwin-aarch64");
  assert.equal(resolvePlatformTarget("darwin", "x64")?.platkey, "darwin-x86_64");
  assert.equal(resolvePlatformTarget("linux", "x64")?.platkey, "linux-x86_64");
  assert.equal(resolvePlatformTarget("linux", "arm64")?.platkey, "linux-aarch64");
  assert.equal(resolvePlatformTarget("win32", "x64")?.platkey, "windows-x86_64");
  assert.equal(resolvePlatformTarget("win32", "arm64")?.platkey, "windows-x86_64");
  assert.equal(resolvePlatformTarget("win32", "arm64")?.binaryName, "vela-server.exe");
  assert.equal(resolvePlatformTarget("freebsd", "x64"), null);
});

test("resolveDownloadBases and localizeArtifactUrl support global, cn, and explicit overrides", () => {
  assert.deepEqual(resolveDownloadBases({}), [GLOBAL_DL_BASE, CN_DL_BASE]);
  assert.deepEqual(resolveDownloadBases({ VELA_MIRROR: "cn" }), [CN_DL_BASE, GLOBAL_DL_BASE]);
  assert.deepEqual(resolveDownloadBases({ VELA_DL_BASE: "https://mirror.example.com/" }), [
    "https://mirror.example.com",
  ]);
  assert.equal(
    localizeArtifactUrl(
      "https://dl.velaterm.com/server/0.3.10/linux-x86_64/vela-server.zip",
      "https://dl.velaterm.cn"
    ),
    "https://dl.velaterm.cn/server/0.3.10/linux-x86_64/vela-server.zip"
  );
});

test("verifyMinisign validates real prebuilt release artifact signature and rejects tampering", (t) => {
  const realZip = path.join(repoRoot, "dist-server", pkgJson.version, "darwin-aarch64", "vela-server.zip");
  const realSig = `${realZip}.sig`;
  const realBin = path.join(repoRoot, "dist-server", pkgJson.version, "darwin-aarch64", "vela-server");
  if (!fs.existsSync(realZip) || !fs.existsSync(realSig)) {
    t.skip("local dist-server artifact not present");
    return;
  }
  const zipBuf = fs.readFileSync(realZip);
  const sigB64 = fs.readFileSync(realSig, "utf8").trim();

  // Official signature must verify against the embedded release public key.
  verifyMinisign(zipBuf, sigB64);

  // Flipping a single byte must reject verification.
  const tampered = Buffer.from(zipBuf);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => verifyMinisign(tampered, sigB64), /verification failed/i);

  // Pure-Node ZIP extraction must recover the exact binary bytes.
  const unpacked = unpackSingleFileZip(zipBuf, "vela-server");
  assert.equal(sha256Hex(unpacked), sha256Hex(fs.readFileSync(realBin)));
  assert.throws(() => unpackSingleFileZip(zipBuf, "wrong-name"), /Unexpected file inside release zip/);
});

test("downloadAndInstallBinary verifies SHA-256 + minisign, falls back across mirrors, and installs atomically", async () => {
  const payload = Buffer.from("#!/bin/sh\necho ok\n", "utf8");
  const payloadSha = sha256Hex(payload);
  const { pubkeyB64, sigB64 } = createEphemeralMinisign(payload);

  const manifest = {
    version: "9.9.9",
    platforms: {
      "linux-x86_64": {
        url: "https://dl.velaterm.com/server/9.9.9/linux-x86_64/vela-server",
        sha256: payloadSha,
        signature: sigB64,
      },
    },
  };

  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    if (url.startsWith(GLOBAL_DL_BASE)) {
      throw new Error("simulated primary CDN failure");
    }
    if (url.endsWith("server-manifest.json")) {
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(JSON.stringify(manifest)) };
    }
    if (url.endsWith("/vela-server")) {
      return { ok: true, status: 200, arrayBuffer: async () => payload };
    }
    return { ok: false, status: 404, arrayBuffer: async () => Buffer.alloc(0) };
  };

  const tmpPkgRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vela-npm-install-"));
  try {
    const res = await downloadAndInstallBinary({
      env: {},
      platform: "linux",
      arch: "x64",
      packageRoot: tmpPkgRoot,
      version: "9.9.9",
      pubkeyB64,
      fetchImpl: fakeFetch,
      log: () => {},
    });

    assert.equal(res.alreadyInstalled, false);
    assert.equal(fs.readFileSync(res.binaryPath).equals(payload), true);
    assert.equal(calls[0], `${GLOBAL_DL_BASE}/server/9.9.9/server-manifest.json`);
    assert.equal(calls[1], `${CN_DL_BASE}/server/9.9.9/server-manifest.json`);
    assert.equal(calls[2], `${CN_DL_BASE}/server/9.9.9/linux-x86_64/vela-server`);

    // Second lookup finds the installed binary immediately without network.
    const found = findInstalledBinary({
      env: {},
      platform: "linux",
      arch: "x64",
      packageRoot: tmpPkgRoot,
      version: "9.9.9",
    });
    assert.equal(found?.binaryPath, res.binaryPath);
    assert.equal(found?.overridden, false);

    // Tampered download must fail and never overwrite or install.
    const badPkgRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vela-npm-bad-"));
    try {
      await assert.rejects(
        () =>
          downloadAndInstallBinary({
            env: { VELA_DL_BASE: CN_DL_BASE },
            platform: "linux",
            arch: "x64",
            packageRoot: badPkgRoot,
            version: "9.9.9",
            pubkeyB64,
            fetchImpl: async (url) => {
              if (url.endsWith("server-manifest.json")) {
                return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(JSON.stringify(manifest)) };
              }
              return { ok: true, status: 200, arrayBuffer: async () => Buffer.from("tampered") };
            },
            log: () => {},
          }),
        /SHA-256 mismatch/i
      );
      assert.equal(
        findInstalledBinary({ env: {}, platform: "linux", arch: "x64", packageRoot: badPkgRoot, version: "9.9.9" }),
        null
      );
    } finally {
      fs.rmSync(badPkgRoot, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmpPkgRoot, { recursive: true, force: true });
  }
});

test("buildChildEnv tags npm-managed execution and formatSpawnError explains glibc", () => {
  const childEnv = buildChildEnv({ PATH: "/usr/bin" });
  assert.equal(childEnv.PATH, "/usr/bin");
  assert.equal(childEnv.VELA_SERVER_INSTALL_METHOD, "npm");
  assert.equal(childEnv.VELA_SERVER_NPM_PACKAGE, MAIN_PACKAGE_NAME);

  const msg = formatSpawnError({ code: "ENOENT", message: "spawn ENOENT" }, "/bin/vela-server", "linux");
  assert.match(msg, /glibc 2\.17\+/);
});

test("bin/vela-server.js forwards args, env, exit code, and SIGTERM", async (t) => {
  if (process.platform === "win32") {
    t.skip("POSIX shell mock test runs on Unix hosts");
    return;
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vela-npm-run-"));
  const mockBin = path.join(dir, "vela-server");
  fs.writeFileSync(
    mockBin,
    `#!/bin/sh
if [ "$1" = "sleep" ]; then
  trap 'exit 0' TERM
  echo "ready"
  while true; do sleep 1; done
fi
printf 'args=%s|method=%s|pkg=%s\\n' "$*" "$VELA_SERVER_INSTALL_METHOD" "$VELA_SERVER_NPM_PACKAGE"
exit "\${MOCK_EXIT_CODE:-0}"
`
  );
  fs.chmodSync(mockBin, 0o644);

  try {
    ensureExecutableBit(mockBin, "darwin");
    assert.notEqual(fs.statSync(mockBin).mode & 0o111, 0);

    const res = spawnSync(process.execPath, [binEntry, "status", "--json"], {
      env: { ...process.env, [BINARY_OVERRIDE_ENV]: mockBin, MOCK_EXIT_CODE: "7" },
      encoding: "utf8",
    });
    assert.equal(res.status, 7);
    assert.equal(res.stdout.trim(), "args=status --json|method=npm|pkg=@velaterm/server");

    const child = spawn(process.execPath, [binEntry, "sleep"], {
      env: { ...process.env, [BINARY_OVERRIDE_ENV]: mockBin },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timed out waiting for mock child")), 5000);
      child.stdout.on("data", (chunk) => {
        if (chunk.toString("utf8").includes("ready")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.on("error", reject);
    });
    child.kill("SIGTERM");
    const exitResult = await new Promise((resolve) => {
      child.on("exit", (code, signal) => resolve({ code, signal }));
    });
    assert.equal(exitResult.code, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
