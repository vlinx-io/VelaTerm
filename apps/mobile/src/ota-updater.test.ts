import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// @ts-expect-error ESM script module tested directly via Node.
import { BOOTSTRAP_FILES, packOtaBundle, verifyOtaManifest } from '../scripts/ota-sign.mjs';
import { OtaUpdaterService, type OtaBridgeAdapter } from './ota-updater.ts';
import { inspectPairingUrl } from './pairing.ts';

function createEphemeralKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  return {
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    publicKeySpkiBase64: Buffer.from(publicKey.export({ type: 'spki', format: 'der' })).toString('base64'),
  };
}

test('ota-sign packs dist + bootstrap resources, signs ECDSA P-256, verifies, and rejects tampering', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vlx-mobile-ota-test-'));
  try {
    const distDir = path.join(tmp, 'dist');
    const bootstrapDir = path.join(tmp, 'bootstrap');
    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
    fs.mkdirSync(bootstrapDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>VelaTerm</body></html>');
    fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("ok");');
    for (const file of BOOTSTRAP_FILES) {
      fs.writeFileSync(path.join(bootstrapDir, file), `fixture-${file}`);
    }

    const keys = createEphemeralKeypair();
    const { manifest, manifestPath, outFilesDir } = packOtaBundle({
      distDir,
      bootstrapDir,
      outDir,
      bundleVersion: '0.1.4',
      minNativeVersion: '0.1',
      privateKeyPem: keys.privateKeyPem,
      expectedPublicKeySpkiB64: keys.publicKeySpkiBase64,
    });

    assert.equal(manifest.bundleVersion, '0.1.4');
    assert.equal(manifest.minNativeVersion, '0.1');
    for (const file of BOOTSTRAP_FILES) {
      assert.ok(manifest.files.some((f: { path: string }) => f.path === `bootstrap/${file}`), `missing bootstrap/${file}`);
    }

    // Valid manifest and files pass verification.
    const verified = verifyOtaManifest({
      manifestPath,
      filesDir: outFilesDir,
      publicKeySpkiBase64: keys.publicKeySpkiBase64,
    });
    assert.equal(verified.bundleVersion, '0.1.4');

    // Wrong public key is rejected.
    const wrongKeys = createEphemeralKeypair();
    assert.throws(
      () => verifyOtaManifest({ manifestPath, filesDir: outFilesDir, publicKeySpkiBase64: wrongKeys.publicKeySpkiBase64 }),
      /INVALID OTA SIGNATURE/,
    );

    // Tampered manifest version is rejected.
    const tamperedManifestPath = path.join(tmp, 'tampered-manifest.json');
    fs.writeFileSync(tamperedManifestPath, JSON.stringify({ ...manifest, bundleVersion: '0.1.5' }));
    assert.throws(
      () => verifyOtaManifest({ manifestPath: tamperedManifestPath, filesDir: outFilesDir, publicKeySpkiBase64: keys.publicKeySpkiBase64 }),
      /INVALID OTA SIGNATURE/,
    );

    // Tampered payload file SHA-256 is rejected.
    fs.writeFileSync(path.join(outFilesDir, 'bootstrap', 'bootstrap-code.txt'), 'tampered-payload');
    assert.throws(
      () => verifyOtaManifest({ manifestPath, filesDir: outFilesDir, publicKeySpkiBase64: keys.publicKeySpkiBase64 }),
      /File mismatch/,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('OtaUpdaterService confirms boot immediately, applies pending bundle, and respects cooldown', async () => {
  let confirmed = 0;
  let synced = 0;
  let applied = 0;
  const adapter: OtaBridgeAdapter = {
    isNative: true,
    defaultVersion: '0.1.3',
    confirmOtaBoot: async () => { confirmed++; },
    getOtaStatus: async () => ({
      supported: true,
      nativeVersion: '0.1.3',
      contentVersion: '0.1.3',
      activeBundleVersion: null,
      pendingBundleVersion: null,
      rolledBackVersion: null,
    }),
    syncOtaBundle: async () => {
      synced++;
      return { status: 'downloaded', bundleVersion: '0.1.4' };
    },
    applyPendingOtaBundle: async () => {
      applied++;
      return { applied: true, activeBundleVersion: '0.1.4' };
    },
  };

  const service = new OtaUpdaterService(adapter);
  const cleanup = service.bootstrap();
  await new Promise((resolve) => setTimeout(resolve, 25));

  assert.equal(confirmed, 1);
  assert.equal(synced, 1);
  assert.equal(applied, 1);
  assert.equal(service.getSnapshot().activeBundleVersion, '0.1.4');

  // Within 2-minute cooldown, non-forced check skips.
  const skipped = await service.checkForUpdate(false, Date.now());
  assert.equal(skipped.status, 'skipped');
  assert.equal(synced, 1);
  cleanup();
});

test('OtaUpdaterService releases boot gate cleanly when native shell fails confirmOtaBoot', async () => {
  const service = new OtaUpdaterService({
    isNative: true,
    defaultVersion: '0.1.3',
    confirmOtaBoot: async () => { throw new Error('unsupported'); },
    getOtaStatus: async () => { throw new Error('unsupported'); },
    syncOtaBundle: async () => ({ status: 'skipped' }),
    applyPendingOtaBundle: async () => ({ applied: false }),
  });
  const cleanup = service.bootstrap();
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(service.getSnapshot().bootGatePhase, 'ready');
  cleanup();
});

test('inspectPairingUrl detects binary v1 passwordless and passworded #pair= links', () => {
  // Binary v1 with passwordless flag (0x03 = 0x01 | 0x02) + 32-byte pubkey + 16-byte token.
  const noPwBytes = new Uint8Array(49);
  noPwBytes[0] = 0x03;
  const noPwCode = Buffer.from(noPwBytes).toString('base64url');
  assert.deepEqual(inspectPairingUrl(`https://example.com/#pair=${noPwCode}`), {
    hasPairing: true,
    noPassword: true,
  });

  // Binary v1 requiring password (0x01).
  const pwBytes = new Uint8Array(49);
  pwBytes[0] = 0x01;
  const pwCode = Buffer.from(pwBytes).toString('base64url');
  assert.deepEqual(inspectPairingUrl(`https://example.com/#pair=${pwCode}`), {
    hasPairing: true,
    noPassword: false,
  });

  // Plain URL without pairing fragment.
  assert.deepEqual(inspectPairingUrl('https://example.com/'), {
    hasPairing: false,
    noPassword: false,
  });
});
