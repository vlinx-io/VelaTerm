#!/usr/bin/env node
/**
 * Self-hosted OTA Web + Bootstrap Bundle signing and packaging tool for VelaTerm Mobile.
 *
 * Commands:
 *   node scripts/ota-sign.mjs keygen [--force] [--private-key <path>]
 *   node scripts/ota-sign.mjs version
 *   node scripts/ota-sign.mjs bump
 *   node scripts/ota-sign.mjs pack [--dist <dir>] [--bootstrap <dir>] [--out <dir>] [--min-native <ver>]
 *   node scripts/ota-sign.mjs verify --manifest <path/to/manifest.json> [--files-dir <path/to/files>]
 *
 * Uses ECDSA P-256 (prime256v1) + SHA-256 (ASN.1 DER signature, X.509 SPKI DER public key),
 * natively supported by iOS CryptoKit, Android API 24+ java.security, and Node.js.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');
const DEFAULT_PRIV_KEY_PATH = path.join(MOBILE_ROOT, '.keys', 'ota-private.pem');
const USER_PRIV_KEY_PATH = path.join(os.homedir(), '.config', 'velaterm', 'mobile-ota-private.pem');
const PUBLIC_KEY_JSON_PATH = path.join(__dirname, 'ota-public-key.json');
const PACKAGE_JSON_PATH = path.join(MOBILE_ROOT, 'package.json');
const DEFAULT_BOOTSTRAP_DIR = path.join(MOBILE_ROOT, 'plugins', 'remote', 'shared');

export const BOOTSTRAP_FILES = [
  'bootstrap-code.txt',
  'discover.json',
  'runtime.json',
  'native-text.json',
  'page-readiness.js',
  'login.js',
  'notifications.js',
  'haptics.js',
  'download.js',
];

export function buildCanonicalOtaPayload({ bundleVersion, minNativeVersion, files }) {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const lines = [
    'vlx-mobile-ota-v1',
    `bundleVersion=${bundleVersion}`,
    `minNativeVersion=${minNativeVersion}`,
    `files=${sorted.length}`,
    ...sorted.map((f) => `${f.path}\t${f.size}\t${f.sha256}`),
  ];
  return lines.join('\n');
}

export function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sha256File(filePath) {
  return sha256Buffer(fs.readFileSync(filePath));
}

function walkFiles(rootDir, curDir = rootDir, acc = []) {
  const entries = fs.readdirSync(curDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(curDir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkFiles(rootDir, full, acc);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).split(path.sep).join('/');
      const stat = fs.statSync(full);
      acc.push({
        path: rel,
        size: stat.size,
        sha256: sha256File(full),
        fullPath: full,
      });
    }
  }
  return acc;
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function resolvePrivateKeyPem(args) {
  if (process.env.VELA_MOBILE_OTA_PRIVATE_KEY && process.env.VELA_MOBILE_OTA_PRIVATE_KEY.trim()) {
    return process.env.VELA_MOBILE_OTA_PRIVATE_KEY.replace(/\\n/g, '\n');
  }
  const explicit = args['private-key'] || process.env.VELA_MOBILE_OTA_PRIVATE_KEY_FILE;
  const keyFile = explicit || (fs.existsSync(USER_PRIV_KEY_PATH) ? USER_PRIV_KEY_PATH : DEFAULT_PRIV_KEY_PATH);
  if (!fs.existsSync(keyFile)) {
    throw new Error(
      `Missing OTA private key at ${keyFile}. Run "node apps/mobile/scripts/ota-sign.mjs keygen" or set VELA_MOBILE_OTA_PRIVATE_KEY.`,
    );
  }
  return fs.readFileSync(keyFile, 'utf8');
}

export function resolvePublicKeySpkiBase64(args = {}) {
  if (args['public-key']) return String(args['public-key']).trim();
  if (process.env.VELA_MOBILE_OTA_PUBLIC_KEY) return process.env.VELA_MOBILE_OTA_PUBLIC_KEY.trim();
  if (fs.existsSync(PUBLIC_KEY_JSON_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(PUBLIC_KEY_JSON_PATH, 'utf8'));
    if (parsed.publicKeySpkiBase64) return parsed.publicKeySpkiBase64;
  }
  throw new Error(`Missing OTA public key at ${PUBLIC_KEY_JSON_PATH}`);
}

export function readPackageVersion(pkgPath = PACKAGE_JSON_PATH) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const ver = String(pkg.version || '').trim();
  if (!/^\d+\.\d+\.\d+$/.test(ver)) {
    throw new Error(`Invalid version "${ver}" in ${pkgPath}: expected X.Y.Z`);
  }
  return ver;
}

export function readAppMajorMinor(pkgVersion = readPackageVersion()) {
  const parts = pkgVersion.split('.');
  return `${Number(parts[0])}.${Number(parts[1])}`;
}

export function bumpPackageVersion(pkgPath = PACKAGE_JSON_PATH) {
  const raw = fs.readFileSync(pkgPath, 'utf8');
  const current = readPackageVersion(pkgPath);
  const [major, minor, patch] = current.split('.').map(Number);
  const next = `${major}.${minor}.${patch + 1}`;
  const updated = raw.replace(/("version"\s*:\s*")\d+\.\d+\.\d+(")/, `$1${next}$2`);
  if (updated === raw) {
    throw new Error(`Failed to update "version" field in ${pkgPath}`);
  }
  fs.writeFileSync(pkgPath, updated, 'utf8');
  return next;
}

function cmdKeygen(args) {
  const privPath = args['private-key'] || DEFAULT_PRIV_KEY_PATH;
  const pubJsonPath = args['public-key-json'] || PUBLIC_KEY_JSON_PATH;
  if (fs.existsSync(privPath) && !args.force) {
    const privObj = crypto.createPrivateKey(fs.readFileSync(privPath, 'utf8'));
    const pubDer = crypto.createPublicKey(privObj).export({ type: 'spki', format: 'der' });
    const pubB64 = Buffer.from(pubDer).toString('base64');
    fs.writeFileSync(
      pubJsonPath,
      `${JSON.stringify({ algorithm: 'ECDSA-P256-SHA256', publicKeySpkiBase64: pubB64 }, null, 2)}\n`,
      'utf8',
    );
    console.log(`Existing private key preserved: ${privPath}`);
    console.log(`Public key (SPKI Base64): ${pubB64}`);
    return pubB64;
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  fs.mkdirSync(path.dirname(privPath), { recursive: true, mode: 0o700 });
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  fs.writeFileSync(privPath, privPem, { encoding: 'utf8', mode: 0o600 });
  fs.chmodSync(privPath, 0o600);

  const pubDer = publicKey.export({ type: 'spki', format: 'der' });
  const pubB64 = Buffer.from(pubDer).toString('base64');
  fs.writeFileSync(
    pubJsonPath,
    `${JSON.stringify({ algorithm: 'ECDSA-P256-SHA256', publicKeySpkiBase64: pubB64 }, null, 2)}\n`,
    'utf8',
  );
  console.log('Generated new ECDSA P-256 keypair:');
  console.log(`  Private key (0600, gitignored): ${privPath}`);
  console.log(`  Public key config:              ${pubJsonPath}`);
  console.log(`  Public key (SPKI Base64):       ${pubB64}`);
  return pubB64;
}

export function packOtaBundle({
  distDir,
  bootstrapDir = DEFAULT_BOOTSTRAP_DIR,
  outDir,
  bundleVersion,
  minNativeVersion,
  privateKeyPem,
  expectedPublicKeySpkiB64,
}) {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Missing index.html in ${distDir}. Build the mobile web bundle first.`);
  }
  const privKey = crypto.createPrivateKey(privateKeyPem);
  const derivedPubB64 = Buffer.from(
    crypto.createPublicKey(privKey).export({ type: 'spki', format: 'der' }),
  ).toString('base64');

  if (expectedPublicKeySpkiB64 && expectedPublicKeySpkiB64 !== derivedPubB64) {
    throw new Error(
      `Private key does not match public key! Expected ${expectedPublicKeySpkiB64}, got ${derivedPubB64}`,
    );
  }

  const rawFiles = walkFiles(distDir);
  if (bootstrapDir && fs.existsSync(bootstrapDir)) {
    for (const fileName of BOOTSTRAP_FILES) {
      const fullPath = path.join(bootstrapDir, fileName);
      if (!fs.existsSync(fullPath)) {
        throw new Error(`Missing bootstrap resource required for OTA: ${fullPath}`);
      }
      const stat = fs.statSync(fullPath);
      rawFiles.push({
        path: `bootstrap/${fileName}`,
        size: stat.size,
        sha256: sha256File(fullPath),
        fullPath,
      });
    }
  }

  rawFiles.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const files = rawFiles.map(({ path: p, size, sha256 }) => ({ path: p, size, sha256 }));

  const canonical = buildCanonicalOtaPayload({
    bundleVersion,
    minNativeVersion,
    files,
  });

  const sigDer = crypto.sign('sha256', Buffer.from(canonical, 'utf8'), {
    key: privKey,
    dsaEncoding: 'der',
  });
  const signature = Buffer.from(sigDer).toString('base64');

  const pubKeyObj = crypto.createPublicKey({
    key: Buffer.from(derivedPubB64, 'base64'),
    format: 'der',
    type: 'spki',
  });
  const verified = crypto.verify(
    'sha256',
    Buffer.from(canonical, 'utf8'),
    { key: pubKeyObj, dsaEncoding: 'der' },
    sigDer,
  );
  if (!verified) {
    throw new Error('Self-verification of OTA manifest signature failed!');
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  const outFilesDir = path.join(outDir, 'files');
  fs.mkdirSync(outFilesDir, { recursive: true });

  for (const item of rawFiles) {
    const dest = path.join(outFilesDir, item.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(item.fullPath, dest);
  }

  const manifest = {
    schemaVersion: 1,
    bundleVersion,
    minNativeVersion,
    builtAt: new Date().toISOString(),
    signature,
    files,
  };
  const manifestPath = path.join(outDir, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { manifest, manifestPath, outFilesDir, publicKeySpkiBase64: derivedPubB64 };
}

export function verifyOtaManifest({ manifestPath, filesDir, publicKeySpkiBase64 }) {
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Manifest not found: ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const pubKey = crypto.createPublicKey({
    key: Buffer.from(publicKeySpkiBase64, 'base64'),
    format: 'der',
    type: 'spki',
  });
  const canonical = buildCanonicalOtaPayload(manifest);
  const ok = crypto.verify(
    'sha256',
    Buffer.from(canonical, 'utf8'),
    { key: pubKey, dsaEncoding: 'der' },
    Buffer.from(manifest.signature, 'base64'),
  );
  if (!ok) {
    throw new Error('INVALID OTA SIGNATURE!');
  }

  const resolvedFilesDir = filesDir || path.join(path.dirname(manifestPath), 'files');
  if (fs.existsSync(resolvedFilesDir)) {
    for (const f of manifest.files) {
      const fp = path.join(resolvedFilesDir, f.path);
      if (!fs.existsSync(fp)) throw new Error(`Missing file listed in manifest: ${f.path}`);
      const actualHash = sha256File(fp);
      const actualSize = fs.statSync(fp).size;
      if (actualHash !== f.sha256 || actualSize !== f.size) {
        throw new Error(`File mismatch for ${f.path}: expected ${f.size}/${f.sha256}, got ${actualSize}/${actualHash}`);
      }
    }
  }
  return manifest;
}

function cmdPack(args) {
  const distDir = path.resolve(MOBILE_ROOT, args.dist || 'dist');
  const bootstrapDir = path.resolve(MOBILE_ROOT, args.bootstrap || DEFAULT_BOOTSTRAP_DIR);
  const outDir = path.resolve(MOBILE_ROOT, args.out || 'dist-ota');
  const pkgVersion = readPackageVersion();
  const appMajorMinor = readAppMajorMinor(pkgVersion);
  const minNativeVersion = String(args['min-native'] || appMajorMinor);
  if (args.version && String(args.version).trim() !== pkgVersion) {
    throw new Error(
      `--version (${args.version}) does not match apps/mobile/package.json (${pkgVersion}).`,
    );
  }
  const privPem = resolvePrivateKeyPem(args);
  const expectedPub = fs.existsSync(PUBLIC_KEY_JSON_PATH) ? resolvePublicKeySpkiBase64(args) : undefined;
  const { manifest } = packOtaBundle({
    distDir,
    bootstrapDir,
    outDir,
    bundleVersion: pkgVersion,
    minNativeVersion,
    privateKeyPem: privPem,
    expectedPublicKeySpkiB64: expectedPub,
  });

  const totalBytes = manifest.files.reduce((s, f) => s + f.size, 0);
  const bootstrapCount = manifest.files.filter((f) => f.path.startsWith('bootstrap/')).length;
  console.log(
    `Packed & signed OTA bundle version=${manifest.bundleVersion} (minNative=${manifest.minNativeVersion}): ` +
      `${manifest.files.length} files (${bootstrapCount} bootstrap, ${(totalBytes / 1024).toFixed(1)} KB total) -> ${outDir}`,
  );
}

function cmdVerify(args) {
  const manifestPath = path.resolve(process.cwd(), String(args.manifest || ''));
  const filesDir = args['files-dir'] ? path.resolve(process.cwd(), String(args['files-dir'])) : undefined;
  const pubB64 = resolvePublicKeySpkiBase64(args);
  const manifest = verifyOtaManifest({ manifestPath, filesDir, publicKeySpkiBase64: pubB64 });
  console.log(`Verified OTA manifest version=${manifest.bundleVersion} (${manifest.files.length} files): OK`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const sub = args._[0];
  try {
    if (sub === 'keygen') cmdKeygen(args);
    else if (sub === 'version') console.log(readPackageVersion());
    else if (sub === 'bump') console.log(bumpPackageVersion());
    else if (sub === 'pack') cmdPack(args);
    else if (sub === 'verify') cmdVerify(args);
    else {
      console.error('Usage: ota-sign.mjs <keygen|version|bump|pack|verify> [options]');
      process.exit(1);
    }
  } catch (err) {
    console.error(`[ota-sign] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
